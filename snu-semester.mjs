// Work with each section's complete set of meetings. Never mix seats from two terms.
const norm=s=>String(s??'').replace(/\s/g,'');
const id=r=>r.code+'-'+r.section;
const overlap=(a,b)=>a.slots.some(([day,kind,start,end])=>b.slots.some(([d,k,s,e])=>day===d&&(kind!==k||start<e&&s<end)));
const remaining=(rule,items)=>{const n=rule.count(items,1);return n===null?null:Math.max(0,rule.goal-n)};
function prepare(raw,cohort,areas,year,season,times){
 const clock=times(raw.when||'');
 const ge=areas[raw.code],area=cohort>=2026?ge?.new:cohort===2025?ge?.mid:ge?.old;
 const tags=[area].filter(Boolean);
 if(raw.language==='영어')tags.push('영어강의');
 if(area==='외국어'&&!raw.code.startsWith('F21.')&&!raw.code.startsWith('F27.'))tags.push('제2외국어');
 if(raw.code.startsWith('E43.')&&area&&raw.title!=='건강과 삶'&&Number(raw.hours)===1)tags.push('체육실기');
 const category=raw.kind==='교양'?'교양':raw.department==='경영학과'?({'전필':'전공필수','전선':'전공선택'}[raw.kind]||'일반선택'):'일반선택';
 return {...raw,...clock,year,season,areas:tags,category,previousCode:ge?.oldCode,key:id(raw),
  seats:Number.isInteger(raw.capacity)&&Number.isInteger(raw.enrolled)?Math.max(0,raw.capacity-raw.enrolled):null};
}
export function planSnuSemester({catalog,areas,cohort,history,rules,flags,blocked=[],times,allowClosed=false,preferred=[]}){
 const permitted=r=>{
  // Explicit prohibitions remain visible in the section list.
  if(/경영학과.{0,5}(수강불가|수강금지)/.test(r.note)||/신입생만|신입생 전용/.test(r.note))return false;
  if(r.department!=='경영학과'&&/전용|전공자만|소속.{0,8}만|학생만|학과만|수강불가|수강 불가/.test(r.note))return false;
  return true;
 };
 const rows=catalog.rows.map(raw=>{const row=prepare(raw,cohort,areas,catalog.year,catalog.season,times);return {...row,permitted:permitted(row)}});
 return planSemester({catalog,rows,history,rules,flags,blocked,allowClosed,preferred});
}
export function planSemester({catalog,rows,history,rules,flags=[],blocked=[],allowClosed=false,preferred=[],creditLimit=18}){
 const doneCodes=new Set(history.map(r=>r.code).filter(Boolean)),doneTitles=new Set(history.map(r=>norm(r.title)));
 const blockedIds=new Set(blocked),baseline=rules.map(r=>remaining(r,history));
 const cache=new Map(),offerings=[],pool=[];
 for(const r of rows){
  if(doneCodes.has(r.code)||doneCodes.has(r.previousCode)||doneTitles.has(norm(r.title)))continue;
  const signature=[r.code,r.title,r.category,r.hours,r.area,...(r.areas||[])].join('|');
  let helps=cache.get(signature);
  if(!helps){
   const items=[...history,r];helps=[];
   for(let i=0;i<rules.length;i++){
    if(baseline[i]===0)continue;
    const after=remaining(rules[i],items);
    if(after!==null&&(baseline[i]===null?after===0:after<baseline[i]))helps.push(i);
   }
   cache.set(signature,helps);
  }
  if(!helps.length)continue;
  r.helps=helps;
  offerings.push(r);
  if(!r.slots?.length||r.hours<0||r.hours===0&&!helps.some(i=>rules[i].unit==='과목')||blockedIds.has(r.key)||!allowClosed&&!(r.seats>0))continue;
  if(r.permitted===false)continue;
  pool.push(r);
 }
 const replaceCodes=new Set(rows.filter(r=>blockedIds.has(r.key)&&preferred.includes(r.key)).map(r=>r.code));
 const byRule=rules.map((_,i)=>pool.filter(r=>r.helps.includes(i)));
 const weight=(i)=>rules[i].unit==='과목'?6:rules[i].unit==='조건'?3:1;
 const score=v=>v.reduce((sum,n,i)=>sum+(n??1)*weight(i),0);
 let best=[],bestVector=baseline,bestScore=score(baseline),nodes=0,limited=false;
 const impossibleByCredits=rules.some((r,i)=>r.unit==='학점'&&baseline[i]>creditLimit);
 const budget=impossibleByCredits?35:500;
 let trials=0;
 const visited=new Set();
 function search(selected,credits,vector){
  if(nodes>=budget||trials>=4000){limited=true;return false}
  nodes++;
  const order=rules.map((_,i)=>i).filter(i=>vector[i]!==0&&byRule[i].length)
   .sort((a,b)=>byRule[a].length-byRule[b].length);
  const used=new Set(selected.map(r=>r.code)),names=new Set(selected.map(r=>norm(r.title)));
  const attempts=new Set();
  for(const i of order){
   const choices=byRule[i].filter(r=>!attempts.has(r.key)&&!used.has(r.code)&&!names.has(norm(r.title))&&credits+r.hours<=creditLimit&&!selected.some(s=>overlap(s,r)));
   const gain=r=>r.helps.reduce((n,k)=>n+(vector[k]===0?0:weight(k)*Math.min(vector[k]??1,r.hours)),0);
   choices.sort((a,b)=>gain(b)-gain(a)||Number(replaceCodes.has(b.code))-Number(replaceCodes.has(a.code))||Number(Boolean(a.note))-Number(Boolean(b.note))||(b.seats??0)-(a.seats??0)||a.key.localeCompare(b.key));
   for(const r of choices){
    if(nodes>=budget||trials>=4000){limited=true;return false}
    attempts.add(r.key);trials++;
    const picked=[...selected,r],key=picked.map(s=>s.key).sort().join('|');
    if(visited.has(key))continue;visited.add(key);
    const items=[...history,...picked],next=rules.map(rule=>remaining(rule,items)),value=score(next);
    if(value>=score(vector))continue;
    if(value<bestScore||value===bestScore&&picked.length<best.length){best=picked;bestVector=next;bestScore=value}
    if(value===0||search(picked,credits+r.hours,next))return true;
   }
  }
  return false;
 }
 if(bestScore&&preferred.length){
  const held=pool.filter(r=>preferred.includes(r.key));
  if(held.length){
   const vector=rules.map(rule=>remaining(rule,[...history,...held]));
   best=held;bestVector=vector;bestScore=score(vector);
   if(bestScore)search(held,held.reduce((n,r)=>n+r.hours,0),vector);
   nodes=0;trials=0;visited.clear();
  }
 }
 if(bestScore)search([],0,baseline);
 const unmet=rules.flatMap((r,i)=>bestVector[i]===0?[]:[{name:r.name,missing:bestVector[i],unit:r.unit}]);
 const brief=r=>({key:r.key,code:r.code,section:r.section,title:r.title,instructor:r.instructor,campus:r.campus||r.department,displayTitle:r.title,when:r.when,slots:r.slots,meetings:r.meetings||[],hours:r.hours,seats:r.seats,seatNote:r.seatNote,capacity:r.capacity,enrolled:r.enrolled,note:r.note});
 return {year:catalog.year,season:catalog.season,at:catalog.at,source:catalog.source,total:catalog.rows.length,
  selected:best.map(brief),eligible:!unmet.length&&!flags.length,unmet,limited,allowClosed,
  groups:rules.flatMap((rule,i)=>baseline[i]===0?[]:[{name:rule.name,keys:offerings.filter(r=>r.helps.includes(i)).map(r=>r.key)}]),
  offerings:offerings.map(brief)};
}
