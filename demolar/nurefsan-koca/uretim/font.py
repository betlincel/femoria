# Bagel Fat One'da (OFL) "ş" yok: "s" + "¸" birleştirilip yalnızca logoda geçen harflerle küçük bir font üretilir.
import sys; from fontTools.ttLib import TTFont; from fontTools.subset import Subsetter,Options
from fontTools.pens.recordingPen import DecomposingRecordingPen; from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.boundsPen import BoundsPen; from fontTools.pens.transformPen import TransformPen
src,out=sys.argv[1:3]; f=TTFont(src); cm=f.getBestCmap(); gs=f.getGlyphSet(); print('glyf' in f, 0xb8 in cm, 0xe7 in cm)
def bounds(n):
    b=BoundsPen(gs); gs[n].draw(b); return b.bounds
s,ced=cm[ord('s')],cm[0xb8]; bs,bc=bounds(s),bounds(ced); c=bounds(cm[ord('c')]); cc=bounds(cm[0xe7]); print(bs,bc,c,cc)
pen=TTGlyphPen(gs); gs[s].draw(pen); dx=(bs[0]+bs[2])/2-(bc[0]+bc[2])/2; gs[ced].draw(TransformPen(pen,(1,0,0,1,dx,0)))
f.setGlyphOrder(f.getGlyphOrder()+['scedilla.nk']); f['glyf']['scedilla.nk']=pen.glyph(); f['hmtx']['scedilla.nk']=(f['hmtx'][s][0],int(bs[0]))
for t in f['cmap'].tables:
    if t.isUnicode(): t.cmap[0x15f]='scedilla.nk'
o=Options(); o.layout_features=['kern']; sb=Subsetter(o); sb.populate(text='nurefsşan koca'); sb.subset(f)
for r in f['name'].names:
    if r.nameID in(1,3,4,6,16): r.string='NKPuf'
f.flavor=None; f.save(out+'.ttf'); f.flavor='woff2'; f.save(out+'.woff2')
