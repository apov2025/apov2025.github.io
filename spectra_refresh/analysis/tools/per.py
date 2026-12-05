import sys
rows=[list(map(float,l.split(','))) for l in open('s2.csv')]
def ser(k,c,a,b): return [r[1+3*k+c] for r in rows if a<=r[0]<=b]
def ac(x,lo,hi):
    m=sum(x)/len(x); x=[v-m for v in x]; v0=sum(a*a for a in x)
    res=[(sum(x[i]*x[i+L] for i in range(len(x)-L))/v0*len(x)/(len(x)-L),L) for L in range(lo,hi)]
    return sorted(res,reverse=True)[:3]
for name,k,c,a,b,lo,hi in [("yellow p44",44,0,103,131,20,120),("dark p44",44,0,137,168,20,120),("tune p44",44,0,202,254,40,300),("yellow p3",3,0,82,109,20,120),("tune p3",3,0,180,232,40,300)]:
    print(name,[(round(r,2),L,round(L/24,3)) for r,L in ac(ser(k,c,a,b),lo,hi)])
# phase boundaries p44 and p3: print per 0.5 s around
# lighting flicker on ref
x=ser(0,1,0,20); m=sum(x)/len(x); print("ref G sd first 20s",(sum((v-m)**2 for v in x)/len(x))**.5, [(round(r,2),L) for r,L in ac(x,1,30)])
