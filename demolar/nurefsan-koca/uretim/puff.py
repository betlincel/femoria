import sys; sys.path.insert(0,'.')
from nlib import *
# python puff.py <pembe|krom> <ölçek> <örnek> : şişme logo yazısı
w,k,spp=sys.argv[1],float(sys.argv[2]),int(sys.argv[3]); s=reset(int(2400*k),int(820*k),spp,True); studio(bright=1.5); lights(w!='krom')
c=bpy.data.curves.new('y','FONT'); c.body='nurefsan'; c.font=bpy.data.fonts.load('nk-puf.ttf'); c.size=2; c.align_x='CENTER'; c.space_character=1.02
c.extrude=.02; c.offset=-.065; c.bevel_depth=.125; c.bevel_resolution=12; c.resolution_u=24
o=bpy.data.objects.new('y',c); bpy.context.collection.objects.link(o); o.rotation_euler=(math.radians(90),0,0)
c.materials.append(mat('k','#f2f2f4',.04,metal=1) if w=='krom' else mat('p',PINK,.22,coat=1))
bpy.context.view_layer.update()
def wid(b):
    d=c.copy(); d.body=b; d.align_x='LEFT'; q=bpy.data.objects.new('q',d); bpy.context.collection.objects.link(q); bpy.context.view_layer.update(); x=q.dimensions.x; bpy.data.objects.remove(q); return x
T=wid('nurefsan'); xs=-T/2+(wid('nuref')+wid('nurefs'))/2
h=bpy.data.curves.new('h','CURVE'); h.dimensions='3D'; h.bevel_depth=.105; h.bevel_resolution=12; h.use_fill_caps=True; h.materials.append(c.materials[0]); sp=h.splines.new('POLY'); K=24; sp.points.add(K); sp.use_smooth=True
for i in range(K+1):
    a=math.radians(100-215*i/K); sp.points[i].co=(xs-.02+.15*math.cos(a),-.02,-.235+.135*math.sin(a),1); sp.points[i].radius=1
q=bpy.data.objects.new('h',h); bpy.context.collection.objects.link(q)
for i in(0,K): 
    p=sp.points[i].co; bpy.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=16,radius=.105,location=p[:3]); e=bpy.context.object; e.data.materials.append(c.materials[0]); [setattr(f,'use_smooth',True) for f in e.data.polygons]
W=o.dimensions.x; print('W',W,o.dimensions)
cam((0,-20,1.2),(0,0,.42),36*20/(W*1.08)); render(f'out/y_{w}.png')
