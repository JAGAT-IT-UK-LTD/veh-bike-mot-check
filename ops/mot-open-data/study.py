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

# Friendly names for the bikes people search for. Left side: how the record names them (make, model, engine size). Anything not listed keeps its recorded name.
BIKES=[(m,re.compile(x),lo,hi,n) for m,x,lo,hi,n in [
('HONDA',r'^GLR',120,130,'Honda CB125F'),('HONDA',r'^WW',120,130,'Honda PCX125'),('HONDA',r'^NSC',100,115,'Honda Vision 110'),('HONDA',r'^NSC',45,55,'Honda Vision 50'),('HONDA',r'^CBF ?125|^CBF$',120,130,'Honda CBF125'),
('HONDA',r'^MSX',120,130,'Honda MSX125 Grom'),('HONDA',r'^SH',120,130,'Honda SH125'),('HONDA',r'^CBR ?125|^CBR$',120,130,'Honda CBR125R'),('HONDA',r'^CG ?125',120,130,'Honda CG125'),('HONDA',r'^NSS',120,130,'Honda Forza 125'),('HONDA',r'^NSS',270,285,'Honda Forza 300'),
('HONDA',r'^XL ?125',120,130,'Honda Varadero 125'),('HONDA',r'^Z ?125',120,130,'Honda Monkey 125'),('HONDA',r'^NC',740,750,'Honda NC750'),('HONDA',r'^NC',665,675,'Honda NC700'),('HONDA',r'^CRF',995,1000,'Honda CRF1000L Africa Twin'),('HONDA',r'^CRF',1080,1090,'Honda CRF1100L Africa Twin'),
('HONDA',r'^CB ?500|^CB$',470,472,'Honda CB500 (2013 on)'),('HONDA',r'^CB ?500',495,500,'Honda CB500 (to 2003)'),('HONDA',r'^CB ?650|^CB$',648,650,'Honda CB650'),('HONDA',r'^CBR ?600 ?F',595,600,'Honda CBR600F'),('HONDA',r'^CBR ?600 ?RR',595,600,'Honda CBR600RR'),
('HONDA',r'^CBR ?1000 ?RR',995,1001,'Honda CBR1000RR Fireblade'),('HONDA',r'^CBR ?900 ?RR',890,955,'Honda CBR900RR Fireblade'),('HONDA',r'^CBR ?1100 ?XX',1130,1140,'Honda CBR1100XX Blackbird'),('HONDA',r'^VFR ?800|^VFR$',780,783,'Honda VFR800'),('HONDA',r'^VFR ?750',745,750,'Honda VFR750'),
('HONDA',r'^ST ?1300',1255,1265,'Honda ST1300 Pan European'),('HONDA',r'^ST ?1100',1080,1090,'Honda ST1100 Pan European'),('HONDA',r'^NT ?650',645,650,'Honda NT650V Deauville'),('HONDA',r'^CMX ?500',470,472,'Honda CMX500 Rebel'),('HONDA',r'^CB ?1300',1280,1290,'Honda CB1300'),('HONDA',r'^CB ?600|^CB$',598,600,'Honda CB600 Hornet'),('HONDA',r'^C ?90',84,90,'Honda C90'),
('YAMAHA',r'^YBR',120,130,'Yamaha YBR125'),('YAMAHA',r'^YZF[ -]?R ?125|^YZF$',120,130,'Yamaha YZF-R125'),('YAMAHA',r'^MT[ -]?125|^MT$',120,130,'Yamaha MT-125'),('YAMAHA',r'^YS ?125',120,130,'Yamaha YS125'),('YAMAHA',r'^GPD|^NMAX',120,130,'Yamaha NMAX 125'),('YAMAHA',r'^WR',120,130,'Yamaha WR125'),('YAMAHA',r'^DT ?125',120,130,'Yamaha DT125'),('YAMAHA',r'^X-?MAX',120,130,'Yamaha XMAX 125'),
('YAMAHA',r'^MT[ -]?07|^MT$',688,690,'Yamaha MT-07'),('YAMAHA',r'^MT-09 TRACER|^TRACER 9|^MT-?09 TRACER',845,892,'Yamaha Tracer 900'),('YAMAHA',r'^MT[ -]?09|^MT$',845,892,'Yamaha MT-09'),('YAMAHA',r'^MT[ -]?10|^MT$',997,999,'Yamaha MT-10'),('YAMAHA',r'^TRACER 7',688,690,'Yamaha Tracer 700'),
('YAMAHA',r'^YZF[ -]?R1(?!2)',997,999,'Yamaha YZF-R1'),('YAMAHA',r'^(YZF[ -]?)?R6',598,601,'Yamaha YZF-R6'),('YAMAHA',r'^FZS ?600',595,600,'Yamaha FZS600 Fazer'),('YAMAHA',r'^FZS ?1000',995,1000,'Yamaha FZS1000 Fazer'),('YAMAHA',r'^FZ ?6',595,600,'Yamaha FZ6'),('YAMAHA',r'^XJR ?1300',1245,1255,'Yamaha XJR1300'),('YAMAHA',r'^XJ ?600',595,600,'Yamaha XJ600'),('YAMAHA',r'^FJR',1295,1300,'Yamaha FJR1300'),('YAMAHA',r'^XSR',688,690,'Yamaha XSR700'),('YAMAHA',r'^XSR',845,892,'Yamaha XSR900'),('YAMAHA',r'^TENERE ?700|^XTZ ?690',688,690,'Yamaha Tenere 700'),
('SUZUKI',r'^SV ?650',644,646,'Suzuki SV650'),('SUZUKI',r'^GSF ?600',595,600,'Suzuki GSF600 Bandit'),('SUZUKI',r'^GSF ?650',640,660,'Suzuki GSF650 Bandit'),('SUZUKI',r'^GSF ?1200',1150,1160,'Suzuki GSF1200 Bandit'),('SUZUKI',r'^GSX-?R ?600',595,601,'Suzuki GSX-R600'),('SUZUKI',r'^GSX-?R ?750',745,751,'Suzuki GSX-R750'),('SUZUKI',r'^GSX-?R ?1000',985,1001,'Suzuki GSX-R1000'),('SUZUKI',r'^GSX ?1300',1295,1345,'Suzuki GSX1300R Hayabusa'),('SUZUKI',r'^GSX ?1400',1400,1405,'Suzuki GSX1400'),('SUZUKI',r'^DL',644,646,'Suzuki V-Strom 650'),('SUZUKI',r'^DL',990,1040,'Suzuki V-Strom 1000'),('SUZUKI',r'^SV ?1000',990,1000,'Suzuki SV1000'),('SUZUKI',r'^GS ?500',485,490,'Suzuki GS500'),('SUZUKI',r'^GZ ?125',120,130,'Suzuki GZ125 Marauder'),
('KAWASAKI',r'^ZX-?6R|^ZX ?6',595,640,'Kawasaki ZX-6R Ninja'),('KAWASAKI',r'^ZX-?9R',895,900,'Kawasaki ZX-9R Ninja'),('KAWASAKI',r'^ZX-?10R',995,1000,'Kawasaki ZX-10R Ninja'),('KAWASAKI',r'^ZX-?12R',1195,1205,'Kawasaki ZX-12R'),('KAWASAKI',r'^ER-?6|^ER$|^ER ?650|^EX ?650|^EX$',645,650,'Kawasaki ER-6 and Ninja 650'),('KAWASAKI',r'^ER-?5|^ER ?500',495,500,'Kawasaki ER-5'),('KAWASAKI',r'^ZX ?1000 ?W|^ZX$',1040,1045,'Kawasaki Z1000SX'),('KAWASAKI',r'^ZZ-?R ?600',595,600,'Kawasaki ZZR600'),('KAWASAKI',r'^KLE',645,650,'Kawasaki Versys 650'),
('BMW',r'^R',1165,1175,'BMW R 1200'),('BMW',r'^R',1250,1256,'BMW R 1250'),('BMW',r'^R',1125,1135,'BMW R 1150'),('BMW',r'^S ?1000',995,1001,'BMW S 1000'),('BMW',r'^F',797,799,'BMW F 800'),('BMW',r'^F',850,855,'BMW F 750 and F 850'),('BMW',r'^K',1645,1650,'BMW K 1600'),('BMW',r'^G ?310',310,315,'BMW G 310'),('BMW',r'^F',650,655,'BMW F 650'),
('TRIUMPH',r'^TIGER',799,801,'Triumph Tiger 800'),('TRIUMPH',r'^TIGER',885,890,'Triumph Tiger 900'),('TRIUMPH',r'^TIGER',1155,1220,'Triumph Tiger 1200'),('TRIUMPH',r'^TIGER',1045,1055,'Triumph Tiger 1050'),('TRIUMPH',r'^BONNEVILLE',785,870,'Triumph Bonneville (790 and 865)'),('TRIUMPH',r'^BONNEVILLE',895,905,'Triumph Bonneville (900)'),('TRIUMPH',r'^BONNEVILLE',1195,1205,'Triumph Bonneville (1200)'),('TRIUMPH',r'^STREET TRIPLE|^STREET$',670,770,'Triumph Street Triple'),('TRIUMPH',r'^SPEED TRIPLE|^SPEED$',1045,1055,'Triumph Speed Triple 1050'),('TRIUMPH',r'^SPRINT',950,1055,'Triumph Sprint'),('TRIUMPH',r'^THRUXTON',860,1205,'Triumph Thruxton'),('TRIUMPH',r'^DAYTONA',670,680,'Triumph Daytona 675'),('TRIUMPH',r'^ROCKET',2290,2460,'Triumph Rocket'),
('DUCATI',r'^MULTISTRADA',930,1265,'Ducati Multistrada'),('DUCATI',r'^SCRAMBLER',800,805,'Ducati Scrambler'),('DUCATI',r'^M(ONSTER)?(?![A-Z])',580,1210,'Ducati Monster'),('DUCATI',r'DIAVEL',1195,1265,'Ducati Diavel'),
('HARLEY-DAVIDSON',r'^XL',880,885,'Harley-Davidson Sportster 883'),('HARLEY-DAVIDSON',r'^XL',1198,1205,'Harley-Davidson Sportster 1200'),
('PIAGGIO',r'VESPA',120,130,'Vespa 125'),('PIAGGIO',r'VESPA',275,280,'Vespa 300'),('PIAGGIO',r'^ZIP',45,55,'Piaggio Zip 50'),('PIAGGIO',r'^LIBERTY',120,130,'Piaggio Liberty 125'),('PEUGEOT',r'^KISBEE',45,55,'Peugeot Kisbee 50'),('PEUGEOT',r'^SPEEDFIGHT',45,55,'Peugeot Speedfight 50'),('PEUGEOT',r'^SPEEDFIGHT',120,130,'Peugeot Speedfight 125'),('PEUGEOT',r'^TWEET',120,130,'Peugeot Tweet 125'),
('KTM',r'^125|^RC ?125|^DUKE',120,130,'KTM 125 Duke and RC'),('KTM',r'^390|^RC ?390',370,400,'KTM 390 Duke and RC'),('KEEWAY',r'^SUPERLIGHT',120,130,'Keeway Superlight 125'),('BENELLI',r'^TORNADO NAKED|^TNT',120,130,'Benelli TNT 125'),
('LEXMOTO',r'.',120,130,'Lexmoto (all 125 models)'),('LEXMOTO',r'.',45,55,'Lexmoto (all 50 models)'),('SINNIS',r'.',120,130,'Sinnis (all 125 models)'),('MUTT',r'.',120,130,'Mutt (all 125 models)'),('ZONTES',r'.',120,130,'Zontes (all 125 models)'),('AJS',r'.',120,130,'AJS (all 125 models)'),
('ROYAL ENFIELD',r'^INTERCEPTOR',645,652,'Royal Enfield Interceptor 650'),('ROYAL ENFIELD',r'^HIMALAYAN',405,455,'Royal Enfield Himalayan'),('ROYAL ENFIELD',r'^(CLASSIC|BULLET|BULLT)',495,500,'Royal Enfield Bullet and Classic 500'),('ROYAL ENFIELD',r'^METEOR',345,352,'Royal Enfield Meteor 350'),('ROYAL ENFIELD',r'^CLASSIC',345,352,'Royal Enfield Classic 350'),
('HONDA',r'^CRF',245,255,'Honda CRF250'),('HONDA',r'^CBR ?650|^CBR$',648,650,'Honda CBR650'),('HONDA',r'^CB ?1000|^CB$',996,999,'Honda CB1000R'),('HONDA',r'^CBR ?500|^CBR$',470,472,'Honda CBR500R'),('HONDA',r'^VTR ?1000 ?F',990,1000,'Honda VTR1000 Firestorm'),('HONDA',r'^VFR',1235,1240,'Honda VFR1200'),('HONDA',r'^CBF ?600',597,600,'Honda CBF600'),
('APRILIA',r'^RSV ?4|^RSV',998,1080,'Aprilia RSV 1000 and RSV4'),('APRILIA',r'^TUONO',996,1080,'Aprilia Tuono'),('APRILIA',r'^RS ?125',120,130,'Aprilia RS125'),('TRIUMPH',r'^STREET',895,905,'Triumph Street Twin'),('TRIUMPH',r'^DAYTONA',950,960,'Triumph Daytona 955i'),('TRIUMPH',r'^TIGER',950,960,'Triumph Tiger 955i'),('TRIUMPH',r'^SCRAMBLER',1195,1205,'Triumph Scrambler 1200'),
('PIAGGIO',r'VESPA',45,55,'Vespa 50'),('YAMAHA',r'^XVS ?650',645,650,'Yamaha XVS650 Drag Star'),('YAMAHA',r'^XV ?535',530,540,'Yamaha XV535 Virago'),('YAMAHA',r'^TDM ?900',890,900,'Yamaha TDM900'),('KAWASAKI',r'^ZX|^ZZ-?R',1352,1445,'Kawasaki ZZR1400 and ZX-14R'),('BMW',r'^R ?1100',1080,1090,'BMW R 1100'),('MOTO GUZZI',r'^V7',740,860,'Moto Guzzi V7'),
('SUR-RON',r'.',0,60,'Sur-Ron (electric)'),('SURRON',r'.',0,60,'Sur-Ron (electric)')]]
def bikename(make,model,cc):
    try: c=int(cc or 0)
    except Exception: c=0
    for m,x,lo,hi,n in BIKES:
        if m==make and lo<=c<=hi and x.search(model): return n
    return None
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
        if cl in ('1','2'):
            bn=bikename(make,model,p[12]); g='BIKE|%s'%bn if bn else 'BIKE|%s|%s|%s'%(make,model,p[12])
        elif HOME.search(make+' '+model) and make not in NOTHOME:
            u=HOME.search(make+' '+model).group(0); g='HOME|'+u
        elif cl=='4': g='CAR|%s|%s|%s'%(make,carname(make,model),'EL' if fu in ('EL','ELECTRIC') else '')
        elif cl=='7': g='VAN|%s|%s'%(make,' '.join(model.split()[:1]))
        else: continue
        a=age if 0<=age<=40 else -1
        tests[(g,a)]+=1
        if bad: fails[(g,a)]+=1
        if a>=0 and 0<m<400000: mil[(g,a if not g.startswith('BIKE') else -2,m//(1000))]+=1
        # whole kinds by age (bikes split by engine size), so a page can say what is usual at each age
        if g.startswith('BIKE'):
            try: cc=int(p[12] or 0)
            except Exception: cc=0
            w='KIND|BIKE up to 125' if 0<cc<=125 else 'KIND|BIKE 126 to 600' if 125<cc<=600 else 'KIND|BIKE over 600' if cc>600 else 'KIND|BIKE other'
        else: w='KIND|'+('CAREL' if g.startswith('CAR|') and g.endswith('|EL') else g.split('|')[0])
        tests[(w,a)]+=1
        if bad: fails[(w,a)]+=1
        if a>=0 and 0<m<400000: mil[(w,a,m//1000)]+=1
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
