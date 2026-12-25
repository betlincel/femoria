import sys; import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from lib import *
which=sys.argv[1]; k=float(sys.argv[2]); spp=int(sys.argv[3])
s=reset(int(1200*k),int(1400*k),spp); world('#ffdfe4',.7)
vis=mat('visne','#7d0f2e',.16,coat=1); chrome=mat('krom','#e9e4e6',.07,metal=1)
def lights(c='#fff4f2',p=700): area((-6,-4,9),(0,0,0),4.5,p,c); area((7,-1,5),(0,0,.5),2.5,260,'#ffd0d9',5); area((0,8,7),(0,0,0),6,320,'#ffffff',2.5)
random.seed(7)
if which=='dudak':
    backdrop('#d9617a',.4,y=7); lights()
    a=group('a',lipstick(mat('r','#b0102f',.2,coat=.7,sss=.1),vis,chrome,1.35,1.5),(-.62,.1,0),(0,0,160))
    b=group('b',lipstick(mat('r2','#ee9c93',.24,coat=.6,sss=.1),chrome,vis,1.0,1.2),(.72,-.5,0),(0,0,195))
    c=group('c',lipstick(mat('r3','#5e0a24',.2,coat=.7),mat('g','#f0a2ad',.2,coat=1),chrome,1.35,1.15),(.95,1.35,0),(0,0,170))
    g=mat('gl','#b0102f',.05,coat=1)
    for x,y,r in [(-1.7,-1.0,.27),(-1.25,-1.55,.12),(-1.95,-1.7,.08)]: droplet(g,r,(x,y,0),.5)
    cam((-1.2,-11,4.6),(.0,0,1.32),84)
if which=='kas':
    # makro kaş: ten yüzeyi üzerinde tek tek kıllar
    skin=mat('ten','#e7a892',.42,coat=.12,sss=.25,bump=(26,.16,.03),coat_rough=.3)
    v=[];f=[];N=120
    def zf(x,y): return -.05*x*x*.5-.02*y*y+.18*math.exp(-((y-.25-.15*x)**2)*1.4)
    for j in range(N+1):
        for i in range(N+1):
            x=(i/N-.5)*18;y=(j/N-.5)*18; v.append((x,y,zf(x,y)))
    for j in range(N):
        for i in range(N): a=j*(N+1)+i; f.append((a,a+1,a+N+2,a+N+1))
    obj('ten',v,f,skin)
    hm=mat('kil','#4a241a',.5); L=[]
    def spine(u): return Vector((-2.1+4.3*u, -.35+1.05*math.sin(min(1,u*1.32)*math.pi*.5)**1.2-(max(0,u-.62)**1.7)*3.3,0))
    def width(u): return .40*(min(1,u/.10)**.5)*(1-max(0,u-.45)/.56)**.85+.02
    for i in range(760):
        u=random.random()**1.05; w=width(u); q=random.uniform(-1,1); c=spine(u); d=(spine(min(1,u+.01))-spine(max(0,u-.01))).normalized(); nrm=Vector((-d.y,d.x,0))
        b=c+nrm*w*q
        ang=math.radians(78*(1-min(1,u/.28))**1.3+ (24*(1-u) if q<0 else -20*min(1,u*3)) + random.uniform(-7,7))
        dirv=(d*math.cos(ang)+nrm*math.sin(ang)); l=random.uniform(.42,.66)*(1-.28*u)*(0.75 if u<.05 else 1); pts=[]
        for t in range(9):
            t/=8; p=b+dirv*l*t+d*l*.30*t*t; pts.append((p.x,p.y,zf(p.x,p.y)+.012+.10*math.sin(t*math.pi*.75)))
        L.append((pts,random.uniform(.7,1.1)))
    hairs(L,.0115,hm,tip=.06,res=2)
    # krom cımbız
    for sgn in(-1,1):
        t=rbox('c',.20,3.6,.05,.09,.02,chrome); t.location=(1.35+.15*sgn,-2.45,.62); t.rotation_euler=(math.radians(-9),math.radians(8*sgn),math.radians(24+4.2*sgn))
    area((-5,4,6),(0,0,0),4,420,'#fff4ee'); area((5,-3,5),(0,0,0),3,170,'#ffd0d9'); 
    cam((.12,-5.4,8.4),(.12,-.25,0),58)
