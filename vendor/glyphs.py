"""Rebuild the small outline subset for extrusion. Run with Open Sans ExtraBold."""
from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont
import json,sys
font=TTFont(sys.argv[1]); gs=font.getGlyphSet()
class Flat(BasePen):
    def _moveTo(self,p): self.line=[p]
    def _lineTo(self,p): self.line.append(p)
    def _qCurveToOne(self,c,p):
        a=self.line[-1]
        for i in range(1,6):
            t=i/5
            self.line.append(tuple(round(x*(1-t)**2+2*y*t*(1-t)+z*t*t) for x,y,z in zip(a,c,p)))
    def _closePath(self): self.path.append(self.line)
    _endPath=_closePath
out={}
for ch in "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 !+-.'&":
    pen=Flat(gs);pen.path=[]
    g=gs[font.getBestCmap()[ord(ch)]]
    g.draw(pen);out[ch]=[g.width,pen.path]
print("/* Open Sans ExtraBold, digitized data (c) 2010–2011 Google Corporation. Modified polygon subset. Apache License 2.0. */")
print('const GLYPH='+json.dumps(out,separators=(',',':'))+';')
