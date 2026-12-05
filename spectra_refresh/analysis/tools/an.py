import sys,statistics as st
fn=sys.argv[1]; rows=[list(map(float,l.split(','))) for l in open(fn)]
T=[r[0] for r in rows]; N=len(rows); P=(len(rows[0])-1)//3
def px(k): return [(r[1+3*k],r[2+3*k],r[3+3*k]) for r in rows]
ref=px(0)
print("frames",N,"patches",P-1)
print("ref mean",[round(st.mean(c[i] for c in ref),1) for i in range(3)],"sd",[round(st.pstdev(c[i] for c in ref),2) for i in range(3)], "min/max G",min(c[1] for c in ref),max(c[1] for c in ref))
# trajectory for chosen patches every 4s
sel=[int(a) for a in sys.argv[2].split(',')]
for k in sel:
    p=px(k)
    print("patch",k)
    line=[]
    for i in range(0,N,48):
        r,g,b=p[i]; line.append("%3.0f:%3.0f/%3.0f/%3.0f"%(T[i],r,g,b))
    for i in range(0,len(line),8): print("  "+"  ".join(line[i:i+8]))
