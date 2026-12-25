import sys; import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from lib import *
def build(w,h,spp,mobile=False,lid=108):
    s=reset(w,h,spp); world('#ffcbd4',.8)
    backdrop('#efb4bd',.45,y=12)
    vis=mat('visne','#7d0f2e',.16,coat=1); ruj=mat('ruj','#b8143c',.22,coat=.6,sss=.1)
    chrome=mat('krom','#e9e4e6',.07,metal=1); mirror=mat('ayna','#f7f1f3',.015,metal=1); satin=mat('saten','#d9d2d5',.28,metal=1)
    cols=['#b3123b','#e0637d','#f3b3ab','#8a1836','#f0909c','#c94862','#f6cdc2','#a02048','#d97a86','#6d1130','#ec7f92','#f2a08f']
    P=[powder(c,f'p{i}') for i,c in enumerate(cols)]
    W,D=5.2,3.9; ob=[rbox('alt',W,D,.42,.62,.10,vis)]
    pl=rbox('plaka',W-.34,D-.34,.03,.48,.012,satin); pl.location=(0,0,.405); ob.append(pl)
    kinds={5:'hit',9:'full',2:'full'}
    for i in range(12):
        c,r=i%4,i//4
        for o in pan(.49,P[i],chrome,kinds.get(i,'full'),seed=i,pattern=[0,1,2][(c+2*r)%3]):
            o.location=(-1.77+c*1.18,1.18-r*1.18,.43); ob.append(o)
    # kapak: menteşe arkada
    L=[rbox('kapak',W,D,.26,.62,.09,vis)]; L[0].location=(0,-D/2,0)
    fr=rbox('cerceve',W-.30,D-.30,.03,.50,.012,chrome); fr.location=(0,-D/2,-.022); L.append(fr)
    mi=rbox('ayna',W-.46,D-.46,.03,.43,.004,mirror); mi.location=(0,-D/2,-.034); L.append(mi)
    hinge=group('mentese',L,(0,D/2,.45),(0,0,0)); hinge.rotation_euler=(math.radians(-lid),0,0)
    for x in(-1.4,1.4):
        hz=lathe('mil',[(0.001,-.45),(.09,-.45),(.09,.45),(.001,.45)],chrome); hz.rotation_euler=(0,math.pi/2,0); hz.location=(x,D/2+.02,.44); ob.append(hz)
    comp=group('kompakt',ob); hinge.parent=comp
    ls=group('ruj',lipstick(ruj,vis,chrome,1.35,1.35)); 
    ls2=group('ruj2',lipstick(mat('nude','#ee9a97',.25,coat=.5,sss=.1),chrome,vis,1.35,1.2))
    hair=mat('kil1','#5d0c25',.45); hair2=mat('kil2','#f3a9b4',.5)
    br=group('firca',brush(hair2,mat('kil3','#d76a80',.5),chrome,vis))
    lash=group('kirpik',lashstrip(mat('siyah','#1d0510',.35)))
    gel=mat('jel','#f7a3b2',.04,coat=1,sss=.2); gloss=mat('gloss','#c2163f',.05,coat=1)
    if mobile:
        comp.location=(.0,0,0); comp.rotation_euler=(0,0,math.radians(14))
        ls.location=(-2.6,-3.3,0); ls.rotation_euler=(0,0,math.radians(150))
        ls2.location=(3.3,-2.3,.43); ls2.rotation_euler=(math.radians(90),math.radians(20),math.radians(-28))
        br.location=(.3,-3.75,.36); br.rotation_euler=(math.radians(86),0,math.radians(72))
        lash.location=(60,-4.6,.0); lash.rotation_euler=(0,0,math.radians(-12))
        C=cam((-2.6,-17,11.5),(0.15,-.55,2.35),50.4,shift=(0,.199))
    else:
        comp.location=(3.0,.4,0); comp.rotation_euler=(0,0,math.radians(-17))
        ls.location=(-.55,-1.5,0); ls.rotation_euler=(0,0,math.radians(170))
        ls2.location=(-.9,-2.75,.43); ls2.rotation_euler=(math.radians(90),math.radians(20),math.radians(64))
        br.location=(1.7,-3.55,.36); br.rotation_euler=(math.radians(86),0,math.radians(-76))
        lash.location=(60,-2.9,0); lash.rotation_euler=(0,0,math.radians(18))
        C=cam((-1.6,-19.5,9.6),(-.55,-.4,1.55),56)
    for (x,y,r) in ([(-1.9,-.2,.28),(-2.35,-.75,.13),(-1.75,-.95,.09),(6.6,-1.2,.2),(7.0,-1.65,.1)] if not mobile else [(-3.3,-1.6,.26),(-3.55,-2.3,.12),(3.2,-3.6,.17),(3.6,-4.0,.09)]): droplet(gloss if r>.12 else gel,r,(x,y,.0),.5)
    area((-7,-5,10),(1,0,0),5,900,'#fff4f2'); area((9,-2,7),(2,0,1),3,420,'#ffd6de',6); area((1,9,9),(1,0,0),8,420,'#ffffff',3); area((-4,7,14),(0,16,5),9,900,'#ffe6ea'); area((8,-14,9),(3,0,2.5),6,260,'#ff9fb4',9)
    area((2,-12,3),(2,0,1),7,140,'#ffffff')
    return s,hinge
if __name__=='__main__':
    a=sys.argv; mob=a[1]=='m'; k=float(a[2]); spp=int(a[3]); lid=float(a[4]) if len(a)>4 else 108
    w,h=(1170,1950) if mob else (2400,1350)
    build(int(w*k),int(h*k),spp,mob,lid); render(a[5] if len(a)>5 else f'out/hero_{a[1]}.png')
