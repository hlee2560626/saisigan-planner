import {careerMatch,earlierPlan} from './career-preference.mjs';
async function read(name){
 const url=new URL(name,import.meta.url);
 if(url.protocol==='file:')return JSON.parse(await (await import('node:fs/promises')).readFile(url,'utf8'));
 const response=await fetch(url);
 if(!response.ok)throw Error('과목 자료를 불러오지 못했습니다.');
 return response.json();
}
const catalog=await read('kaist-courses.json'),seasons=await read('kaist-seasons.json');
const subject=(prefix,nums)=>nums.split(' ').map(n=>prefix+'.'+n);
const compulsory=subject('BIS','20000 22002 30001 35000');
const math=subject('MAS','10009 20001 20050');
const breadth=subject('HSS','10001 10022 10023 10024 10025');
const fundamental=[subject('PH','10041 10061'),subject('PH','10042 10062'),subject('PH','10051 10052'),['BS.10020'],['MAS.10001'],['MAS.10002'],['CH.10001'],['CH.10002'],['CS.10001']];
const csCore=subject('CS','20004 20006 30000 30101 30200 30300');
const capstones=subject('CS','30500 30600 30704 40008 40009 40203 40402 40503 40504 40507 40509 40703 40704 40802');
const csAlternatives={'CS.20004':['MAS.20075','MA.20060'],'CS.30101':['EE.30012']};
const lead=subject('HSS','10072 10073 10074 10175');
const aliases=new Map(Object.entries(catalog).map(([code,r])=>[r.old_old_code?.toUpperCase(),code]));
// Explicit prerequisites from the School of Computing undergraduate course table.
export const prereqs=Object.fromEntries(Object.entries({'CS.30408':['CS220','CS230'],'CS.40101':['CS230','CS311'],'CS.40203':['CS376','CS320']}).map(([c,list])=>[c,list.map(x=>aliases.get(x)??x)]));
const annual=new Map(Object.entries(catalog));
function classification(c){return catalog[c]?.type??''}
const advancedCode=c=>/^BIS\.[34]\d{4}$/.test(c);
export function routeFrom(text,override){
 if(['advanced','csMinor'].includes(override))return {route:override,assumption:false};
 const m=text.match(/(?:부전공|Minor)\s*[:：]\s*([^\n]+)/i);
 if(m&&!/없음|미선택|none|^[-–]/i.test(m[1]))return {route:/전산|컴퓨터|comput/i.test(m[1])?'csMinor':'unsupported',assumption:false};
 if(/복수전공\s*[:：]\s*(?!없음|미선택|[-–])[^\s]/.test(text))return {route:'unsupported',assumption:false};
 return {route:'advanced',assumption:!/(심화전공|Advanced Major)/i.test(text)};
}
export function audit(credits,total,route){
 const rows=[];
 const row=(name,goal,amount,unit='학점')=>rows.push({name,goal,amount,unit,missing:Math.max(0,goal-amount)});
 const sum=(test)=>[...credits].reduce((n,[c,h])=>n+(test(c)?h:0),0);
 const segment=(name,list)=>row(name,list.length,list.filter(c=>credits.has(c)).length,'과목');
 const cs=route==='csAdvanced';
 if(cs){
  row('전산 전공필수',6,csCore.filter(c=>[c,...csAlternatives[c]??[]].some(k=>credits.has(k))).length,'과목');
  segment('선형대수학개론',['MAS.10009']);
  row('기초선택',9,sum(c=>classification(c)==='기초선택'));
 }else{segment('전공필수',compulsory);segment('지정 수학',math)}
 segment('글쓰기·영어',breadth);
 row('기초필수 과목군',9,fundamental.filter(g=>g.some(c=>credits.has(c))).length,'개');
 const humanities=c=>classification(c).startsWith('인문사회선택');
 row('인문사회선택',21,sum(humanities));
 row('인문사회 핵심',3,sum(c=>humanities(c)&&classification(c).includes('핵심')));
 const areas=new Set([...credits.keys()].filter(humanities).map(c=>classification(c).match(/\(([^-()]+)-/)?.[1]).filter(Boolean));
 row('인문사회 계열',2,areas.size,'계열');
 const projectResearch=cs&&credits.has('CS.40008')&&!credits.has('CS.91000');
 const elective=c=>!(projectResearch&&c==='CS.40008')&&c.startsWith(cs?'CS.':'BIS.')&&classification(c)==='전공선택';
 const base=sum(elective)+Math.min(6,sum(c=>c.startsWith('COE.')&&classification(c)==='전공선택'));
 row('전공선택',30,base);
 if(cs){
  row('전산 캡스톤 팀 프로젝트',1,Number(capstones.some(c=>credits.has(c)&&elective(c))),'과목');
  row('전산 심화전공 추가분',12,Math.min(sum(c=>elective(c)&&/^CS\.[34]/.test(c)),Math.max(0,base-30)));
 }
 if(route==='advanced')row('심화전공 추가분',12,Math.min(sum(c=>elective(c)&&advancedCode(c)),Math.max(0,base-30)));
 if(route==='csMinor'){
  row('전산 부전공 필수',15,sum(c=>csCore.includes(c)));
  row('전산 부전공 전체',21,sum(c=>c.startsWith('CS.')&&['전공선택','전공필수'].includes(classification(c))));
 }
 row('졸업연구',3,cs?(credits.get('CS.91000')??credits.get('CS.40008')??0):(credits.get('BIS.91000')??0));if(!cs)row('학부 세미나',2,credits.get('BIS.93000')??0);
 row('인성·리더십',2,lead.filter(c=>credits.has(c)).reduce((n,c)=>n+(catalog[c]?.au||1),0),'AU');
 for(const c of ['HSS.10195','HSS.10099'])row(catalog[c]?.title??c,1,Number(credits.has(c)),'AU');
 row('총 취득학점',138,total);return rows;
}
export const clash=(x,y)=>x.some(([d,a,b])=>y.some(([e,c,f])=>d===e&&a<f&&c<b));
const format=n=>String(Math.floor(n/60)).padStart(2,'0')+String(n%60).padStart(2,'0');
function reviewScore(row){
 if(!(row.review_total_weight>0.01)||!Number.isFinite(row.speech)||!Number.isFinite(row.load))return 0;
 return ((row.speech+row.load)/2-8)*row.review_total_weight/(row.review_total_weight+4);
}
export function buildPath(history,snapshot,ignore,track,start=0,preference=null){
 const baseline=calculatePath(history,snapshot,ignore,track,start,null);
 return preference?earlierPlan(calculatePath(history,snapshot,ignore,track,start,preference),baseline):baseline;
}
function calculatePath(history,snapshot,ignore,track,start,preference){
 const {route}=track,credits=new Map(history.passed),pending=[];
 let total=history.total??[...credits.values()].reduce((a,b)=>a+b,0);
 for(const c of history.pending)if(!credits.has(c)&&catalog[c]){const h=catalog[c].credit;credits.set(c,h);total+=h;pending.push(c)}
 const starting=audit(credits,total,route);
 let state=starting;const terms=[];
 const label=i=>(2027+Math.floor(i/2))+'년 '+(i%2?'가을':'봄');
 for(let i=start;i<16&&state.some(r=>r.missing);i++){
  const earlier=new Set(credits.keys()),used=new Set(),items=[];
  let load=0;
  const future=i>0;
  const offerings=future?[...seasons[i%2?'3':'1']]:snapshot.rows.filter(r=>ignore||r.limit>0&&r.num_people<r.limit).map(r=>({code:r.code.toUpperCase(),section:r.class_no||r.class_title||'-',times:r.classtimes.map(m=>[m.day,m.begin,m.end]),exams:(r.examtimes??[]).map(m=>[m.day,m.begin,m.end]),instructor:r.professors.map(p=>p.name).join(', '),crn:String(r.id),rating:reviewScore(r),seats:r.limit>0?Math.max(0,r.limit-r.num_people):null}));
  if(route!=='csAdvanced'&&future&&total>=96&&!credits.has('BIS.91000'))offerings.push({code:'BIS.91000',section:'지도교수 승인 가정',times:[],exams:[]});
  const byCode=new Map();
  for(const r of offerings){
   if(!annual.has(r.code)||history.unclear.has(r.code)||!future&&!r.times.length)continue;
   if(!byCode.has(r.code))byCode.set(r.code,[]);byCode.get(r.code).push(r);
  }
  // Compare marginal progress for each distinct subject. Use prior-term credits for prerequisites.
  while(items.length<12){
   let best=null;
   for(const [c,sections] of byCode){
    const meta=catalog[c],h=meta.credit;
    if(used.has(c)||credits.has(c)&&!(c==='BIS.93000'&&credits.get(c)<2)||load+h>18||h>6||!h&&!meta.au)continue;
    if((prereqs[c]??[]).some(p=>!earlier.has(p)))continue;
    // Study sequence used where the department does not publish a mandatory prerequisite.
    if([['BIS.35000','BIS.30001'],['MAS.10002','MAS.10001']].some(([later,first])=>c===later&&!earlier.has(first)))continue;
    const relevant=compulsory.includes(c)||math.includes(c)||breadth.includes(c)||fundamental.some(g=>g.includes(c))||meta.au||c==='BIS.91000'||c==='BIS.93000'||/^BIS\.[234]/.test(c)&&meta.type==='전공선택'||meta.type.startsWith('인문사회선택')||route==='csMinor'&&/^CS\.[234]/.test(c)&&['전공선택','전공필수'].includes(meta.type);
    const csRelevant=csCore.includes(c)||Object.values(csAlternatives).flat().includes(c)||classification(c)==='기초선택'||c==='CS.91000'||/^CS\.[234]/.test(c)&&meta.type==='전공선택';
    if(route==='csAdvanced'&&c.startsWith('BIS.')||!(relevant||route==='csAdvanced'&&csRelevant)||/외국인|특별반/.test(meta.title))continue;
    const next=new Map(credits);next.set(c,(credits.get(c)??0)+h);
    const after=audit(next,total+h,route);
    const score=after.reduce((v,r,k)=>v+(state[k].missing-r.missing)*(r.name==='총 취득학점'?1:r.unit==='과목'||r.unit==='개'?30:r.unit==='AU'?15:8),0);
    if(score<=0||best&&score<best.score)continue;
    const eligible=sections.filter(r=>items.every(o=>!clash(r.times,o.times)&&!clash(r.exams,o.exams)));
    if(preference?.priority==='reviews')eligible.sort((a,b)=>(b.rating??0)-(a.rating??0));
    const row=eligible[0];
    const tie=preference?.priority==='reviews'?(row?.rating??0):Number(careerMatch(meta.title+' '+meta.title_en,preference));
    if(row&&(!best||score>best.score||score===best.score&&(tie>best.tie||tie===best.tie&&row.times.length&&!best.row.times.length)))best={row,score,after,h,tie};
   }
   if(!best)break;
   const {row,h,after}=best,c=row.code;
   items.push(row);credits.set(c,(credits.get(c)??0)+h);used.add(c);total+=h;load+=h;state=after;
  }
  terms.push({label:label(i),future,load,rows:items.map(r=>({code:r.code,title:catalog[r.code].title,section:r.section,hours:catalog[r.code].credit,au:catalog[r.code].au??0,instructor:r.instructor??'',campus:'KAIST',crn:r.crn??'',method:'',seats:r.seats,meetings:r.times.map(([d,a,b])=>({days:[d],start:format(a),end:format(b)})),prereqs:prereqs[r.code]??[]}))});
  if(i>=2&&!load&&!items.length&&terms.length>=2&&!terms.at(-2).rows.length)break;
 }
 const missing=state.filter(r=>r.missing);
 const end=missing.length||route==='unsupported'?null:start+terms.length;
 return {terms,end,graduation:end===null?'산정 보류':end===0?'추가 학기 없음':label(end-1),missing,starting,pending,track,estimatedTotal:history.total===null};
}

export {catalog};
