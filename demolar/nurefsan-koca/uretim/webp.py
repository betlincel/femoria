# out/*.png -> src/assets/*.webp : saydam kenarları kırpar, küçültür. python webp.py <hedef klasör>
import sys; from PIL import Image
T=sys.argv[1]
def go(src,dst,h=None,w=None,crop=True,q=86):
    im=Image.open(f'out/{src}.png')
    if crop:
        im=im.convert('RGBA'); im=im.crop(im.getchannel('A').point(lambda v:255 if v>6 else 0).getbbox())
    else: im=im.convert('RGB')
    r=min(1,(h/im.height) if h else (w/im.width)); im=im.resize((round(im.width*r),round(im.height*r)),Image.LANCZOS); im.save(f'{T}/{dst}.webp',quality=q,method=6); print(dst,im.size)
for a,b in (('gun0','bol'),('gun1','orta'),('gun2','az'),('gun3','dolu'),('gunkrom0','secili')): go('n_'+a,'gun-'+b,h=300)
for s in ('krom','kabartma','aura','french','kedi','tasli'):
    for v in range(3): go(f'n_{s}{v}',f't-{s}{v}',h=960)
go('b_a','krom-a',w=800); go('b_b','krom-b',w=800); go('y_pembe','yazi',w=1900); go('z_el','sahne-el',w=1000,crop=False); go('z_sise','sahne-sise',w=800,crop=False)
