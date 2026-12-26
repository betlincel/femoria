import sys; sys.path.insert(0,'.')
from nlib import *
# python sahne.py <sise|el> <ölçek> <örnek>
w,k,spp=sys.argv[1],float(sys.argv[2]),int(sys.argv[3]); s=reset(int(1000*k),int(1200*k),spp); studio(bright=1.35)
ch=mat('krom','#f2f2f4',.035,metal=1)
def blob(P,res=.05):
    mb=bpy.data.metaballs.new('m'); mb.resolution=res; mb.render_resolution=.035; mb.threshold=.45; o=bpy.data.objects.new('m',mb); bpy.context.collection.objects.link(o); mb.materials.append(ch)
    for x,y,z,r in P: e=mb.elements.new(); e.co=(x,y,z); e.radius=r*1.35
    return o
if w=='sise':
    backdrop('#e3a3b5',.5,y=5); g=mat('oje','#d9648a',.06,coat=1)
    b=[lathe('sise',[(0.001,0),(.80,0),(.93,.05),(.98,.16),(1.0,.5),(.98,1.0),(.88,1.32),(.62,1.52),(.40,1.58),(.38,1.70)],g),lathe('kapak',[(.42,1.62),(.45,1.66),(.43,1.9),(.36,2.6),(.31,3.3),(.30,3.62),(.26,3.72),(.001,3.75)],ch)]
    group('b',b,(-.15,0,0)); 
    blob([(-1.5+3.6*i/26,-1.25+.25*math.sin(i*.5),.16+.05*math.sin(i*.9),.24+.16*abs(math.sin(i*.33+.4))) for i in range(27)]+[(1.9,-1.8,.1,.24),(-1.5,-1.95,.08,.18)])
    N=Nail(L=2.0,W=.46); o=make('krom',0,N); group('n',o,(1.45,.35,.05),(-16,8,14))
    area((-4,-5,6),(0,0,1.5),2.6,420); area((4,-2,3),(0,0,1.5),1.6,120,'#ffffff',4); area((0,3,6),(0,0,1),4,200); cam((0,-12,3.6),(.1,0,1.62),72)
if w=='el':
    backdrop('#ececef',.5,y=6)
    for i,(st,v,x,z,r) in enumerate([('kabartma',2,-2.25,-.1,20),('krom',0,-1.15,.28,9),('kabartma',0,0,.46,0),('aura',0,1.15,.28,-9),('krom',2,2.25,-.1,-20)]): group(f'n{i}',make(st,v),(x,-.1*abs(i-2),z+.5),(-6,r,0))
    blob([(-2.7+5.4*i/30,-.5+.2*math.sin(i*.6),.32+.12*math.sin(i*.8),.34+.20*abs(math.sin(i*.37))) for i in range(31)]+[(1.6,-1.5,.12,.3),(-1.2,-1.6,.1,.22)])
    area((-4,-5,6),(0,0,1.5),2.6,330); area((4,-2,3),(0,0,1.5),1.6,90,'#ffffff',4); area((0,3,6),(0,0,1),4,200); cam((0,-13,3.4),(0,0,1.7),64)
render(f'out/z_{w}.png')
