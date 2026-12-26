from lib import *
import numpy as np
PINK='#dd8ba2'; HOT='#e0457d'; MILK='#f3d3cf'
def studio(dark=.02,bright=1.7,tint='#ffffff'):
    """Krom için kontrastlı stüdyo: siyah/beyaz yatay şeritler + softbox yansımaları (kamerada görünmez)."""
    w=bpy.context.scene.world; nt=w.node_tree; n=nt.nodes; n.clear()
    tc=n.new('ShaderNodeTexCoord'); sep=n.new('ShaderNodeSeparateXYZ'); mp=n.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value=(.35,.25,0)
    no=n.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value=1.1; no.inputs['Detail'].default_value=0
    ad=n.new('ShaderNodeMath'); ad.operation='MULTIPLY_ADD'; ad.inputs[1].default_value=.55
    r=n.new('ShaderNodeValToRGB'); e=r.color_ramp; e.interpolation='EASE'
    st=[(.0,.55),(.22,.9),(.36,.10),(.47,dark),(.53,1.0),(.66,.85),(.74,.18),(.80,.95),(1,1.0)]
    while len(e.elements)<len(st): e.elements.new(.5)
    for el,(p,v) in zip(e.elements,st): el.position=p; el.color=(v,v,v*1.01,1)
    mr=n.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value=-1
    bg=n.new('ShaderNodeBackground'); bg.inputs[1].default_value=bright; out=n.new('ShaderNodeOutputWorld')
    # yansımada şeritli, aydınlatmada düz
    lp=n.new('ShaderNodeLightPath'); bg2=n.new('ShaderNodeBackground'); bg2.inputs[0].default_value=srgb(tint); bg2.inputs[1].default_value=.62; mix=n.new('ShaderNodeMixShader')
    L=nt.links.new
    L(tc.outputs['Generated'],mp.inputs[0]); L(mp.outputs[0],sep.inputs[0]); L(tc.outputs['Generated'],no.inputs['Vector'])
    L(sep.outputs[2],mr.inputs[0]); L(no.outputs[0],ad.inputs[0]); L(mr.outputs[0],ad.inputs[2])
    sb=n.new('ShaderNodeMath'); sb.operation='SUBTRACT'; sb.inputs[1].default_value=.275; L(ad.outputs[0],sb.inputs[0]); L(sb.outputs[0],r.inputs[0])
    L(r.outputs[0],bg.inputs[0]); L(lp.outputs['Is Diffuse Ray'],mix.inputs[0]); L(bg.outputs[0],mix.inputs[1]); L(bg2.outputs[0],mix.inputs[2]); L(mix.outputs[0],out.inputs[0])
def attrmat(name='oje',coat=1,rough_noise=0,glitter=0):
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; p=next(x for x in nt.nodes if x.type=='BSDF_PRINCIPLED')
    a=nt.nodes.new('ShaderNodeAttribute'); a.attribute_name='renk'; b=nt.nodes.new('ShaderNodeAttribute'); b.attribute_name='yuzey'; s=nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(a.outputs['Color'],p.inputs['Base Color']); nt.links.new(b.outputs['Vector'],s.inputs[0])
    nt.links.new(s.outputs[0],p.inputs['Metallic']); nt.links.new(s.outputs[1],p.inputs['Roughness'])
    p.inputs['Coat Weight'].default_value=coat; p.inputs['Coat Roughness'].default_value=.02
    if glitter:
        v=nt.nodes.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value=170; nm=nt.nodes.new('ShaderNodeNormalMap')
        mx=nt.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.inputs[0].default_value=glitter; mx.inputs[6].default_value=(.5,.5,1,1)
        tc=nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(tc.outputs['Object'],v.inputs['Vector']); nt.links.new(v.outputs['Color'],mx.inputs[7]); nt.links.new(mx.outputs[2],nm.inputs['Color']); nt.links.new(nm.outputs[0],p.inputs['Normal'])
    return m
