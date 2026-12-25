import bpy, math, random
from mathutils import Vector, noise, Matrix
def srgb(h):
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple((x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4) for x in c)+(1,)
def reset(w,h,spp=48,transparent=False):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.device='CPU'
    s.cycles.samples=spp; s.cycles.use_denoising=True; s.cycles.adaptive_threshold=.02
    s.cycles.max_bounces=8; s.cycles.caustics_reflective=False; s.cycles.caustics_refractive=False
    s.render.resolution_x=w; s.render.resolution_y=h
    s.view_settings.view_transform='Khronos PBR Neutral'
    s.render.film_transparent=transparent
    s.render.image_settings.file_format='PNG'
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True
    return s
def world(col,st):
    n=bpy.context.scene.world.node_tree.nodes
    bg=next(x for x in n if x.type=='BACKGROUND')
    bg.inputs[0].default_value=srgb(col); bg.inputs[1].default_value=st
def mat(name,col,rough=.4,metal=0,coat=0,sheen=0,trans=0,ior=1.5,sss=0,bump=None,emit=0,coat_rough=.03):
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree
    p=next(x for x in nt.nodes if x.type=='BSDF_PRINCIPLED'); i=p.inputs
    i['Base Color'].default_value=srgb(col); i['Roughness'].default_value=rough; i['Metallic'].default_value=metal
    i['Coat Weight'].default_value=coat; i['Coat Roughness'].default_value=coat_rough
    i['Sheen Weight'].default_value=sheen; i['Transmission Weight'].default_value=trans; i['IOR'].default_value=ior
    if sss: i['Subsurface Weight'].default_value=sss; i['Subsurface Radius'].default_value=(.3,.12,.08); i['Subsurface Scale'].default_value=.3
    if bump:
        sc,st,dist=bump
        t=nt.nodes.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=sc; t.inputs['Detail'].default_value=8
        g=nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(g.outputs['Object'],t.inputs['Vector'])
        b=nt.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value=st; b.inputs['Distance'].default_value=dist
        nt.links.new(t.outputs[0],b.inputs['Height']); nt.links.new(b.outputs[0],i['Normal'])
    return m
def obj(name,v,f,m=None,smooth=True):
    me=bpy.data.meshes.new(name); me.from_pydata(v,[],f); me.update()
    o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o)
    if m: me.materials.append(m)
    if smooth:
        for p in me.polygons: p.use_smooth=True
    return o
def lathe(name,prof,m,seg=96,shift=None):
    v=[];f=[]
    for r,z in prof:
        for k in range(seg):
            a=2*math.pi*k/seg; x,y=r*math.cos(a),r*math.sin(a)
            v.append((x,y,shift(x,y,z) if shift else z))
    n=len(prof)
    for i in range(n-1):
        for k in range(seg):
            a=i*seg+k;b=i*seg+(k+1)%seg
            f.append((a,b,b+seg,a+seg))
    return obj(name,v,f,m)
def rbox(name,sx,sy,sz,rad,edge,m,seg=16):
    """yuvarlatılmış köşeli kutu, merkez altta"""
    pts=[]
    for cx,cy,a0 in ((1,1,0),(-1,1,90),(-1,-1,180),(1,-1,270)):
        for k in range(seg+1):
            a=math.radians(a0+90*k/seg)
            pts.append((cx*(sx/2-rad)+rad*math.cos(a),cy*(sy/2-rad)+rad*math.sin(a),0,math.cos(a),math.sin(a)))
    prof=[]
    es=8
    for k in range(es+1):
        a=math.pi/2*k/es; prof.append((-edge+edge*math.sin(a),edge-edge*math.cos(a)))
    for k in range(es+1):
        a=math.pi/2*k/es; prof.append((-edge+edge*math.cos(a),sz-edge+edge*math.sin(a)))
    v=[];f=[];n=len(pts)
    for off,z in prof:
        for x,y,_,nx,ny in pts: v.append((x+nx*off,y+ny*off,z))
    for i in range(len(prof)-1):
        for k in range(n): f.append((i*n+k,i*n+(k+1)%n,(i+1)*n+(k+1)%n,(i+1)*n+k))
    f.append(tuple(range(n-1,-1,-1))); f.append(tuple((len(prof)-1)*n+k for k in range(n)))
    o=obj(name,v,f,m)
    # düz kapaklar gölgelenmesin
    o.data.polygons[len(f)-1].use_smooth=False;o.data.polygons[len(f)-2].use_smooth=False
    return o
def area(loc,target,size,power,col='#ffffff',sizey=None):
    l=bpy.data.lights.new('a','AREA'); l.energy=power; l.size=size; l.color=srgb(col)[:3]
    if sizey: l.shape='RECTANGLE'; l.size_y=sizey
    o=bpy.data.objects.new('a',l); bpy.context.collection.objects.link(o); o.location=loc
    o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); return o
