# How many cars carry the MOT rhythm of a licensed taxi? Joins the 2024 and 2025 result files on the anonymous vehicle_id.
# Sign counted: at least two MOT passes that came 60 to 243 days after the pass before (many councils test licensed cars twice a year,
# a private car is tested once a year). Output: taxi.json, totals only, no single vehicle.
import sys, os, json, subprocess, datetime, multiprocessing as mp
import numpy as np
from study import carname, MK, HOME, NOTHOME
E=datetime.date(1970,1,1).toordinal(); CACHE={}; LEAST=int(os.environ.get('LEAST','300'))
def dayno(s):
    v=CACHE.get(s)
    if v is None: v=CACHE[s]=datetime.date(int(s[:4]),int(s[5:7]),int(s[8:10])).toordinal()-E
    return v
def work(b):
    ids=[]; day=[]; fu=[]; mil=[]; gi=[]; ai=[]; g={}; a={}; memo={}
    for line in b.decode('utf-8','replace').split('\n'):
        p=line.replace('"','').rstrip('\r').split(D)
        if len(p)<14 or p[3]!='4' or p[5] not in ('P','PRS'): continue
        try: v=int(p[1]); d=dayno(p[2]); f=dayno(p[13])
        except Exception: continue
        try: m=int(p[6])
        except Exception: m=0
        k=(p[8],p[9],p[11] in ('EL','ELECTRIC')); n=memo.get(k)
        if n is None:
            make=p[8].strip().upper(); make=MK.get(make,make); model=p[9].strip().upper()
            n=memo[k]='HOME' if HOME.search(make+' '+model) and make not in NOTHOME else '%s|%s|%s'%(make,carname(make,model),'EL' if k[2] else '')
        ids.append(v); day.append(d); fu.append(f); mil.append(m); gi.append(g.setdefault(n,len(g))); ai.append(a.setdefault(p[7].strip().upper(),len(a)))
    return [np.array(ids,np.int64),np.array(day,np.int32),np.array(fu,np.int32),np.array(mil,np.int32),np.array(gi,np.int32),np.array(ai,np.int32)],list(g),list(a)
def init(d):
    global D; D=d
G={}; A={}
def load(z):
    p=subprocess.Popen(['unzip','-p',z,'*.csv'],stdout=subprocess.PIPE); f=p.stdout; h=f.readline(); d='|' if h.count(b'|')>h.count(b',') else ','; print(z,h[:240],file=sys.stderr)
    def bl():
        rest=b''
        while True:
            b=f.read(24<<20)
            if not b:
                if rest: yield rest
                return
            i=b.rfind(b'\n'); yield rest+b[:i]; rest=b[i+1:]
    out=[]
    with mp.get_context('fork').Pool(4,init,(d,)) as pool:
        for x,g,a in pool.imap_unordered(work,bl(),chunksize=1):
            if not len(x[0]): continue
            x[4]=np.array([G.setdefault(n,len(G)) for n in g],np.int32)[x[4]]; x[5]=np.array([A.setdefault(n,len(A)) for n in a],np.int32)[x[5]]; out.append(x)
    return out
def med(x): return int(np.median(x)) if len(x) else None
def main():
    parts=load(sys.argv[1])+load(sys.argv[2]); c=[np.concatenate([x[i] for x in parts]) for i in range(6)]; parts=None
    o=np.lexsort((c[1],c[0])); vid,day,fu,mil,grp,area=[x[o] for x in c]; c=o=None; n=len(vid); print('passes',n,file=sys.stderr)
    new=np.r_[True,vid[1:]!=vid[:-1]]; start=np.flatnonzero(new); k=np.cumsum(new)-1; nv=len(start); last=np.r_[start[1:],n]-1
    gap=np.diff(day); same=~new[1:]; close=same&(gap>=60)&(gap<=243); nclose=np.bincount(k[1:][close],minlength=nv); npass=np.bincount(k,minlength=nv)
    y25=datetime.date(2025,1,1).toordinal()-E; early_row=((day-fu)>=150)&((day-fu)<913)&(fu>0); early=np.bincount(k[early_row],minlength=nv)>0
    L=last; ok=(day[L]>=y25); age=((day[L]-fu[L])/365.25); ageok=(age>=0)&(age<60); ok&=ageok; twice=nclose>=2; span=(day[L]-day[start])/365.25
    mpy=np.where((span>=0.8)&(mil[L]>mil[start])&(mil[start]>0),(mil[L]-mil[start])/np.maximum(span,0.01),np.nan); life=np.where((age>=1)&(mil[L]>0),mil[L]/np.maximum(age,1),np.nan)
    high=np.nan_to_num(life,nan=0)>=20000; g=grp[L]; ar=area[L]; ai=age.astype(np.int32)
    out={'what':'class 4 vehicles with an MOT pass in 2025, passes of 2024 and 2025 joined','vehicles':int(ok.sum()),'two_or_more_close_passes':int((ok&twice).sum()),'one_close_pass':int((ok&(nclose==1)).sum()),
      'tested_before_30_months':int((ok&early).sum()),'over_20000_a_year':int((ok&high).sum()),'signs':{str(s):int((ok&((twice.astype(int)+early+high)==s)).sum()) for s in range(4)},
      'median_miles_a_year':{'rhythm':med(mpy[ok&twice&~np.isnan(mpy)]),'others':med(mpy[ok&~twice&~np.isnan(mpy)])},'median_age':{'rhythm':float(np.median(age[ok&twice])),'others':float(np.median(age[ok&~twice]))}}
    def rows(key,names,least):
        N=np.bincount(key[ok],minlength=len(names)); T=np.bincount(key[ok&twice],minlength=len(names)); Ey=np.bincount(key[ok&early],minlength=len(names)); H=np.bincount(key[ok&high],minlength=len(names))
        return {names[i]:[int(N[i]),int(T[i]),int(Ey[i]),int(H[i])] for i in np.argsort(-T) if N[i]>=least}
    gn=[None]*len(G); an=[None]*len(A)
    for x,i in G.items(): gn[i]=x
    for x,i in A.items(): an[i]=x
    out['columns']=['vehicles','two or more close passes','tested before 30 months','over 20,000 miles a year']; out['by_model']=rows(g,gn,LEAST); out['by_area']=rows(ar,an,LEAST)
    out['by_age']={str(a):[int((ok&(ai==a)).sum()),int((ok&twice&(ai==a)).sum())] for a in range(0,21)}
    # how old and how far along are the cars with the rhythm, for the models people meet most
    top=[i for i in np.argsort(-np.bincount(g[ok&twice],minlength=len(gn)))[:60]]; out['rhythm_by_model_miles']={gn[i]:{'median_age':round(float(np.median(age[ok&twice&(g==i)])),1),'median_miles':med(mil[L][ok&twice&(g==i)&(mil[L]>0)])} for i in top}
    json.dump(out,open('taxi.json','w'),indent=1); print(json.dumps({x:out[x] for x in list(out)[:8]}),file=sys.stderr)
if __name__=='__main__': main()