class Nail:
    """Dik duran uzun badem tırnak. u∈[-1,1] en, t∈[0,1] boy. Ön yüz -Y."""
    def __init__(s,L=2.7,W=.56,arch=.50,bend=.42,tip=1.75): s.L,s.W,s.arch,s.bend,s.tip=L,W,arch,bend,tip
    def w(s,t):
        k=s.W*(.90+.10*math.sin(math.pi*min(1,t/.62)))
        if t<.16: k*=max(0,1-((.16-t)/.16)**2.3)**.5
        if t>.50: k*=max(0,1-((t-.50)/.50)**s.tip)**.62
        return k
    def p(s,u,t,lift=0):
        w=s.w(t); x=u*w; q=min(1,abs(x)/(s.W*1.12))
        y=-s.arch*math.sqrt(1-q*q)*(1-.7*max(0,t-.45)**2) - s.bend*math.sin(t*2.2)*.5
        v=Vector((x,y,s.L*t))
        if lift: v+=s.n(u,t)*lift
        return v
    def n(s,u,t):
        e=.004; u=max(-.97,min(.97,u)); t=max(.02,min(.98,t))
        a=s.p(u+e,t)-s.p(u-e,t); b=s.p(u,t+e)-s.p(u,t-e); r=a.cross(b).normalized(); return r if r.y<0 else -r
    def mesh(s,fn,mat,nu=90,nt=230,relief=None):
        v=[];f=[];C=[];M=[]
        for j in range(nt+1):
            t=.0005+.999*j/nt
            for i in range(nu+1):
                u=2*i/nu-1; q=s.p(u,t); c,me,ro=fn(u,t)
                if relief: q+=s.n(u,t)*relief(u,t)
                v.append(q[:]); C.append(tuple(c)+(1,)); M.append((me,ro,0))
        for j in range(nt):
            for i in range(nu): a=j*(nu+1)+i; f.append((a,a+1,a+nu+2,a+nu+1))
        o=obj('tirnak',v,f,mat); me=o.data
        A=me.attributes.new('renk','FLOAT_COLOR','POINT'); A.data.foreach_set('color',np.array(C,dtype=np.float32).ravel())
        B=me.attributes.new('yuzey','FLOAT_VECTOR','POINT'); B.data.foreach_set('vector',np.array(M,dtype=np.float32).ravel())
        d=o.modifiers.new('k','SOLIDIFY'); d.thickness=.07; d.offset=-1
        return o
    def line(s,pts,r,mat,lift=.0,taper=True,ends=True):
        """Yüzeyi izleyen kabartma çizgi; pts: (u,t) listesi"""
        P=[]
        m=len(pts)
        for i in range(m-1):   # Catmull-Rom
            q=[pts[max(0,i-1)],pts[i],pts[i+1],pts[min(m-1,i+2)]]
            for k in range(12):
                a=k/12; P.append(tuple(.5*(2*q[1][d]+(q[2][d]-q[0][d])*a+(2*q[0][d]-5*q[1][d]+4*q[2][d]-q[3][d])*a*a+(3*q[1][d]-q[0][d]-3*q[2][d]+q[3][d])*a**3) for d in(0,1)))
        P.append(pts[-1]); n=len(P)-1
        c=bpy.data.curves.new('c','CURVE'); c.dimensions='3D'; c.bevel_depth=r; c.bevel_resolution=8; c.use_fill_caps=True; c.materials.append(mat)
        sp=c.splines.new('POLY'); sp.points.add(n); sp.use_smooth=True
        for i,(u,t) in enumerate(P): sp.points[i].co=(*s.p(u,t,lift),1); sp.points[i].radius=(.35+.65*math.sin(math.pi*min(1,max(0,i/n)))**.6) if taper else 1
        o=bpy.data.objects.new('c',c); bpy.context.collection.objects.link(o)
        if not ends: return [o]
        return [o,s.dot(*pts[0],r*.95,mat,lift,1),s.dot(*pts[-1],r*.95,mat,lift,1)] if not taper else [o,s.dot(*pts[0],r*.62,mat,lift,1),s.dot(*pts[-1],r*1.5,mat,lift,.8)]
    def dot(s,u,t,r,mat,lift=0,flat=.62):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=24,radius=r); o=bpy.context.object; o.data.materials.append(mat)
        for p in o.data.polygons: p.use_smooth=True
        o.location=s.p(u,t,lift); o.scale=(1,1,flat); o.rotation_mode='QUATERNION'; o.rotation_quaternion=s.n(u,t).to_track_quat('Z','Y'); return o
    def gem(s,u,t,r,mat):
        prof=[(.0001,.62),(.52,.62),(.80,.42),(1,.10),(1,0)]; o=lathe('tas',[(a*r,b*r) for a,b in prof],mat,seg=8)
        for p in o.data.polygons: p.use_smooth=False
        o.location=s.p(u,t); o.rotation_mode='QUATERNION'; o.rotation_quaternion=s.n(u,t).to_track_quat('Z','Y'); return o