def cam(loc,target,lens=70,fstop=None,focus=None,ortho=None,shift=(0,0)):
    c=bpy.data.cameras.new('c'); c.lens=lens; o=bpy.data.objects.new('c',c); bpy.context.collection.objects.link(o)
    o.location=loc; o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    c.shift_x,c.shift_y=shift
    if ortho: c.type='ORTHO'; c.ortho_scale=ortho
    if fstop: c.dof.use_dof=True; c.dof.aperture_fstop=fstop; c.dof.focus_distance=(Vector(focus or target)-Vector(loc)).length
    bpy.context.scene.camera=o; return o
def backdrop(col,rough=.55,z=0,y=9,**k):
    m=mat('zemin',col,rough,**k); v=[];f=[]
    prof=[(-30,z)]+[(y+4*math.sin(a),z+4-4*math.cos(a)) for a in [math.pi/2*i/24 for i in range(25)]]+[(y+4,z+30)]
    for p in prof: v+=[(-40,p[0],p[1]),(40,p[0],p[1])]
    for i in range(len(prof)-1): f.append((2*i,2*i+1,2*i+3,2*i+2))
    return obj('zemin',v,f,m)
def group(name,objs,loc=(0,0,0),rot=(0,0,0),scale=1):
    e=bpy.data.objects.new(name,None); bpy.context.collection.objects.link(e)
    for o in objs: o.parent=e
    e.location=loc; e.rotation_euler=[math.radians(a) for a in rot]; e.scale=(scale,)*3; return e
def pan(R,powder,metal,kind='full',seed=0,pattern=0):
    """preslenmiş pudra gözü. kind: full | hit | empty"""
    rim=lathe('rim',[(R*.96,-.04),(R*.96,R*.10),(R*.985,R*.125),(R*1.02,R*.125),(R*1.05,R*.10),(R*1.05,-.04)],metal)
    floor=lathe('dip',[(max(.0001,R*.97*i/14),R*(.004+.05*(i/14)**3)) for i in range(15)],metal); out=[rim,floor]
    if kind=='empty': return out
    seg=220; rings=90; v=[];f=[]
    for i in range(rings+1):
        r=i/rings
        for k in range(seg):
            a=2*math.pi*k/seg
            z=.085-.035*max(0,(r-.86)/.14)**2
            # kabartma: yelpaze / gül deseni
            if pattern==0:
                p=abs(math.cos(a*6+ r*2.2)); e=(max(0,1-abs(r-.5)/.34))**.5*p**.6
            elif pattern==1:
                e=.5+.5*math.cos(r*34); e*=1 if r<.8 else 0
            else:
                e=(.5+.5*math.cos(r*math.cos(a-.6)*30)) if r<.8 else 0
            z+=.03*e
            x,y=r*math.cos(a),r*math.sin(a)
            nz=noise.noise(Vector((x*5+seed*7,y*5,seed)))
            z+=.004*noise.noise(Vector((x*26,y*26,seed)))
            if kind=='hit':
                d=math.hypot(x-.08,(y+.06)*1.15)+.13*nz+.035*noise.noise(Vector((x*16,y*16,seed+3)))
                t=min(1,max(0,(d-.40)/.26)); t=t*t*(3-2*t)
                z=z*(t)+(-.03)*(1-t)
            v.append((x*R*.965,y*R*.965,z*R))
    for i in range(rings):
        for k in range(seg):
            a=i*seg+k;b=i*seg+(k+1)%seg; f.append((a,b,b+seg,a+seg))
    out.append(obj('pudra',v,f,powder)); return out
def powder(col,name='p'): return mat(name,col,.92,sheen=.35,bump=(70,.35,.02))
def lipstick(bullet,body,chrome,h=1.5,open_=1.25):
    o=[lathe('govde',[(0,0),(.40,0),(.43,.03),(.43,h-.03),(.41,h),(.36,h)],body)]
    o.append(lathe('bilezik',[(.355,h-.05),(.355,h+.42),(.345,h+.45),(.29,h+.45),(.29,h+.3)],chrome))
    H=h+.3; T=open_
    prof=[(.27,H)]+[(.27,H+T*.55*i/6) for i in range(1,7)]
    for i in range(1,25):
        a=math.pi/2*i/24; prof.append((max(.0001,.27*math.cos(a)**.75),H+T*.55+.30*math.sin(a)))
    def sh(x,y,z):
        t=max(0,(z-H)/(T*.55+.30)); return z+ (x/.27)*.30*t**3 
    o.append(lathe('mermi',prof,bullet,shift=sh)); return o
def curve(pts,rad,m,taper=True,res=3):
    c=bpy.data.curves.new('k','CURVE'); c.dimensions='3D'; c.bevel_depth=rad; c.bevel_resolution=res; c.materials.append(m)
    return c
