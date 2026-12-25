# One year of MOT results joined to the reasons for failing. Department for Transport open data, Open Government Licence v3.0.
# usage: study.py results.zip items.zip folder-with-detail.csv-and-group.csv   output: study.json, totals only.
import sys, json, re, collections, subprocess, multiprocessing as mp, zipfile, os
import numpy as np
C=collections.Counter
HERE=os.path.dirname(os.path.abspath(__file__)); NAMES=json.load(open(HERE+'/car-names.json')); BASE=collections.defaultdict(list)
for k in NAMES: a,b=k.split('|',1); BASE[a].append(b)
for a in BASE: BASE[a].sort(key=len,reverse=True)
MK={'MERCEDES':'MERCEDES-BENZ','SMART (MCC)':'SMART','VW':'VOLKSWAGEN','MG-MOTOR UK':'MG','LANDROVER':'LAND ROVER','AUTOSLEEPERS':'AUTO-SLEEPERS','AUTO TRAIL':'AUTO-TRAIL','HARLEY DAVIDSON':'HARLEY-DAVIDSON'}
HOME=re.compile(r'\b(SWIFT|AUTO.?TRAIL|HYMER|BAILEY|ELDDIS|AUTO.?SLEEPERS?|BURSTNER|BUERSTNER|ADRIA|CHAUSSON|ROLLER TEAM|PILOTE|RAPIDO|DETHLEFFS|CARTHAGO|NIESMANN|KNAUS|WEINSBERG|BENIMAR|LUNAR|MOTOR ?HOME|MOTOR ?CARAVAN|CAMPER ?VAN|CAMPER|BESSACARR|AUTOCRUISE|TRIGANO|LAIKA|MCLOUIS|RIMOR|WINNEBAGO|CONCORDE|FRANKIA|MOBILVETTA|BUCCANEER)\b')
NOTHOME={'SUZUKI','JEEP','CHRYSLER','MITSUBISHI','KIA','NISSAN','HYUNDAI','TOYOTA'}
def carname(make,model):
    if make=='BMW':
        m=re.match(r'^M?([1-8])\d\d',model)
        if m: return m.group(1)+' SERIES'
    if make=='MERCEDES-BENZ':
        m=re.match(r'^(CLA|CLS|CLK|GLA|GLB|GLC|GLE|GLS|SLK|EQA|EQB|EQC|A|B|C|E|S|V)(?![A-Z])',model)
        if m: return m.group(1)+('-CLASS' if len(m.group(1))==1 else '')
    if make=='TESLA':
        m=re.match(r'^MODEL [3SXY]',model)
        if m: return m.group(0)
    if make=='MG':
        m=re.match(r'^(ZS|HS|MG3|MG4|MG5|MG ?\d|3|4|5|6|TF|ZR|ZT|MGB)(?![A-Z0-9])',model); return m.group(1) if m else 'OTHER'
    if make=='RENAULT' and model.startswith('ZOE'): return 'ZOE'
    if make=='VOLKSWAGEN' and re.match(r'^ID\.? ?[3457]',model): return 'ID.'+re.search(r'[3457]',model).group(0)
    for b in BASE.get(make,()):
        if model.startswith(b) and (len(model)==len(b) or not model[len(b)].isalnum()): return b
    return 'OTHER'
