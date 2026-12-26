import sys; sys.path.insert(0,'.')
from nlib import *
# python nail1.py <stil> <varyant> <ölçek> <örnek> : tek tırnak, saydam zemin
st,v,k,spp=sys.argv[1],int(sys.argv[2]),float(sys.argv[3]),int(sys.argv[4])
s=reset(int(640*k),int((860 if st[:3]=='gun' else 1300)*k),spp,True); studio(); g=st=='gun' or st=='gunkrom'; N=Nail(L=1.62,W=.60,bend=.3) if g else None; group('t',make('krom' if st=='gunkrom' else st,v,N),(0,0,0)); lights(st not in('krom','gunkrom'))
cam((0,-14,1.1),(0,-.3,.81),158*860/1300*2.15) if g else cam((0,-14,1.9),(0,-.3,1.36),158); s.render.filter_size=1.3
render(f'out/n_{st}{v}.png')
