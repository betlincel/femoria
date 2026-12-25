import sys; sys.argv=[sys.argv[0]]+sys.argv[1:]
from hero import *
m=sys.argv[1]=='m'; w,h=(864,1440) if m else (1600,900); N=36
s,hinge=build(w,h,24,m); s.render.use_persistent_data=True
def ease(t):
    c1=1.15;c3=c1+1; return 1+c3*(t-1)**3+c1*(t-1)**2
for i in range(N):
    a=3+105*ease(i/(N-1)); hinge.rotation_euler=(math.radians(-a),0,0); render(f'out/a_{sys.argv[1]}_{i:03d}.png')
