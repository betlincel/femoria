import sys; sys.path.insert(0,'.')
from nlib import *
# python blob.py <a|b|c> <ölçek> <örnek> : sıvı krom formlar
w,k,spp=sys.argv[1],float(sys.argv[2]),int(sys.argv[3]); s=reset(int(900*k),int(900*k),spp,True); studio(bright=1.6); lights(False)
mb=bpy.data.metaballs.new('m'); mb.resolution=.045; mb.render_resolution=.03; mb.threshold=.45; o=bpy.data.objects.new('m',mb); bpy.context.collection.objects.link(o); mb.materials.append(mat('krom','#f2f2f4',.03,metal=1))
P={'a':[(math.cos(a)*(1.05+.35*math.sin(2*a+.6)),.35*math.sin(a*1.5),math.sin(a)*(.85+.25*math.cos(3*a)),.42+.22*math.sin(a*2+1)) for a in [6.283*i/34 for i in range(34)]]+[(1.5,0,.95,.32),(-1.45,0,-.8,.38)],
 'b':[(-1.35+2.7*i/30,.2*math.sin(i*.4),.75*math.sin(i*.33),.26+.30*abs(math.sin(i*.21+.3))) for i in range(31)]+[(.95,0,1.0,.30),(-.8,0,-.75,.26)],
 'c':[(0,0,0,.95),(.62,0,.55,.55),(-.6,.1,.45,.62),(.35,0,-.78,.48),(-.5,0,-.62,.40),(1.15,0,.95,.26)]}[w]
for x,y,z,r in P: e=mb.elements.new(); e.co=(x,y,z); e.radius=r*1.35
# metaball yüzeyini ağa çevirip yumuşat: krom yansımada pürüz kalmasın
bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o)
q=bpy.data.objects.new('q',me); bpy.context.collection.objects.link(q)
if not me.materials: me.materials.append(mb.materials[0])
for f in me.polygons: f.use_smooth=True
d=q.modifiers.new('s','SMOOTH'); d.factor=.5; d.iterations=90
cam((0,-12,.6),(0,0,0),105); render(f'out/b_{w}.png')