def results(b):
    tests=C(); fails=C(); ages=C(); mil=C(); ids=[]; cl_=[]; g_=[]; names={}
    for line in b.decode('utf-8','replace').split('\n'):
        p=line.replace('"','').rstrip('\r').split(D)
        if len(p)<14 or p[4]!='NT': continue
        res=p[5]
        if res not in ('P','F','PRS'): continue
        cl=p[3]; make=p[8].strip().upper(); make=MK.get(make,make); model=p[9].strip().upper(); bad=0 if res=='P' else 1
        try: age=int(p[2][:4])-int(p[13][:4])-(1 if p[2][5:10]<p[13][5:10] else 0)
        except Exception: age=-1
        try: m=int(p[6])
        except Exception: m=0
        fu=p[11]
        if cl in ('1','2'): g='BIKE|%s|%s|%s'%(make,model,p[12])
        elif HOME.search(make+' '+model) and make not in NOTHOME:
            u=HOME.search(make+' '+model).group(0); g='HOME|'+u
        elif cl=='4': g='CAR|%s|%s|%s'%(make,carname(make,model),'EL' if fu in ('EL','ELECTRIC') else '')
        elif cl=='7': g='VAN|%s|%s'%(make,' '.join(model.split()[:1]))
        else: continue
        a=age if 0<=age<=40 else -1
        tests[(g,a)]+=1
        if bad: fails[(g,a)]+=1
        if a>=0 and 0<m<400000: mil[(g,a if not g.startswith('BIKE') else -2,m//(1000))]+=1
        if bad:
            i=names.get((g,a)); 
            if i is None: i=names[(g,a)]=len(names)
            ids.append(int(p[0])); cl_.append(int(cl)); g_.append(i)
    return tests,fails,mil,np.array(ids,np.int64),np.array(cl_,np.int8),np.array(g_,np.int32),list(names)
def items(b):
    t=[]; r=[]
    for line in b.decode('utf-8','replace').split('\n'):
        p=line.replace('"','').rstrip('\r').split(D)
        if len(p)<3 or p[2] not in ('F','P'): continue
        try: t.append(int(p[0])); r.append(int(p[1]))
        except Exception: continue
    t=np.array(t,np.int64); r=np.array(r,np.int32)
    if not len(t): return C(),C(),0
    j=np.searchsorted(IDS,t); j[j==len(IDS)]=0; ok=IDS[j]==t; j=j[ok]; r=r[ok]
    if not len(j): return C(),C(),0
    cat=CATM[r.clip(0,CATM.shape[0]-1),CLS[j]]; it=ITM[r.clip(0,CATM.shape[0]-1),CLS[j]]
    k=np.unique(j.astype(np.int64)*4096+cat); gg=GRP[k//4096].astype(np.int64)*4096+(k%4096); u,c=np.unique(gg,return_counts=True); A=C(dict(zip(u.tolist(),c.tolist())))
    k=np.unique(j.astype(np.int64)*65536+it); gg=GRP2[k//65536].astype(np.int64)*65536+(k%65536); u,c=np.unique(gg,return_counts=True); B=C(dict(zip(u.tolist(),c.tolist())))
    return A,B,len(j)
def init(d):
    global D; D=d
def blocks(z):
    p=subprocess.Popen(['unzip','-p',z,'*.csv'],stdout=subprocess.PIPE); f=p.stdout; h=f.readline(); print(z,h[:240],file=sys.stderr); d='|' if h.count(b'|')>h.count(b',') else ','; yield d
    rest=b''
    while True:
        b=f.read(16<<20)
        if not b:
            if rest: yield rest
            return
        i=b.rfind(b'\n'); yield rest+b[:i]; rest=b[i+1:]
def main():
    global IDS,CLS,GRP,GRP2,CATM,ITM
    ctx=mp.get_context('fork'); N=int(os.environ.get('N','4'))
    g=blocks(sys.argv[1]); d=next(g); T,F,M=C(),C(),C(); L=[]; key={}
    with ctx.Pool(N,init,(d,)) as pool:
        for t,f,m,i,c,q,names in pool.imap_unordered(results,g,chunksize=1):
            T.update(t); F.update(f); M.update(m); mp_=np.array([key.setdefault(n,len(key)) for n in names] or [0],np.int32); L.append((i,c,mp_[q] if len(q) else q))
    IDS=np.concatenate([x[0] for x in L]); CLS=np.concatenate([x[1] for x in L]); GA=np.concatenate([x[2] for x in L]); o=np.argsort(IDS,kind='stable'); IDS=IDS[o]; CLS=CLS[o]; GA=GA[o]; L=None
    KA=[None]*len(key)
    for n,i in key.items(): KA[i]=n
    gn={}; toG=np.array([gn.setdefault(n[0],len(gn)) for n in KA],np.int32); GRP=toG[GA]; GN=[None]*len(gn)
    for n,i in gn.items(): GN[i]=n
    kinds=['BIKE','HOME','CAR','CAREL','VAN']; kd=np.array([kinds.index('CAREL' if n.startswith('CAR|') and n.endswith('|EL') else n.split('|')[0]) for n in GN],np.int32); GRP2=kd[GRP]
    print('failed tests',len(IDS),'groups',len(GN),file=sys.stderr)
    import csv
    R=[r for r in csv.reader(open(sys.argv[3]+'/detail.csv',encoding='utf-8-sig',errors='replace')) if len(r)>=10 and r[0].isdigit()]; G=[r for r in csv.reader(open(sys.argv[3]+'/group.csv',encoding='utf-8-sig',errors='replace')) if len(r)>=5 and r[0].isdigit()]
    top=max(int(r[0]) for r in R)+1; CATM=np.zeros((top,8),np.int32); ITM=np.zeros((top,8),np.int32); nm={}; inm={}
    for x in G:
        nm[(int(x[1]),int(x[0]))]=x[4]
    sec=sorted({(int(r[1]),int(r[9])) for r in R if r[9].strip().isdigit()}); names=sorted({nm.get(s,'?') for s in sec}); cid={n:i+1 for i,n in enumerate(names)}; inames=sorted({nm.get((int(r[1]),int(r[2])),'?') for r in R}); iid={n:i+1 for i,n in enumerate(inames)}
    for r in R:
        c=int(r[1])
        if c<8 and r[9].strip().isdigit(): CATM[int(r[0]),c]=cid[nm.get((c,int(r[9])),'?')]; ITM[int(r[0]),c]=iid[nm.get((c,int(r[2])),'?')]
    print('sections',names,len(inames),file=sys.stderr)
    g=blocks(sys.argv[2]); d=next(g); A,B,n=C(),C(),0
    with ctx.Pool(N,init,(d,)) as pool:
        for a,b,k in pool.imap_unordered(items,g,chunksize=1): A.update(a); B.update(b); n+=k
    print('fault rows',n,file=sys.stderr)
    tot=C(); 
    for (gname,a),v in T.items(): tot[gname]+=v
    out={'sections':['?']+names,'items':['?']+inames,'groups':{},'kinds':{}}
    for (gname,a),v in T.items():
        if tot[gname]<(60 if gname.startswith('BIKE') else 300): continue
        e=out['groups'].setdefault(gname,{'t':{},'f':{},'c':{},'m':{}}); e['t'][a]=v; e['f'][a]=F.get((gname,a),0)
    for k,v in A.items():
        e=out['groups'].get(GN[k//4096]); 
        if e: e['c'][k%4096]=v
    H=collections.defaultdict(list)
    for (gname,a,b),v in M.items():
        if gname in out['groups']: H[(gname,a)].append((b,v))
    for (gname,a),h in H.items():
        h.sort(); n=sum(v for _,v in h); s=0; q=[]
        for t in (.25,.5,.75):
            s=0
            for b,v in h:
                s+=v
                if s>=t*n: q.append(b); break
        out['groups'][gname]['m'][a]=[n]+q
    ks=collections.defaultdict(dict)
    for k,v in B.items(): ks[kinds[k//65536]][k%65536]=v
    out['kinds']={k:sorted(v.items(),key=lambda x:-x[1])[:60] for k,v in ks.items()}
    json.dump(out,open('study.json','w')); print('groups kept',len(out['groups']),file=sys.stderr)
if __name__=='__main__': main()
