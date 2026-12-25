# Small made up files with known answers, run before the real count so a wrong count stops the job.
import json, os, subprocess, sys, tempfile, zipfile
H='test_id,vehicle_id,test_date,test_class_id,test_type,test_result,test_mileage,postcode_area,make,model,colour,fuel_type,cylinder_capacity,first_use_date'
rows={2024:[],2025:[]}; n=[0]
def t(v,d,res,m,mk,mo,fu,area='WV',ty='NT',fuel='PE'):
    n[0]+=1; rows[int(d[:4])].append(','.join(map(str,[n[0],v,d,4,ty,res,m,area,mk,mo,'BLACK',fuel,1798,fu])))
for d,m in (('2024-01-10',100000),('2024-07-09',120000),('2025-01-08',140000),('2025-07-07',160000)): t(1,d,'P',m,'TOYOTA','PRIUS','2019-01-10')      # taxi rhythm
t(2,'2024-03-01','P',30000,'FORD','FIESTA','2016-03-01','CV'); t(2,'2025-02-27','P',37000,'FORD','FIESTA','2016-03-01','CV')                           # once a year
t(3,'2025-05-01','P',30000,'TOYOTA','COROLLA','2024-04-28')                                                                                            # tested at one year old
t(4,'2024-04-01','F',50000,'FORD','FOCUS','2014-04-01','CV'); t(4,'2024-04-05','P',50001,'FORD','FOCUS','2014-04-01','CV','RT'); t(4,'2025-04-02','P',56000,'FORD','FOCUS','2014-04-01','CV')   # a fail and its retest
for d in ('2024-01-10','2024-06-10','2024-12-01'): t(5,d,'P',90000,'SKODA','OCTAVIA','2018-01-10')                                                      # rhythm, but no pass in 2025
t(6,'2025-01-10','P',80000,'SKODA','OCTAVIA','2018-01-10'); t(6,'2025-06-10','PRS',84000,'SKODA','OCTAVIA','2018-01-10')                                # one close pass only
T=tempfile.mkdtemp(); here=os.path.dirname(os.path.abspath(__file__))
for y in rows:
    with zipfile.ZipFile(f'{T}/r{y}.zip','w') as z: z.writestr(f'a{y}.csv',H+'\n'+'\n'.join(rows[y])+'\n')
subprocess.run([sys.executable,here+'/taxi.py',f'{T}/r2024.zip',f'{T}/r2025.zip'],cwd=T,env={**os.environ,'LEAST':'1'},check=True)
o=json.load(open(T+'/taxi.json')); want={'vehicles':5,'two_or_more_close_passes':1,'one_close_pass':1,'tested_before_30_months':1,'over_20000_a_year':2,'signs':{'0':3,'1':0,'2':2,'3':0}}
bad={k:(o[k],v) for k,v in want.items() if o[k]!=v}
if o['by_model'].get('TOYOTA|PRIUS|')!=[1,1,0,1]: bad['prius']=o['by_model']
if o['by_area'].get('WV',[0,0])[:2]!=[3,1]: bad['area']=o['by_area']
print('BAD',bad) if bad else print('small test GOOD'); sys.exit(1 if bad else 0)
