import sys; import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from lib import *
px=int(sys.argv[1]); spp=int(sys.argv[2])
J=[('bol','#b3123b','full',0),('orta','#e2647e','full',1),('az','#f0a39f','hit',2),('dolu','#f0a39f','empty',0)]
s=reset(px*4,px,spp,True); world('#ffe9ec',.8); chrome=mat('krom','#ece6e8',.12,metal=1)
for i,(n,c,kd,pt) in enumerate(J): group(n,pan(.9,powder(c,n),chrome,kd,seed=i+1,pattern=pt),(2*i-3,0,0))
area((-5,5,6),(0,0,0),3,650); area((5,-4,5),(0,0,0),3,140,'#ffd0d9')
cam((0,0,10),(0,0,0),ortho=8); render('out/pans.png')
