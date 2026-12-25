# Totals from the open data file "Anonymised MOT tests and results, 2023" (Department for Transport, Open Government Licence v3.0).
# stdin: the unzipped CSV. Output: mot2023.json, totals only, no row of the source is kept. See README.md in this folder.
import sys,collections,json,multiprocessing as mp,datetime,re
MH=re.compile(r'\b(SWIFT|AUTO.?TRAIL|HYMER|BAILEY|ELDDIS|AUTO.?SLEEPERS?|BURSTNER|BUERSTNER|ADRIA|CHAUSSON|ROLLER TEAM|PILOTE|RAPIDO|DETHLEFFS|CARTHAGO|NIESMANN|KNAUS|WEINSBERG|BENIMAR|LUNAR|MOTOR ?HOME|MOTOR ?CARAVAN|CAMPERVAN|CAMPER|BESSACARR|AUTOCRUISE|TRIGANO|LAIKA|MCLOUIS|CI |RIMOR|WINNEBAGO|CONCORDE|FRANKIA|EURA|MOBILVETTA|BUCCANEER|PEUGEOT AUTOTRAIL)\b')
EV=('EL','ELECTRIC')
def work(b):
    s=b.decode('utf-8','replace'); C=collections.Counter; bike=C(); bikeage=C(); car=C(); mil=C(); mh=C(); mhmil=C(); ev=C(); evmil=C(); van=C(); vanmil=C(); area=C(); tot=C(); samp=[]
    for line in s.split('\n'):
        p=line.replace('"','').rstrip('\r').split(D)
        if len(p)<14: continue
        cl,tt,res=p[3],p[4],p[5]
        if tt!='NT' : tot[('type',tt)]+=1; continue
        if res not in ('P','F','PRS'): tot[('res',res)]+=1; continue
        f=0 if res=='P' else 1; make,model=p[8].strip().upper(),p[9].strip().upper(); tot[('class',cl)]+=1; tot[('classfail',cl)]+=f
        try: age=int(p[2][:4])-int(p[13][:4])-(1 if p[2][5:10]<p[13][5:10] else 0)
        except Exception: age=-1
        try: m=int(p[6])
        except Exception: m=0
        k=make+'|'+model
        if cl in ('1','2'):
            bike[(k,0)]+=1; bike[(k,1)]+=f; area[('BIKE',p[7],0)]+=1; area[('BIKE',p[7],1)]+=f
            if 0<=age<60: bikeage[('BIKE',age,0)]+=1; bikeage[('BIKE',age,1)]+=f
            if 0<=age<=25 and 0<m<200000: mil[('BIKE',age,m//500)]+=1
        elif cl in ('4','7','3','5'):
            home=bool(MH.search(k)) and make not in ('SUZUKI','JEEP','CHRYSLER','MITSUBISHI')
            if home:
                mh[(k,0)]+=1; mh[(k,1)]+=f; mh[('*'+cl,0)]+=1; mh[('*'+cl,1)]+=f
                if 0<=age<=30 and 0<m<400000: mhmil[(age,m//1000)]+=1
            elif cl=='4':
                car[(k,0)]+=1; car[(k,1)]+=f; fu=p[11]; area[('CAR',p[7],0)]+=1; area[('CAR',p[7],1)]+=f
                if 0<=age<=40: bikeage[('CAR',age,0)]+=1; bikeage[('CAR',age,1)]+=f
                if 0<=age<=25 and 0<m<400000:
                    mil[(fu,age,m//1000)]+=1
                    if fu in EV: evmil[(k,age,m//1000)]+=1
                if fu in EV: ev[(k,0)]+=1; ev[(k,1)]+=f
            elif cl=='7':
                van[(k,0)]+=1; van[(k,1)]+=f
                if 0<=age<=25 and 0<m<500000: vanmil[(age,m//1000)]+=1
    return bike,bikeage,car,mil,mh,mhmil,ev,evmil,van,vanmil,area,tot
def init(d):
    global D; D=d
def blocks(f,first):
    rest=first
    while True:
        b=f.read(24<<20)
        if not b:
            if rest: yield rest
            return
        i=b.rfind(b'\n'); yield rest+b[:i]; rest=b[i+1:]
if __name__=='__main__':
    f=sys.stdin.buffer; head=f.readline(); print('header',head[:300],file=sys.stderr); d='|' if head.count(b'|')>head.count(b',') else ','
    names=['bike','bikeage','car','mil','mh','mhmil','ev','evmil','van','vanmil','area','tot']; T=[collections.Counter() for _ in names]; n=0
    with mp.get_context('fork').Pool(4,init,(d,)) as pool:
        for r in pool.imap_unordered(work,blocks(f,b''),chunksize=1):
            n+=1
            for a,b in zip(T,r): a.update(b)
    json.dump({k:[[list(x) if isinstance(x,tuple) else x,v] for x,v in t.items()] for k,t in zip(names,T)},open('mot2023.json','w')); print('blocks',n,T[-1].most_common(20),file=sys.stderr)
