import os,subprocess; from PIL import Image
A=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','src','assets','')
def w(src,dst,size=None,q=82):
    im=Image.open(src).convert('RGBA' if 'goz' in dst else 'RGB')
    if size: im=im.resize(size,Image.LANCZOS)
    im.save(A+dst,quality=q,method=6)
w('out/hero_d.png','hero-d.webp',q=84); w('out/hero_m.png','hero-m.webp',q=82)
for k in 'dudak kas kirpik tirnak cilt makyaj'.split(): w(f'out/svc_{k}.png',f'{k}.webp',(1080,1260),80)
im=Image.open('out/pans.png'); s=im.height
for i,n in enumerate(('bol','orta','az','dolu')):
    im.crop((i*s,0,(i+1)*s,s)).crop([int(s*.03)]*2+[int(s*.97)]*2).resize((192,192),Image.LANCZOS).save(A+f'goz-{n}.webp',quality=86,method=6)
for m in 'dm':
    n=len([f for f in os.listdir('out') if f.startswith(f'a_{m}_')])
    src=['-framerate','24','-i',f'out/a_{m}_%03d.png','-vf','scale=out_color_matrix=bt709:out_range=tv'] if n>=36 else ['-loop','1','-t','0.3','-i',f'out/hero_{m}.png','-vf','scale=800:-2']
    subprocess.run(['ffmpeg','-y','-loglevel','error',*src,'-c:v','libx264','-preset','slow','-crf','21','-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart','-an',A+f'hero-{m}.mp4'],check=True)
for f in sorted(os.listdir(A)): print(f,os.path.getsize(A+f)//1024,'KB')