def L3(h): return np.array(srgb(h)[:3])
def ss(a,b,x): t=min(1,max(0,(x-a)/(b-a))); return t*t*(3-2*t)
def spiral(u0,t0,r,turns,n=26,ph=0,ar=.42,grow=1): return [(u0+r*(i/n)**grow*math.cos(ph+turns*6.283*i/n),t0+ar*r*(i/n)**grow*math.sin(ph+turns*6.283*i/n)) for i in range(n+1)]
def make(style,var=0,shape=None):
    N=shape or Nail(); chrome=mat('krom','#f2f2f4',.035,metal=1); pearl=mat('inci','#fbf0ee',.18,coat=1,sheen=.4); gem=mat('tas','#ffffff',.02,metal=1)
    pinkg=mat('pembe',PINK,.12,coat=1); o=[]
    milk,pink,hot=L3(MILK),L3(PINK),L3(HOT)
    if style=='krom':
        def rel(u,t): return .030*math.sin(7*u+9*t+var*2+1.8*math.sin(5*t+var))*ss(0,.12,t)*ss(1,.86,t)*ss(1,.75,abs(u))
        o.append(N.mesh(lambda u,t:(L3('#f3f3f5'),1,.045),attrmat(coat=0),relief=rel))
        if var==1: o+=[N.dot(.05,.30,.13,chrome),N.dot(-.32,.42,.07,chrome),N.dot(.3,.45,.05,chrome)]
    if style=='french':
        def fn(u,t):
            k=ss(-.012,.012,t-(.70-.15*u*u)); 
            if var==2: k=ss(-.012,.012,t-(.60+.17*u))
            tip=L3('#f2f2f4'); return (milk*(1-k)+tip*k,k,.10*(1-k)+.04*k)
        o.append(N.mesh(fn,attrmat()))
        ln=[(u/10,(.70-.15*(u/10)**2) if var!=2 else .60+.17*u/10) for u in range(-9,10)]
        o+=N.line(ln,.022,chrome,.004,taper=False)
        if var==1: o+=[N.dot(0,.13,.075,chrome),N.dot(0,.21,.045,chrome),N.dot(0,.27,.028,chrome)]
    if style=='aura':
        A,B=[(milk,hot),(pink,L3('#fff6f6')),(L3('#efeef2'),pink)][var%3]
        def fn(u,t): k=math.exp(-((u/.62)**2+((t-.50)/.24)**2)); return (A*(1-k)+B*k,0,.12)
        o.append(N.mesh(fn,attrmat()))
        if var==0:
            for a,(lu,lt) in enumerate(((.62,0),(0,.21),(-.62,0),(0,-.21))):
                c=N.line([(0,.5),(lu*.5,.5+lt*.5),(lu,.5+lt)],.085,chrome,.0,ends=False)[0]
                o.append(c); sp=c.data.splines[0]; n=len(sp.points)
                for q in range(n): sp.points[q].radius=max(.02,(1-q/(n-1))**1.7)
            o+=[N.dot(.42,.68,.04,chrome),N.dot(-.45,.30,.03,chrome)]
    if style=='kabartma':
        base=[pink,milk,L3('#0c0c0e')][var%3]
        o.append(N.mesh(lambda u,t:(base,0,.10),attrmat()))
        if var%3==0:
            o+=N.line(spiral(.12,.56,.50,1.35,ph=.6),.082,chrome,.012); o+=N.line([(-.62,.24),(-.35,.30),(-.05,.27),(.22,.20),(.50,.25)],.070,chrome,.012); o+=[N.dot(-.35,.80,.06,chrome),N.dot(.42,.36,.075,chrome),N.dot(-.55,.42,.05,chrome)]
        elif var%3==1:
            o+=N.line([(-.7,.62),(-.35,.70),(0,.60),(.3,.48),(.62,.56)],.080,chrome,.012); o+=N.line([(-.6,.34),(-.2,.26),(.15,.36),(.55,.30)],.070,chrome,.012); o+=[N.dot(.05,.80,.07,chrome),N.dot(-.1,.46,.055,chrome)]
        else:
            o+=N.line(spiral(-.05,.46,.62,1.7,ph=2.2),.072,chrome,.012); o+=[N.dot(.1,.78,.08,chrome),N.dot(-.2,.18,.055,chrome)]
    if style=='kedi':
        d=[L3('#141416'),L3('#7c3049'),L3('#2a2a30')][var%3]; lt=[L3('#f4f4f8'),L3('#ffd3df'),L3('#e9a9bc')][var%3]; an=[.42,-.38,.0][var%3]
        def fn(u,t): q=(t-.5)-an*u*.55; k=math.exp(-(q/.075)**2)+.30*math.exp(-(q/.24)**2); k=min(1,k); return (d*(1-k)+lt*k,.88,.30)
        o.append(N.mesh(fn,attrmat(glitter=.22)))
    if style=='tasli':
        base=[milk,pink,milk][var%3]; o.append(N.mesh(lambda u,t:(base,0,.12),attrmat()))
        random.seed(4+var)
        if var%3==0:
            for i in range(40):
                q=random.random(); t=.07+.50*q**1.6; u=random.uniform(-.80,.80)*(1-.75*q); r=random.choice([.045,.06,.08,.10])*(1-.35*q)
                o.append(N.gem(u,t,r*1.2,gem) if i%3==0 else N.dot(u,t,r*.8,pearl if i%3==1 else chrome,.015,.95))
        elif var%3==1:
            for i in range(9): o.append(N.dot(.0,.13+.072*i,.095-.007*i,pearl if i%2 else chrome,.02,.95))
        else:
            for i in range(26):
                t=.10+.62*random.random()**1.5; u=random.uniform(-.75,.75); r=random.choice([.03,.045,.06,.075]); o.append(N.gem(u,t,r*1.15,gem) if i%3==0 else N.dot(u,t,r,pearl if i%3==1 else chrome,.015,.95))
    if style=='gun':   # takvim: oje ne kadar doluysa gün o kadar boş
        bare=L3('#e9e6e8') if var==3 else L3('#f5e6e4'); full=L3('#d96f8d')
        def fn(u,t):
            k=1 if var==0 else 0 if var==3 else ss(-.012,.012,t-((.46 if var==1 else .76)-.12*u*u)); return (bare*(1-k)+full*k,0,.10 if var!=3 else .32)
        o.append(N.mesh(fn,attrmat(coat=1 if var!=3 else .15)))
        if var in(1,2): b=.46 if var==1 else .76; N.line([(u/10,b-.12*(u/10)**2) for u in range(-9,10)],.02,chrome,.004,taper=False,ends=False)
    return o
def lights(g=True):
    n=set(bpy.data.objects)
    _l()
    if not g:
        for o in set(bpy.data.objects)-n: o.visible_glossy=False
def _l(): area((-3,-6,5),(0,0,1.4),2.2,230); area((4,-4,2),(0,0,1.4),1.2,90,'#ffffff',4); area((0,4,5),(0,0,1.6),3,160)
