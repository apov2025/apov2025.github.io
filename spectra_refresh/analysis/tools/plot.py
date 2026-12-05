import sys
fn,out=sys.argv[1],sys.argv[2]; sel=[int(a) for a in sys.argv[3].split(',')]
t0=float(sys.argv[4]) if len(sys.argv)>4 else 0; t1=float(sys.argv[5]) if len(sys.argv)>5 else 1e9
rows=[list(map(float,l.split(','))) for l in open(fn)]
rows=[r for r in rows if t0<=r[0]<=t1]
W,H=1800,230; ta,tb=rows[0][0],rows[-1][0]
s=['<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d"><rect width="100%%" height="100%%" fill="white"/>'%(W+60,H*len(sel)+30)]
for n,k in enumerate(sel):
    oy=n*H+10
    s.append('<rect x="50" y="%d" width="%d" height="%d" fill="#eee" stroke="#999"/>'%(oy,W,H-20))
    s.append('<text x="2" y="%d" font-size="14">p%d</text>'%(oy+20,k))
    for ci,col in enumerate(['#d00','#080','#00d']):
        pts=' '.join('%.1f,%.1f'%(50+(r[0]-ta)/(tb-ta)*W, oy+(H-20)*(1-r[1+3*k+ci]/200.0)) for r in rows)
        s.append('<polyline fill="none" stroke="%s" stroke-width="1" points="%s"/>'%(col,pts))
    step=10 if tb-ta>60 else (1 if tb-ta>8 else 0.25)
    t=(int(ta/step)+1)*step
    while t<tb:
        x=50+(t-ta)/(tb-ta)*W
        s.append('<line x1="%.1f" x2="%.1f" y1="%d" y2="%d" stroke="#bbb" stroke-width="0.5"/><text x="%.1f" y="%d" font-size="11">%g</text>'%(x,x,oy,oy+H-20,x+2,oy+H-22,t))
        t+=step
s.append('</svg>'); open(out,'w').write('\n'.join(s))
