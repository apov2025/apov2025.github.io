import sys,math,collections
def rd(fn):
    d=open(fn,'rb').read(); parts=d.split(b'\n',3); w,h=map(int,parts[1].split()); raw=parts[3]
    return w,h,[(raw[2*i]<<8)|raw[2*i+1] for i in range(w*h)]
for fn in ['d1.pgm','d2.pgm']:
    w,h,v=rd(fn); s=sorted(v); lo,hi=s[len(s)*3//100],s[len(s)*97//100]
    print(fn,w,h,"p3,p97 frames",lo,hi,"spread s(playback)",(hi-lo)/24)
    # histogram in 12-frame bins
    c=collections.Counter((x-lo)//24 for x in v if lo<=x<=hi)
    print(" hist per 1s:",[c[k] for k in range((hi-lo)//24+1)])
    # distinct values count & gaps
    dv=sorted(set(x for x in v if lo<=x<=hi)); print(" distinct",len(dv),"of range",hi-lo)
    # local roughness: median abs diff to right neighbour
    dif=sorted(abs(v[j*w+i]-v[j*w+i+1]) for j in range(h) for i in range(w-1)); print(" neighbour |d| median, p90:",dif[len(dif)//2],dif[len(dif)*9//10])
    # write clipped 8-bit pgm with contour bands
    out=bytearray()
    for x in v:
        t=min(1,max(0,(x-lo)/(hi-lo))); g=int(t*255)
        out.append(g)
    open(fn[:-4]+'c.pgm','wb').write(b"P5\n%d %d\n255\n"%(w,h)+bytes(out))
    if fn=='d2.pgm':
        # find centre: search for point maximizing angular fit
        best=None
        for cy in range(h//3,2*h//3,2):
            for cx in range(w//3,2*w//3,2):
                # correlation of delay with angle (unwrap from straight down)
                pts=[]
                for j in range(0,h,6):
                    for i in range(0,w,6):
                        x=v[j*w+i]
                        if not lo<=x<=hi: continue
                        dx,dy=i-cx,j-cy
                        if dx*dx+dy*dy<100: continue
                        a=math.atan2(-dx,dy)%(2*math.pi) # 0 at down, increasing clockwise on screen? 
                        pts.append((a,x))
                n=len(pts); ma=sum(p[0] for p in pts)/n; mx=sum(p[1] for p in pts)/n
                sxy=sum((p[0]-ma)*(p[1]-mx) for p in pts); sxx=sum((p[0]-ma)**2 for p in pts); syy=sum((p[1]-mx)**2 for p in pts)
                r=sxy/math.sqrt(sxx*syy)
                if best is None or abs(r)>abs(best[0]): best=(r,cx,cy,sxy/sxx)
        print(" best centre (frac)",best[1]/w,best[2]/h,"r",best[0],"frames per rad",best[3],"-> full turn s(playback)",best[3]*2*math.pi/24)
