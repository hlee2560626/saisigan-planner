// Sources: archived GMU 2023–24 CDS BS and CDS course descriptions.
// GMU 2023–24 core course titles and credits.
const core = [
 ['CDS 130','Computing for Scientists',3],
 ['CDS 151','Data Ethics in an Information Society',1],
 ['CDS 230','Modeling and Simulation I',3],
 ['CDS 301','Scientific Information and Data Visualization',3],
 ['CDS 302','Scientific Data and Databases',3],
 ['CDS 303','Scientific Data Mining',3]
];
const credits = Object.fromEntries(core.map(([code,,credit])=>[code,credit]));
const buckets = {
 '확장전공':[18,'CDS 101,CDS 102,CDS 201,CDS 205,CDS 251,CDS 292,CDS 403,CDS 411,CDS 421,CDS 461,CDS 468,CSI 500,CSI 501'],
 '수학':[10,'MATH 113,MATH 114,MATH 125,MATH 203,MATH 446'],
 '통계':[6,'STAT 250,STAT 350,STAT 344,STAT 346']
};
for(const [,codes] of Object.values(buckets)) for(const code of codes.split(',')) credits[code]=3;
Object.assign(credits,{'MATH 113':4,'MATH 114':4,'CDS 102':1});
function parseHistory(raw){
 const codes=(raw.toUpperCase().match(/\b[A-Z]{2,6}[ \t]*\d{3}[A-Z]?\b/g)||[]).map(x=>x.replace(/\s/g,'').replace(/(\d)/,' $1'));
 return new Set(codes);
}
function audit(history){
 return Object.entries(buckets).map(([name,[target,list]])=>{
  const earned=list.split(',').filter(code=>history.has(code)&&(!['CDS 101','CDS 102'].includes(code)||(history.has('CDS 101')&&history.has('CDS 102')))).reduce((n,code)=>n+credits[code],0);
  return {name,target,earned};
 });
}
const facultyProfiles = {
 'Carlos Cruz':[2594646,3.8,3.2,6],
 'Hoda Bidkhori':[2824007,2.2,1.8,6],
 'Mariia Belaia':[2975571,4.8,2.5,6],
 'Sharmin Abdullah':[2768953,4.3,2.1,28],
 'Ralph Romanelli':[2483193,4.2,2.6,21],
 'William Lamberti':[2227235,3.4,1.6,8],
 'Clifton Russ':[2816760,2.4,3.2,13],
 'John Schuler':[3063106,3.4,2.2,5],
 'Hamdi Kavak':[2600632,4.6,2.3,9],
 'Melanie Swartz':[2719596,4.6,2.5,8],
 'Carmen Iasiello':[2778197,3.3,2,6]
};
const catalogTopics=[
 '과학 문제 해결을 위한 계산 모델링과 데이터 분석을 다룹니다.',
 '과학·기술 정보를 사용하는 과정에서 생기는 데이터 윤리 문제를 다룹니다.',
 '여러 계산 환경에서 과학 모델을 만들고 시뮬레이션합니다.',
 '시뮬레이션과 복잡한 데이터의 패턴을 시각화합니다.',
 '데이터베이스 설계와 질의, 분산 데이터 시스템을 다룹니다.',
 '과학 데이터에서 패턴을 찾는 통계·머신러닝·시각화 기법을 다룹니다.'
];

