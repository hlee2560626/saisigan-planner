import {audit,buildPath,catalog,clash,prereqs} from './kaist-path.mjs';

export function demo(snapshot){
 const codes='BIS.20000 BIS.22002 BIS.30001 BIS.35000 MAS.10009 MAS.20001 MAS.20050 HSS.10022 HSS.10023 HSS.10024 HSS.10025 PH.10041 PH.10042 PH.10051 BS.10020 MAS.10001 MAS.10002 CH.10001 CH.10002 CS.10001 HSS.32201 HSS.34200 HSS.35300 HSS.40045 HSS.33801 HSS.33800 HSS.20000 HSS.10072 HSS.10073 HSS.10195 HSS.10099 BIS.91000'.split(' ');
 const electives=Object.keys(catalog).filter(c=>/^BIS\.[34]/.test(c)&&c!=='BIS.42007'&&catalog[c].type==='전공선택'&&catalog[c].credit===3).slice(0,13);
 return {...snapshot,passed:[...codes,...electives].map(c=>[c,catalog[c]?.credit??0]).concat([['BIS.93000',2]]),pending:[],unclear:[],total:132,track:{route:'advanced'},initial:[1934502,1934424],checks:['현재 등록한 과목 통과와 GPA·영어 인증·윤리 및 안전 요건 충족을 가정한 예시입니다.']};
}

const intervals=rows=>(rows??[]).map(r=>[r.day,r.begin,r.end]);
export const code=r=>r.code.toUpperCase();
export const section=r=>r.class_no||r.class_title||'단일';
export const seats=r=>r.limit>0?Math.max(0,r.limit-r.num_people):null;
export function planner(data){
 const prior=new Map(data.passed), unclear=new Set(data.unclear);
 let total=data.total??[...prior.values()].reduce((a,b)=>a+b,0);
 for(const c of data.pending)if(!prior.has(c)&&catalog[c]){prior.set(c,catalog[c].credit);total+=catalog[c].credit}
 const baseline=audit(prior,total,data.track.route);
 function reason(row,selected){
  const c=code(row);
  if(!catalog[c])return '학점 정보 없음';
  if(unclear.has(c))return '성적 판독 필요';
  if(prior.has(c)&&!(c==='BIS.93000'&&prior.get(c)<2))return '이수 또는 수강 중';
  if(selected.some(r=>code(r)===c))return '동일 과목';
  if((prereqs[c]??[]).some(p=>!prior.has(p)))return '선수과목 필요';
  if(selected.reduce((s,r)=>s+catalog[code(r)].credit,0)+catalog[c].credit>18)return '학기 18학점 초과';
  if(selected.some(r=>clash(intervals(row.classtimes),intervals(r.classtimes))||clash(intervals(row.examtimes),intervals(r.examtimes))))return '시간 충돌';
  return '';
 }
 function assess(rows,forecast=true){
  const credits=new Map(prior);let sum=total;
  for(const r of rows){const c=code(r),h=catalog[c].credit;credits.set(c,(credits.get(c)??0)+h);sum+=h}
  const rules=audit(credits,sum,data.track.route), missing=rules.filter(r=>r.missing);
  let eta='2027년 봄',terms=[];
  if(missing.length&&forecast){const path=buildPath({passed:credits,total:sum,pending:new Set(),unclear},{rows:[]},true,data.track,1);eta=path.graduation;terms=path.terms}
  if(data.track.route==='unsupported')eta='산정 보류';
  return {rules,missing,eta,terms};
 }
 function alternatives(lost,rest,openOnly){
  const target=assess(rest,false).rules;
  return data.rows.filter(r=>r.id!==lost.id&&!reason(r,rest)&&(!openOnly||seats(r)>0)).map(row=>{
   const after=assess([...rest,row],false).rules;
   const gain=after.reduce((s,r,i)=>s+(target[i].missing-r.missing)*(r.name==='총 취득학점'?1:10),0);
   return {row,gain};
  }).filter(x=>code(x.row)===code(lost)||x.gain>0).sort((a,b)=>b.gain-a.gain||Number(code(b.row)===code(lost))-Number(code(a.row)===code(lost))||Number(!!b.row.classtimes.length)-Number(!!a.row.classtimes.length)).map(x=>x.row);
 }
 return {assess,reason,alternatives,baseline};
}