if which=='kirpik':
    backdrop('#f3bcc5',.4,y=7); lights()
    bl=mat('siyah','#16040c',.3)
    for i,(y,sc,r) in enumerate([(1.95,1.0,4),(.65,1.12,-3),(-.75,1.22,3)]):
        group(f'l{i}',lashstrip(bl,seed=i+1,L=[.7,.9,1.1][i]),(.05*(i-1),y,.0),(0,0,r),sc)
    for x,r in((-1.1,0),(-.86,0)):
        pass
    t1=rbox('c1',.17,3.4,.05,.08,.02,chrome); t2=rbox('c2',.17,3.4,.05,.08,.02,chrome)
    t1.location=(1.75,-2.3,.35); t1.rotation_euler=(0,math.radians(10),math.radians(38)); t2.location=(1.62,-2.42,.42); t2.rotation_euler=(0,math.radians(-8),math.radians(45))
    cam((-.8,-8.5,7.2),(.1,.1,.25),84)
if which=='tirnak':
    backdrop('#c9405f',.35,y=7); lights()
    cs=[mat('n0','#f6cfc9',.1,coat=1),mat('n1','#e2607c',.08,coat=1),chrome,mat('n3','#a00e30',.08,coat=1),mat('n4','#4f0a20',.08,coat=1)]
    fr=mat('fr','#fff7f5',.1,coat=1)
    for i,(c,rot) in enumerate(zip(cs,(38,19,0,-19,-38))):
        o=nail(c,1.75,.43,tipm=fr if i==0 else None); a=math.radians(rot); 
        o.location=(-2.75*math.sin(a),2.75*math.cos(a)-2.75,.05); o.rotation_euler=(math.radians(9),0,a)
    g=mat('gl','#f3a3b1',.05,coat=1)
    for x,y,r in [(-.15,-1.35,.34),(.42,-1.75,.15),(-.62,-1.85,.10),(.1,-2.15,.07)]: droplet(g,r,(x,y,0),.5)
    cam((-.5,-7.6,7.6),(0,.25,.2),57)
if which=='cilt':
    backdrop('#f3c3c9',.4,y=7); lights()
    cream=mat('krem','#fff1ee',.24,coat=.5,sss=.35)
    v=[];f=[];R=90;SG=260
    for i in range(R+1):
        r=i/R*1.62
        for q in range(SG):
            a=2*math.pi*q/SG
            ph=(r/.46-a/(2*math.pi))%1; ridge=(math.sin(math.pi*ph))**.55
            env=max(0,1-(r/1.6)**2.4)**.5
            z=env*(.30+.62*(1-r/1.62)**1.1+.30*ridge*min(1,r/.2+.4)); rr=r*(1+.05*math.sin(a*2+.5)+.03*math.sin(3*a))
            v.append((rr*math.cos(a),rr*math.sin(a),z-.01))
    for i in range(R):
        for q in range(SG): a=i*SG+q;b=i*SG+(q+1)%SG; f.append((a,b,b+SG,a+SG))
    # tepe kıvrımı
    o=obj('krem',v,f,cream); o.location=(.1,.45,0)
    gel=mat('jel','#f58ba0',.04,coat=1,sss=.3)
    for x,y,r in [(-1.35,-1.35,.42),(-.55,-1.85,.24),(.25,-1.6,.13),(1.35,-1.45,.30),(1.75,-.95,.13),(-1.9,-.6,.16),(.75,-2.1,.09)]: droplet(gel,r,(x,y,.0),.55)
    cam((-.6,-8.6,6.4),(0,-.3,.3),76)
if which=='makyaj':
    backdrop('#e58c9d',.42,y=7); lights()
    b=group('f',brush(mat('k1','#f7c1c6',.5),mat('k2','#c74863',.5),chrome,vis),(.30,-.02,.78),(-80,0,38),1.15)
    for i,(x,y,R,c,kd) in enumerate([(-1.0,1.35,.98,'#b3123b','hit'),(1.15,1.7,.80,'#f3b3ab','full'),(-1.75,-.75,.62,'#e0637d','full')]):
        group(f'p{i}',pan(R,powder(c,f'pp{i}'),chrome,kd,seed=i+2,pattern=i),(x,y,.05))
    d=mat('toz','#b3123b',.95)
    for i in range(420):
        r=abs(random.gauss(0,.8))+.2; a=random.random()*6.28; z=random.uniform(.008,.032)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=z,location=(-.55+r*math.cos(a)*1.2,.05+r*math.sin(a)*.75,z*.7)); bpy.context.object.data.materials.append(d)
    cam((-.7,-8.8,7.4),(.0,.05,.25),74)
render(f'out/svc_{which}.png')