let catalogSnapshot={"asOf":"2026-11-30T03:40:13.914075+00:00","sections":[{"code":"CDS 130","section":"001","crn":"19517","campus":"Fairfax","method":"On-campus F2F 76-100%","instructor":"Ralph Romanelli","meetings":[{"days":[1,3],"start":"0900","end":"1015","first":"2027-01-19","last":"2027-05-12"}],"seats":0,"cross":null,"open":true,"linked":false,"wait":1},{"code":"CDS 130","section":"003","crn":"19518","campus":"Fairfax","method":"On-campus F2F 76-100%","instructor":"Ralph Romanelli","meetings":[{"days":[0,2],"start":"1200","end":"1315","first":"2027-01-19","last":"2027-05-12"}],"seats":0,"cross":null,"open":true,"linked":false,"wait":3},{"code":"CDS 130","section":"004","crn":"19519","campus":"Fairfax","method":"On-campus F2F 76-100%","instructor":"Sharmin Abdullah","meetings":[{"days":[0,2],"start":"1630","end":"1745","first":"2027-01-19","last":"2027-05-12"}],"seats":4,"cross":null,"open":true,"linked":false,"wait":0},{"code":"CDS 130","section":"005","crn":"19520","campus":"Fairfax","method":"On-campus F2F 76-100%","instructor":"William Lamberti","meetings":[{"days":[1,3],"start":"1500","end":"1615","first":"2027-01-19","last":"2027-05-12"}],"seats":18,"cross":null,"open":true,"linked":false,"wait":0},{"code":"CDS 130","section":"007","crn":"19521","campus":"Fairfax","method":"On-campus F2F 76-100%","instructor":"Bill Kennedy","meetings":[{"days":[0,2],"start":"0900","end":"1015","first":"2027-01-19","last":"2027-05-12"}],"seats":9,"cross":null,"open":true,"linked":false,"wait":0},{"code":"CDS 130","section":"DL1","crn":"19604","campus":"Online","method":"Off-campus F2F 0-1% Async","instructor":"담당 미정","meetings":[{"days":[],"start":null,"end":null,"first":"2027-01-19","last":"2027-05-12"}],"seats":0,"cross":null,"open":true,"linked":false,"wait":2},{"code":"CDS 130","section":"DL2","crn":"19605","campus":"Online","method":"Off-campus F2F 0-1% Sync","instructor":"Ralph Romanelli","meetings":[{"days":[1],"start":"1630","end":"1910","first":"2027-01-19","last":"2027-05-12"}],"seats":19,"cross":null,"open":true,"linked":false,"wait":0},{"code":"CDS 130","section":"DL3","crn":"19606","campus":"Online","method":"Off-campus F2F 0-1% Async","instructor":"Sharmin Abdullah","meetings":[{"days":[],"start":null,"end":null,"first":"2027-01-19","last":"2027-05-12"}],"seats":0,"cross":null,"open":true,"linked":false,"wait":3},{"code":"CDS 130","section":"DL4","crn":"19607","campus":"Online","method":"Off-campus F2F 0-1% Async","instructor":"Mohamed Adel Slamani","meetings":[{"days":[],"start":null,"end":null,"first":"2027-01-19","last":"2027-05-12"}],"seats":0,"cross":null,"open":true,"linked":false,"wait":3},{"code":"CDS 130","section":"DL5","crn":"19608","campus":"Online","method":"Off-campus F2F 0-1% Async","instructor":"Sharmin Abdullah","meetings":[{"days":[],"start":null,"end":null,"first":"2027-01-19","last":"2027-05-12"}],"seats":0,"cross":null,"open":true,"linked":false,"wait":3},{"code":"CDS 130","section":"DL6","crn":"19609","campus":"Online","method":"Off-campus F2F 0-1% Async","instructor":"William Lamberti","meetings":[{"days":[],"start":null,"end":null,"first":"2027-01-19","last":"2027-05-12"}],"seats":0,"cross":null,"open":true,"linked":false,"wait":0},{"code":"CDS 130","section":"DL8","crn":"20022","campus":"Online","method":"Off-campus F2F 0-1% Sync","instructor":"William Lamberti","meetings":[{"days":[0],"start":"1630","end":"1910","first":"2027-01-19","last":"2027-05-12"}],"seats":31,"cross":null,"open":true,"linked":false,"wait":0},{"code":"CDS 130","section":"K01","crn":"10267","campus":"Mason Korea","method":"On-campus F2F 76-100%","instructor":"John Leung","meetings":[{"days":[3],"start":"1200","end":"1440","first":"2027-02-22","last":"2027-06-16"}],"seats":4,"cross":null,"open":true,"linked":false,"wait":0},{"code":"CDS 130","section":"K02","crn":"10268","campus":"Mason Korea","method":"On-campus F2F 76-100%","instructor":"John Leung","meetings":[{"days":[2],"start":"1700","end":"1940","first":"2027-02-22","last":"2027-06-16"}],"seats":0,"cross":null,"open":false,"linked":false,"wait":0},{"code":"CDS 151","section":"DL1","crn":"19611","campus":"Online","method":"Off-campus F2F 0-1% Async","instructor":"Clifton Russ","meetings":[{"days":[],"start":null,"end":null,"first":"2027-01-19","last":"2027-05-12"}],"seats":3,"cross":null,"open":true,"linked":false,"wait":0},{"code":"CDS 151","section":"DL2","crn":"19612","campus":"Online","method":"Off-campus F2F 0-1% Async","instructor":"Clifton Russ","meetings":[{"days":[],"start":null,"end":null,"first":"2027-01-19","last":"2027-05-12"}],"seats":24,"cross":null,"open":true,"linked":false,"wait":0},{"code":"CDS 151","section":"DL3","crn":"19613","campus":"Online","method":"Off-campus F2F 0-1% Async","instructor":"Clifton Russ","meetings":[{"days":[],"start":null,"end":null,"first":"2027-01-19","last":"2027-05-12"}],"seats":24,"cross":null,"open":true,"linked":false,"wait":0},{"code":"CDS 151","section":"K01","crn":"10465","campus":"Mason Korea","method":"On-campus F2F 76-100%","instructor":"Sohyun Park","meetings":[{"days":[0],"start":"1030","end":"1145","first":"2027-02-22","last":"2027-06-16"}],"seats":16,"cross":null,"open":true,"linked":false,"wait":0},{"code":"CDS 230","section":"001","crn":"19524","campus":"Fairfax","method":"On-campus F2F 76-100%","instructor":"Carlos Cruz","meetings":[{"days":[1,3],"start":"1500","end":"1615","first":"2027-01-19","last":"2027-05-12"}],"seats":6,"cross":null,"open":true,"linked":false,"wait":0},{"code":"CDS 230","section":"002","crn":"19525","campus":"Fairfax","method":"On-campus F2F 76-100%","instructor":"Hoda Bidkhori","meetings":[{"days":[0,2],"start":"1030","end":"1145","first":"2027-01-19","last":"2027-05-12"}],"seats":13,"cross":null,"open":true,"linked":false,"wait":0},{"code":"CDS 230","section":"DL1","crn":"19615","campus":"Online","method":"Off-campus F2F 0-1% Async","instructor":"John Schuler","meetings":[{"days":[],"start":null,"end":null,"first":"2027-01-19","last":"2027-05-12"}],"seats":0,"cross":null,"open":true,"linked":false,"wait":5},{"code":"CDS 230","section":"K01","crn":"10270","campus":"Mason Korea","method":"On-campus F2F 76-100%","instructor":"Kyungsub Steve Choi","meetings":[{"days":[1],"start":"1330","end":"1610","first":"2027-02-22","last":"2027-06-16"}],"seats":0,"cross":null,"open":true,"linked":false,"wait":1},{"code":"CDS 301","section":"001","crn":"19529","campus":"Fairfax","method":"On-campus F2F 76-100%","instructor":"담당 미정","meetings":[{"days":[0,2],"start":"1330","end":"1445","first":"2027-01-19","last":"2027-05-12"}],"seats":26,"cross":null,"open":true,"linked":false,"wait":0},{"code":"CDS 301","section":"002","crn":"19530","campus":"Fairfax","method":"On-campus F2F 76-100%","instructor":"John Schuler","meetings":[{"days":[1,3],"start":"1500","end":"1615","first":"2027-01-19","last":"2027-05-12"}],"seats":23,"cross":null,"open":true,"linked":false,"wait":0},{"code":"CDS 301","section":"DL1","crn":"19618","campus":"Online","method":"Off-campus F2F 0-1% Async","instructor":"Hamdi Kavak","meetings":[{"days":[],"start":null,"end":null,"first":"2027-01-19","last":"2027-05-12"}],"seats":10,"cross":null,"open":true,"linked":false,"wait":0},{"code":"CDS 301","section":"DL2","crn":"19619","campus":"Online","method":"Off-campus F2F 0-1% Async","instructor":"Melanie Swartz","meetings":[{"days":[],"start":null,"end":null,"first":"2027-01-19","last":"2027-05-12"}],"seats":7,"cross":7,"open":true,"linked":false,"wait":0},{"code":"CDS 301","section":"K01","crn":"10271","campus":"Mason Korea","method":"On-campus F2F 76-100%","instructor":"Utku Ozbulak","meetings":[{"days":[0],"start":"0900","end":"1140","first":"2027-02-22","last":"2027-06-16"}],"seats":3,"cross":8,"open":true,"linked":false,"wait":0},{"code":"CDS 302","section":"001","crn":"19531","campus":"Fairfax","method":"On-campus F2F 76-100%","instructor":"Mariia Belaia","meetings":[{"days":[1],"start":"1630","end":"1910","first":"2027-01-19","last":"2027-05-12"}],"seats":23,"cross":27,"open":true,"linked":false,"wait":0},{"code":"CDS 302","section":"DL1","crn":"19620","campus":"Online","method":"Off-campus F2F 0-1% Async","instructor":"Carmen Iasiello","meetings":[{"days":[],"start":null,"end":null,"first":"2027-01-19","last":"2027-05-12"}],"seats":10,"cross":null,"open":true,"linked":false,"wait":0},{"code":"CDS 302","section":"DL2","crn":"19621","campus":"Online","method":"Off-campus F2F 0-1% Sync","instructor":"John Schuler","meetings":[{"days":[2],"start":"1920","end":"2200","first":"2027-01-19","last":"2027-05-12"}],"seats":24,"cross":null,"open":true,"linked":false,"wait":0},{"code":"CDS 302","section":"DL3","crn":"19622","campus":"Online","method":"Off-campus F2F 0-1% Async","instructor":"Melanie Swartz","meetings":[{"days":[],"start":null,"end":null,"first":"2027-01-19","last":"2027-05-12"}],"seats":8,"cross":null,"open":true,"linked":false,"wait":0},{"code":"CDS 302","section":"K01","crn":"10272","campus":"Mason Korea","method":"On-campus F2F 76-100%","instructor":"John Leung","meetings":[{"days":[2],"start":"1400","end":"1640","first":"2027-02-22","last":"2027-06-16"}],"seats":13,"cross":18,"open":true,"linked":false,"wait":0},{"code":"CDS 303","section":"001","crn":"19532","campus":"Fairfax","method":"On-campus F2F 76-100%","instructor":"Brian Colchao","meetings":[{"days":[0],"start":"1030","end":"1310","first":"2027-01-19","last":"2027-05-12"}],"seats":16,"cross":null,"open":true,"linked":false,"wait":0},{"code":"CDS 303","section":"DL1","crn":"19623","campus":"Online","method":"Off-campus F2F 0-1% Async","instructor":"Carmen Iasiello","meetings":[{"days":[],"start":null,"end":null,"first":"2027-01-19","last":"2027-05-12"}],"seats":0,"cross":null,"open":true,"linked":false,"wait":0},{"code":"CDS 303","section":"DL2","crn":"19624","campus":"Online","method":"Off-campus F2F 0-1% Async","instructor":"Carmen Iasiello","meetings":[{"days":[],"start":null,"end":null,"first":"2027-01-19","last":"2027-05-12"}],"seats":22,"cross":null,"open":true,"linked":false,"wait":0},{"code":"CDS 303","section":"K01","crn":"10273","campus":"Mason Korea","method":"On-campus F2F 76-100%","instructor":"Sohyun Park","meetings":[{"days":[0,2],"start":"1530","end":"1645","first":"2027-02-22","last":"2027-06-16"}],"seats":15,"cross":null,"open":true,"linked":false,"wait":0}],"extended":[{"code":"CDS 201","section":"001","crn":"19522","campus":"Fairfax","method":"On-campus F2F 76-100%","instructor":"John Schuler","meetings":[{"days":[1,3],"start":"1200","end":"1315","first":"2027-01-19","last":"2027-05-12"}],"seats":10,"cross":null,"open":true,"linked":false,"wait":0},{"code":"CDS 205","section":"001","crn":"19523","campus":"Fairfax","method":"On-campus F2F 76-100%","instructor":"Stephen Scott","meetings":[{"days":[1,3],"start":"1200","end":"1315","first":"2027-01-19","last":"2027-05-12"}],"seats":8,"cross":null,"open":true,"linked":false,"wait":0},{"code":"CDS 205","section":"DL1","crn":"19614","campus":"Online","method":"Off-campus F2F 0-1% Sync","instructor":"Mariia Belaia","meetings":[{"days":[0,2],"start":"1030","end":"1145","first":"2027-01-19","last":"2027-05-12"}],"seats":16,"cross":null,"open":true,"linked":false,"wait":0},{"code":"CDS 251","section":"001","crn":"19526","campus":"Fairfax","method":"On-campus F2F 76-100%","instructor":"Daniel Sponseller","meetings":[{"days":[3],"start":"1330","end":"1610","first":"2027-01-19","last":"2027-05-12"}],"seats":16,"cross":null,"open":true,"linked":false,"wait":0},{"code":"CDS 251","section":"002","crn":"19527","campus":"Fairfax","method":"On-campus F2F 76-100%","instructor":"Greg Helmick","meetings":[{"days":[2],"start":"1630","end":"1910","first":"2027-01-19","last":"2027-05-12"}],"seats":21,"cross":null,"open":true,"linked":false,"wait":0},{"code":"CDS 251","section":"DL1","crn":"19616","campus":"Online","method":"Off-campus F2F 0-1% Sync","instructor":"Vrinda Malhotra","meetings":[{"days":[1,3],"start":"1330","end":"1445","first":"2027-01-19","last":"2027-05-12"}],"seats":18,"cross":null,"open":true,"linked":false,"wait":0},{"code":"CDS 292","section":"001","crn":"19528","campus":"Fairfax","method":"On-campus F2F 76-100%","instructor":"Mailun Zhang","meetings":[{"days":[1,3],"start":"1330","end":"1445","first":"2027-01-19","last":"2027-05-12"}],"seats":9,"cross":null,"open":true,"linked":false,"wait":0},{"code":"CDS 292","section":"DL1","crn":"19617","campus":"Online","method":"Off-campus F2F 0-1% Async","instructor":"Eduardo Lopez Atencio","meetings":[{"days":[],"start":null,"end":null,"first":"2027-01-19","last":"2027-05-12"}],"seats":1,"cross":null,"open":true,"linked":false,"wait":1},{"code":"CDS 292","section":"K01","crn":"20343","campus":"Mason Korea","method":"On-campus F2F 76-100%","instructor":"Sohyun Park","meetings":[{"days":[0,2],"start":"0900","end":"1015","first":"2027-02-22","last":"2027-06-16"}],"seats":3,"cross":null,"open":true,"linked":false,"wait":0},{"code":"CDS 421","section":"DL1","crn":"19627","campus":"Online","method":"Off-campus F2F 0-1% Sync","instructor":"Arie Croitoru","meetings":[{"days":[3],"start":"1330","end":"1610","first":"2027-01-19","last":"2027-05-12"}],"seats":0,"cross":null,"open":true,"linked":false,"wait":13}],"fallHistory":[{"code":"CDS 130","campus":"Fairfax"},{"code":"CDS 130","campus":"Fairfax"},{"code":"CDS 130","campus":"Fairfax"},{"code":"CDS 130","campus":"Fairfax"},{"code":"CDS 130","campus":"Fairfax"},{"code":"CDS 130","campus":"Fairfax"},{"code":"CDS 130","campus":"Online"},{"code":"CDS 130","campus":"Online"},{"code":"CDS 130","campus":"Online"},{"code":"CDS 130","campus":"Online"},{"code":"CDS 130","campus":"Online"},{"code":"CDS 130","campus":"Online"},{"code":"CDS 130","campus":"Online"},{"code":"CDS 130","campus":"Online"},{"code":"CDS 130","campus":"Mason Korea"},{"code":"CDS 151","campus":"Online"},{"code":"CDS 151","campus":"Online"},{"code":"CDS 151","campus":"Online"},{"code":"CDS 151","campus":"Mason Korea"},{"code":"CDS 230","campus":"Fairfax"},{"code":"CDS 230","campus":"Fairfax"},{"code":"CDS 230","campus":"Online"},{"code":"CDS 230","campus":"Mason Korea"},{"code":"CDS 301","campus":"Fairfax"},{"code":"CDS 301","campus":"Online"},{"code":"CDS 301","campus":"Online"},{"code":"CDS 301","campus":"Online"},{"code":"CDS 301","campus":"Mason Korea"},{"code":"CDS 302","campus":"Fairfax"},{"code":"CDS 302","campus":"Online"},{"code":"CDS 302","campus":"Online"},{"code":"CDS 302","campus":"Mason Korea"},{"code":"CDS 303","campus":"Fairfax"},{"code":"CDS 303","campus":"Online"},{"code":"CDS 303","campus":"Online"},{"code":"CDS 303","campus":"Online"},{"code":"CDS 303","campus":"Mason Korea"}]};
const term=t=>(2027+Math.floor(t/2))+'년 '+(t%2?'가을':'봄');
const notes={
 'CDS 303|Carmen Iasiello':{text:'2024·2025년 동일 과목 후기에서 과제와 기말 프로젝트가 언급됐습니다.',tags:['project']},
 'CDS 230|Carlos Cruz':{text:'동일 과목 후기에서 파이썬 실습과 질문에 대한 빠른 응답을 언급했습니다.',tags:['python']},
 'CDS 230|Hoda Bidkhori':{text:'2025년 동일 과목 후기는 파이썬 사전 학습과 선택 프로젝트를 언급했습니다.',tags:['python','project']},
 'CDS 302|Mariia Belaia':{text:'2026년 온라인 수강 후기 한 건에서 기말 프로젝트와 과제 채점 소요 시간을 언급했습니다. 현재 대면 분반은 운영 방식이 달라질 수 있습니다.',tags:['project']}
};
function campusOK(row,campus){return row.campus===campus||row.campus==='Online'}
function available(r){return r.open&&r.seats>0&&(r.cross===null||r.cross>0)}
function hasTime(r){
 return r.meetings.length>0&&r.meetings.every(m=>m.days.length&&m.start&&m.end||(!m.start&&!m.end&&!m.days.length&&/async/i.test(r.method)));
}
function collides(a,b){
 return a.meetings.some(x=>b.meetings.some(y=>x.start&&y.start&&x.start<y.end&&y.start<x.end&&(!x.first||!y.last||x.first<=y.last)&&(!y.first||!x.last||y.first<=x.last)&&x.days.some(d=>y.days.includes(d))));
}
let aiEvidence=new Map();
function facultyScore(row,pref,rank){
 const profile=profileFor(row),note=notes[row.code+'|'+row.instructor];
 const raw=profile?(rank==='difficulty'?6-profile[2]:rank==='balanced'?(profile[1]+6-profile[2])/2:profile[1]):3;
 const count=profile?.[3]??0;
 return (raw*count+3*4)/(count+4)+(note?.tags.includes(pref)?1:0)+(aiEvidence.get(row.crn)?.adjustment??0)*0.25;
}
function forecast(now,remaining,other,cap,count,campus){
 const selected=new Set(now.map(r=>r.code));
 const later=remaining.filter(c=>!selected.has(c[0]));
 const terms=[];
 let flexible=other??0;
 for(let t=0;t<24&&(later.length||flexible||(!t&&now.length));t++){
  const codes=t===0?now.map(r=>core.find(c=>c[0]===r.code)):[];
  let load=codes.reduce((n,c)=>n+c[2],0);
  if(t){
   const prior=t%2?catalogSnapshot.fallHistory:catalogSnapshot.sections;
   for(const c of [...later]){
    if(codes.length>=count||load+c[2]>cap||!prior.some(r=>r.code===c[0]&&campusOK(r,campus)))continue;
    codes.push(c);load+=c[2];later.splice(later.indexOf(c),1);
   }
  }
  const fill=Math.min(cap-load,flexible);flexible-=fill;
  terms.push({codes:codes.map(c=>c[0]),fill});
 }
 return {terms,end:later.length||flexible?Infinity:terms.length};
}
function recommend(settings,blocked,base=[]){
 const {remaining,other,cap,count,campus,mode,pref,rank,late}=settings;
 const groups=remaining.map(c=>catalogSnapshot.sections.filter(r=>r.code===c[0]&&campusOK(r,campus)&&(!mode||(mode==='Online')===(r.campus==='Online'))&&available(r)&&hasTime(r)&&!blocked.has(r.crn)));
 const original=new Set(base.map(r=>r.crn)), cache=new Map();let best=null;
 function visit(i,picks,load){
  if(i===groups.length||picks.length===count){
   const key=picks.map(r=>r.code).join(',');
   if(!cache.has(key))cache.set(key,forecast(picks,remaining,other,cap,count,campus));
   const future=cache.get(key);
   // Compare lexicographically: completion, core credits, unchanged CRNs, reviews, start time.
   const criteria=[-future.end,load,picks.filter(r=>original.has(r.crn)).length,picks.reduce((s,r)=>s+facultyScore(r,pref,rank),0),picks.reduce((s,r)=>s+(late?1:-1)*Number(r.meetings[0]?.start||1200),0)];
   const diff=best?criteria.findIndex((v,k)=>v!==best.criteria[k]):-1;
   if(!best||(diff>=0&&criteria[diff]>best.criteria[diff]))best={picks:[...picks],criteria,future};
   return;
  }
  visit(i+1,picks,load);
  if(load+remaining[i][2]>cap)return;
  for(const r of groups[i])if(!picks.some(q=>collides(q,r)))visit(i+1,[...picks,r],load+remaining[i][2]);
 }
 visit(0,[],0);return best;
}

