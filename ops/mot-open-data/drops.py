# How often is a car's MOT mileage lower than at its last MOT the year before?
# Joins the open 2022 and 2023 result files on the anonymous vehicle_id. Output: drops.json, totals only.
import sys, json, collections, subprocess, multiprocessing as mp
import numpy as np
def work(b):
    ids=[]; day=[]; mil=[]; age=[]; mk=[]
    for line in b.decode('utf-8','replace').split('\n'):
        p=line.replace('"','').rstrip('\r').split(D)
        if len(p)<14 or p[3]!='4' or p[4]!='NT' or p[5] not in ('P','F','PRS'): continue
        try: v=int(p[1]); m=int(p[6]); d=p[2]; o=int(d[:4])*372+int(d[5:7])*31+int(d[8:10]); a=int(d[:4])-int(p[13][:4])-(1 if d[5:10]<p[13][5:10] else 0)
        except Exception: continue
        if m<=0: continue
        ids.append(v); day.append(o); mil.append(m); age.append(max(-1,min(a,99))); mk.append(hash_make(p[8]))
    return np.array(ids,np.int64),np.array(day,np.int32),np.array(mil,np.int32),np.array(age,np.int16),np.array(mk,np.int16)
MAKES=['OTHER','FORD','VAUXHALL','VOLKSWAGEN','BMW','AUDI','MERCEDES-BENZ','TOYOTA','PEUGEOT','RENAULT','NISSAN','CITROEN','HONDA','HYUNDAI','KIA','FIAT','MINI','SKODA','SEAT','VOLVO','LAND ROVER','MAZDA','SUZUKI','JAGUAR','MITSUBISHI','LEXUS','PORSCHE','TESLA','DACIA','SAAB','CHEVROLET','SMART (MCC)','SMART']
IX={m:i for i,m in enumerate(MAKES)}
def hash_make(x):
    x=x.strip().upper(); return IX.get('MERCEDES-BENZ' if x=='MERCEDES' else x,0)
def init(d):
    global D; D=d
def load(z):
    p=subprocess.Popen(['unzip','-p',z,'*.csv'],stdout=subprocess.PIPE); f=p.stdout; h=f.readline(); d='|' if h.count(b'|')>h.count(b',') else ','; print(z,h[:200],file=sys.stderr)
    def bl():
        rest=b''
        while True:
            b=f.read(24<<20)
            if not b:
                if rest: yield rest
                return
            i=b.rfind(b'\n'); yield rest+b[:i]; rest=b[i+1:]
    with mp.get_context('fork').Pool(4,init,(d,)) as pool: parts=list(pool.imap_unordered(work,bl(),chunksize=1))
    return [np.concatenate([x[i] for x in parts]) for i in range(5)]
def pick(a,last):
    o=np.lexsort((a[1],a[0])); a=[x[o] for x in a]; n=len(a[0]); keep=np.ones(n,bool)
    if last: keep[:-1]=a[0][1:]!=a[0][:-1]
    else: keep[1:]=a[0][1:]!=a[0][:-1]
    return [x[keep] for x in a]
def main():
    A=pick(load(sys.argv[1]),True); B=pick(load(sys.argv[2]),False)
    c,i,j=np.intersect1d(A[0],B[0],assume_unique=True,return_indices=True)
    m0=A[2][i].astype(np.int64); m1=B[2][j].astype(np.int64); age=B[3][j]; mk=B[4][j]; d=m1-m0; out={'cars_2022':int(len(A[0])),'cars_2023':int(len(B[0])),'cars_in_both':int(len(c))}
    def row(s):
        n=int(s.sum()); dd=d[s]; a=m0[s]; r={'n':n}
        for t in (0,100,500,1000,5000,10000,20000,50000): r['down_more_than_%d'%t]=int((dd<-t).sum())
        # the shape of a clock that was wound back: still a believable car, 10 to 70 percent gone, at least 10,000 miles gone, not a lost digit
        x=m1[s]; share=np.where(a>0,-dd/np.maximum(a,1),0); r['wound_back_shape']=int(((dd<-10000)&(share>=0.10)&(share<=0.70)&(x>10000)).sum()); r['lost_digit_shape']=int(((x*8<a)&(dd<-5000)).sum()); r['km_shape']=int((np.abs(m1[s]/np.maximum(a,1)-0.6214)<0.03).sum()); up=dd[(dd>=0)&(dd<100000)]; r['median_year_miles']=int(np.median(up)) if len(up) else 0; return r
    out['all']=row(np.ones(len(d),bool)); out['by_age']={int(k):row(age==k) for k in range(3,26)}; out['by_make']={MAKES[k]:row(mk==k) for k in range(len(MAKES)) if (mk==k).any()}
    json.dump(out,open('drops.json','w'),indent=1); print(json.dumps(out['all']),out['cars_in_both'],file=sys.stderr)
if __name__=='__main__': main()