def hairs(list_,rad,m,tip=.08,res=2,name='kil'):
    """list_: nokta listelerinin listesi (veya (noktalar,yarıçap çarpanı))"""
    c=bpy.data.curves.new(name,'CURVE'); c.dimensions='3D'; c.bevel_depth=rad; c.bevel_resolution=res; c.materials.append(m)
    for item in list_:
        pts,k=item if isinstance(item,tuple) and isinstance(item[1],(int,float)) and isinstance(item[0],list) else (item,1)
        s=c.splines.new('POLY'); s.points.add(len(pts)-1); n=len(pts)-1; s.use_smooth=True
        for i,p in enumerate(pts):
            s.points[i].co=(*p,1); t=i/n; s.points[i].radius=k*(tip+(1-tip)*(1-t**1.6))
    o=bpy.data.objects.new(name,c); bpy.context.collection.objects.link(o); return o
def lashstrip(m,n=70,W=2.4,L=.95,seed=1):
    random.seed(seed); ls=[]
    band=[[(W*(t/40-.5),-.35*(1-(2*t/40-1)**2)*-1,.02) for t in range(41)]]
    def base(u): return Vector((W*(u-.5),.35*(1-(2*u-1)**2),.03))
    for i in range(n):
        u=(i+.5)/n; clus=(i%7-3)/3
        for j in range(2):
            uu=u+random.uniform(-.006,.006); b=base(min(1,max(0,uu)))
            l=L*(.55+.45*math.sin(math.pi*min(1,uu*.9+.12))**.8)*random.uniform(.78,1.05)*(1-.22*abs(clus))
            sp=(uu-.5)*1.5-clus*.13+random.uniform(-.05,.05)
            pts=[]
            for k in range(13):
                t=k/12; pts.append((b.x+sp*l*t*(.7+.3*t), b.y-l*(math.sin(t*1.35)*.86), b.z+l*(.06*t+.62*t**2.3)))
            ls.append((pts,random.uniform(.8,1.1)))
    return [hairs(ls,.0135,m,tip=.05), hairs(band,.018,m,tip=1)]
def nail(m,L=1.5,W=.46,tipm=None,arch=.42):
    v=[];f=[];nu,nv=40,70; mi=[]
    for j in range(nv+1):
        t=j/nv
        w=W*(.80+.22*math.sin(math.pi*min(1,t*1.25)*.62)) if t<.55 else W*(.80+.22*math.sin(math.pi*.6875*.62))*math.sqrt(max(0,1-((t-.55)/.45)**2.3))
        if t<.10: w*=math.sqrt(max(0,1-((.10-t)/.10)**2.2))*.999+.001
        for i in range(nu+1):
            u=2*i/nu-1; x=w*u
            z=arch*(math.sqrt(max(0,1-(x/(W*1.18))**2))) + .10*math.sin(math.pi*t)-.05*t
            v.append((x,L*t,z))
    for j in range(nv):
        for i in range(nu):
            a=j*(nu+1)+i; f.append((a,a+1,a+nu+2,a+nu+1))
            t=(j+.5)/nv; u=(i+.5)/nu*2-1; mi.append(1 if tipm and t>.74+.10*(u*u)*-1.4+.06 else 0)
    o=obj('tirnak',v,f,m)
    if tipm:
        o.data.materials.append(tipm)
        for p,q in zip(o.data.polygons,mi): p.material_index=q
    s=o.modifiers.new('s','SOLIDIFY'); s.thickness=.05; s.offset=-1
    b=o.modifiers.new('ss','SUBSURF'); b.render_levels=1; b.levels=1
    return o
def brush(hair,hair2,chrome,handle,seed=3,n=5200,R=.42):
    random.seed(seed); o=[]
    o.append(lathe('sap',[(0,-4.6),(.07,-4.58),(.12,-4.4),(.19,-3.2),(.24,-1.8),(.23,-1.2),(.21,-.95)],handle))
    o.append(lathe('ferrul',[(.215,-1.05),(.235,-1.0),(.25,-.5),(.30,-.12),(.32,-.03),(.31,.0),(.27,-.02)],chrome))
    A=[];B=[]
    for i in range(n):
        r=math.sqrt(random.random()); a=random.random()*2*math.pi
        bx,by=.29*r*math.cos(a),.29*r*math.sin(a)
        H=1.25*math.sqrt(max(.02,1-(r*.93)**2.6))+.12+random.uniform(-.05,.03); pts=[]
        for k in range(9):
            t=k/8; sp=1+ (R/.29-1)*1.35*math.sin(t*2.0)*.9
            pts.append((bx*sp+random.uniform(-.004,.004),by*sp+random.uniform(-.004,.004),-.05+H*t))
        (A if random.random()<.7 else B).append(pts)
    o.append(hairs(A,.0065,hair,tip=.25,res=0)); o.append(hairs(B,.0065,hair2,tip=.25,res=0)); return o
def droplet(m,r,loc,flat=.42,seg=64):
    prof=[(r*math.cos(math.pi/2*i/20),r*flat*math.sin(math.pi/2*i/20)*1.0) for i in range(21)]
    prof=[(r*.90,0)]+[(a if i else r*.985,b+ (0 if i else .01)) for i,(a,b) in enumerate(prof)]
    prof[-1]=(.0001,prof[-1][1]); o=lathe('damla',prof,m,seg); o.location=loc; return o
def render(path): 
    bpy.context.scene.render.filepath=path; bpy.ops.render.render(write_still=True)