function supplemental(history,settings,blocked,chosen,prior){
 const need=Math.max(0,18-audit(history)[0].earned);
 const room=settings.cap-chosen.reduce((n,r)=>n+credits[r.code],0);
 const slots=Math.min(Math.ceil(need/3),Math.floor(room/3));
 if(!slots)return [];
 const rows=(catalogSnapshot.extended??[]).filter(r=>!history.has(r.code)&&!blocked.has(r.crn)&&campusOK(r,settings.campus)&&available(r)&&hasTime(r)&&!chosen.some(s=>collides(s,r))&&(!settings.mode||(settings.mode==='Online')===(r.campus==='Online')));
 const codes=[...new Set(rows.map(r=>r.code))];let best=[],bestScore=-Infinity;
 function visit(i,picks,score){
  if(picks.length>best.length||picks.length===best.length&&score>bestScore){best=picks;bestScore=score}
  if(i===codes.length||picks.length===slots)return;
  visit(i+1,picks,score);
  for(const r of rows.filter(x=>x.code===codes[i]))if(!picks.some(x=>collides(r,x)))visit(i+1,[...picks,r],score+facultyScore(r,settings.pref,settings.rank)+(prior.some(x=>x.crn===r.crn)?100:0));
 }
 visit(0,[],0);return best;
}
