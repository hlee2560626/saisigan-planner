// All requirements use the same 2023–24 curriculum. A plan is conditional on passing its courses.
let degreeData=null, personal=null;
const latestReviews=new Map();
const dsCode=c=>Number(c.split(' ')[1]);
const upper=c=>dsCode(c)>=300&&dsCode(c)<1000;
const stem=new Set('CDS CSI MATH STAT ASTR BIOL CHEM GEOL EVPP CLIM PHYS EOS GGS NEUR BENG CEIE CS CYSE ECE ME OR SYST IT SWE'.split(' '));
const labels={'written':'작문 기초','oral':'말하기','quantitative':'수리 추론','information-technology':'정보기술','arts':'예술','global-history':'세계사','global':'세계 이해','literature':'문학','natural-science':'자연과학·실험','social-behavioral-science':'사회·행동과학','writtenUpper':'상위 작문','wi':'전공 글쓰기','synthesis-capstone':'종합·캡스톤'};
function courseUnits(code){return (personal?.details?.[code]?.hours||undefined)??(personal?.passed?.includes(code)?degreeData.units[code]:degreeData.records[code]?.currentHours)??degreeData.units[code]??credits[code]??0}
function satisfactory(code){
 const grade=personal?.details?.[code]?.grade;
 return grade? /^(?:A[+-]?|B[+-]?|C\+?|S|XS)$/.test(grade):!personal?.passed?.includes(code);
}
function sourceOf(c){return personal?.details?.[c]?.origin??'unknown'}
const transitionCourses=[['MATH 113'],['MATH 114'],['STAT 250'],['CDS 230'],['ENGH 100','ENGH 101'],['ENGH 302']];
function koreaMilestones(rows,has,projected,completedFairfax){
 const put=(id,label,ok)=>rows.push({id,label,goal:1,amount:Number(ok),missing:Number(!ok),codes:[]});
 for(const group of transitionCourses){
  put('grade '+group[0],group.join(' 또는 ')+' · C 이상',group.some(c=>has.has(c)&&(projected.has(c)||satisfactory(c))));
 }
 if(completedFairfax)return;
 for(const group of [['CDS 101'],['CDS 102'],['CDS 130'],['CDS 205'],['HIST 125'],['MATH 125','MATH 203'],['STAT 350'],['CDS 303'],['CDS 151'],['CDS 301'],['CDS 302']]){
  put('prep '+group[0],'전환 전 '+group.join(' 또는 '),group.some(c=>has.has(c)));
 }
}
function beforeTransition(row){
 return row.id.startsWith('prep ')||row.id.startsWith('grade ')||['arts','literature','oral','social-behavioral-science'].includes(row.id);
}

function degreeAudit(done,planned,total,progress=new Set(),korea=false,previous=0){
 const has=new Set([...done,...planned]),plannedSet=new Set(planned), rows=[];
 const hours=c=>courseUnits(c);
 const sum=xs=>xs.reduce((n,c)=>n+hours(c),0);
 function row(id,label,goal,amount,codes=[]){rows.push({id,label,goal,amount,codes,missing:Math.max(0,goal-amount)})}
 const usedMajor=new Set();
 for(const [c,,n] of core){row(c,c+' 전공필수',n,has.has(c)?n:0,has.has(c)?[c]:[]);usedMajor.add(c)}
 for(const [label,[target,options]] of Object.entries(buckets)){
  const matched=options.split(',').filter(c=>has.has(c)&&(!['CDS 101','CDS 102'].includes(c)||has.has('CDS 101')&&has.has('CDS 102')));
  row(label,label,target,sum(matched),matched);
  let assigned=0;
  for(const c of matched){if(assigned>=target)break;usedMajor.add(c);assigned+=hours(c)}
 }
 const cat=degreeData.categories;
 const passedGroups=id=>(cat[id]||[]).filter(group=>group.every(c=>has.has(c)));
 const chosen=new Set(), explore=['arts','global-history','global','literature','social-behavioral-science'];
 // Match distinct courses first; then use at most two approved overlaps (six credits).
 const assigned=new Map(),owner=new Map();
 const choices=Object.fromEntries(explore.map(id=>[id,passedGroups(id).filter(g=>g.length===1).map(g=>g[0])]));
 function match(id,seen){
  for(const c of choices[id]){if(seen.has(c))continue;seen.add(c);
   if(!owner.has(c)||match(owner.get(c),seen)){owner.set(c,id);assigned.set(id,c);return true}
  }return false;
 }
 for(const id of explore)match(id,new Set());
 let doubleHours=0,doubleCount=0;const doubled=new Set();
 for(const id of explore)if(!assigned.has(id)){
  const c=choices[id].find(c=>owner.has(c)&&!doubled.has(c)&&doubleCount<2&&doubleHours+hours(c)<=6);
  if(c){assigned.set(id,c);doubled.add(c);doubleCount++;doubleHours+=hours(c)}
 }
 for(const id of Object.keys(labels)){
  if(id==='natural-science')continue;
  let group=explore.includes(id)?(assigned.has(id)?[assigned.get(id)]:[]):passedGroups(id)[0]||[];
  if(id==='wi')group=has.has('CDS 302')?['CDS 302']:[];
  if(id==='written'||id==='writtenUpper')group=passedGroups(id).find(g=>g.every(c=>plannedSet.has(c)||satisfactory(c)))||[];
  group.forEach(c=>chosen.add(c));
  row(id,'Mason Core · '+labels[id],3,group.length?3:0,group);
 }
 const labOptions=[...degreeData.labs,...degreeData.standalone.filter(c=>hours(c)>=4).map(c=>[c]),...degreeData.standalone.filter(c=>hours(c)<4&&degreeData.records[c]?.concurrent).map(c=>[c,degreeData.records[c].concurrent])].filter(g=>g.every(c=>has.has(c)));
 const sciences=new Set([...cat['natural-science'].filter(g=>g.length===1).flat(),...degreeData.labs.map(g=>g[0])]);
 const lecture=[...sciences].filter(c=>has.has(c));
 let natural=lecture.slice(0,2),natCredit=Math.min(6,sum(natural));
 for(const lab of labOptions){
  const extra=lecture.find(c=>!lab.includes(c));
  const units=extra?7:4;
  if(units>=natCredit||!extra&&natCredit<7){natural=extra?[...lab,extra]:lab;natCredit=units}
 }
 row('natural-science','Mason Core · 자연과학 2과목, 실험 포함',7,natCredit,natural);
 const coreUse=new Map();let overlaps=0,overlapHours=0;
 for(const r of rows.filter(r=>r.label.startsWith('Mason Core')&&r.codes.length)){
  const options=r.id==='natural-science'?[r.codes]:r.id==='wi'?[r.codes]:[r.codes,...passedGroups(r.id).filter(g=>!['written','writtenUpper'].includes(r.id)||g.every(c=>plannedSet.has(c)||satisfactory(c)))];
  const usable=options.map(g=>({g,again:g.filter(c=>coreUse.has(c))})).sort((a,b)=>a.again.length-b.again.length).find(({again})=>again.every(c=>coreUse.get(c)===1)&&overlaps+again.length<=2&&overlapHours+sum(again)<=6);
  if(!usable){r.amount=0;r.missing=r.goal;r.codes=[];continue}
  r.codes=usable.g;overlaps+=usable.again.length;overlapHours+=sum(usable.again);
  for(const c of r.codes)coreUse.set(c,(coreUse.get(c)||0)+1);
 }
 chosen.clear();for(const c of coreUse.keys())chosen.add(c);

 if(personal?.lowerCoreWaiver){
  for(const r of rows.filter(r=>r.label.startsWith('Mason Core')&&!['writtenUpper','wi','synthesis-capstone'].includes(r.id))){r.amount=r.goal;r.missing=0;r.codes=['성적표에 명시된 하위 Mason Core 면제']}
  chosen.clear();
  for(const r of rows.filter(r=>['writtenUpper','wi','synthesis-capstone'].includes(r.id)))r.codes.forEach(c=>chosen.add(c));
 }

 const science=[...has].filter(c=>!usedMajor.has(c)&&!chosen.has(c)&&(stem.has(c.split(' ')[0])||sciences.has(c)||cat['information-technology'].some(g=>g.includes(c))));
 row('science','추가 과학·공학',6,sum(science),science);
 const newCredits=sum([...plannedSet].filter(c=>!done.has(c)));
 const lowerBound=sum([...done]);
 const excludedMilitary=[...done].filter(c=>c.startsWith('MLSC ')&&!['MLSC 400','MLSC 402'].includes(c));
 const earned=Math.max(0,(total??lowerBound)-sum(excludedMilitary));
 row('total','총 이수학점 (선택과목 포함)',120,earned+newCredits);
 const advanced=[...has].filter(c=>upper(c)&&!excludedMilitary.includes(c));row('upper','상위과목',45,sum(advanced),advanced);
 const resident=[...has].filter(c=>!excludedMilitary.includes(c)&&(plannedSet.has(c)||progress.has(c)||sourceOf(c)==='mason'));
 row('residence','GMU 이수',30,sum(resident),resident);
 const localMajor=resident.filter(c=>upper(c)&&(c.startsWith('CDS ')||usedMajor.has(c)));
 row('localMajor','GMU 상위 전공',12,sum(localMajor),localMajor);
 if(korea)koreaMilestones(rows,has,plannedSet,previous);
 return rows;
}
function canTake(code,prior,earned,forecast,withCourses=[],projected=new Set()){
 const meetsC=c=>projected.has(c)||satisfactory(c);
 const record=degreeData.records[code];
 if(['CHEM 211','CHEM 213'].includes(code)&&['CHEM 103','CHEM 104'].some(c=>prior.has(c)))return false;
 if(record?.requirements){
  const grades=['F','D-','D','D+','C-','C','C+','B-','B','B+','A-','A','A+'];
  const met=record.requirements.every(group=>group.some(([c,concurrent,min])=>{
   if(concurrent&&withCourses.includes(c))return true;
   if(!prior.has(c))return false;
   const grade=projected.has(c)?'C':personal?.details?.[c]?.grade;
   if(min==='XS')return grade==='XS';
   const actual=['S','XS'].includes(grade)?'C':grade==='XP'?'D':grade;
   return actual?grades.indexOf(actual)>=grades.indexOf(min):!personal?.passed?.includes(c);
  }));
  if(!met)return false;
  if(!['ENGH 302','MATH 108','MATH 113'].includes(code))return true;
 }
 if(forecast&&code==='MATH 113')return !prior.has('MATH 108');
 if(['MATH 113','MATH 108'].includes(code)&&prior.has(code==='MATH 113'?'MATH 108':'MATH 113'))return false;
 if(code==='ENGH 302')return earned>=45&&['ENGH 100','ENGH 101'].some(c=>prior.has(c)&&meetsC(c))&&degreeData.categories.literature.some(g=>g.every(c=>prior.has(c)));
 if(code==='CDS 492')return prior.has('CDS 230')&&(prior.has('CDS 301')||prior.has('CDS 302'));
 const req={'MATH 113':['MATH 104','MATH 105'],'MATH 114':['MATH 113','MATH 115'],'MATH 125':['MATH 105','MATH 108','MATH 113'],'MATH 203':['MATH 114','MATH 116'],'STAT 350':['STAT 250','STAT 260'],'CDS 411':['CDS 230']};
 if(req[code])return req[code].some(c=>prior.has(c)&&meetsC(c));
 if(code==='CDS 403')return ['CDS 230','MATH 203','CDS 303'].every(c=>prior.has(c)&&meetsC(c));
 if(code==='CDS 421'&&!prior.has('CDS 251'))return false;
 if(code==='CDS 230'&&!prior.has('CDS 130'))return false;
 if(['CDS 301','CDS 302','CDS 303','CDS 251'].includes(code)&&!prior.has('CDS 130')&&!prior.has('CDS 101'))return false;
 return degreeData.records[code]?.restricted===false;
}
function profileFor(r){
 const live=latestReviews.get(r.instructor);
 return live?.state==='found'?[live.id,live.score,live.difficulty,live.count]:facultyProfiles[r.instructor];
}
// Banner's linked-section options describe complete registration sets.
function registrationChoices(sections, links, settings, blocked, history=new Set()){
 const byCRN=new Map(sections.map(r=>[r.crn,r])),choices=new Map(),seen=new Set();
 const eligible=r=>r&&campusOK(r,settings.campus)&&(settings.ignoreSeats||available(r))&&hasTime(r)&&!blocked.has(r.crn)&&(!settings.mode||(settings.mode==='Online')===(r.campus==='Online'));
 const byCode=new Map();
 for(const r of sections){if(!byCode.has(r.code))byCode.set(r.code,[]);byCode.get(r.code).push(r)}
 for(const main of sections){
  if(!eligible(main))continue;
  const peer=degreeData.records[main.code]?.concurrent;
  let options=main.linked?(links?.[main.crn]??[]):[[]];
  if(!main.linked&&peer&&!history.has(peer)&&degreeData.records[peer]?.concurrent===main.code){
   options=(byCode.get(peer)??[]).filter(r=>!r.linked).map(r=>[r.crn]);
  }
  if(!main.linked&&main.kind==='Lecture'){
   const labCodes=new Set(degreeData.labs.filter(g=>g[0]===main.code).map(g=>g[1]));
   if(peer)labCodes.add(peer);
   for(const c of labCodes){
    if(c&&!history.has(c))options=options.concat((byCode.get(c)??[]).filter(r=>!r.linked&&r.kind==='Laboratory').map(r=>[r.crn]));
   }
  }
  for(const companions of options){
   const parts=[main,...companions.filter(n=>n!==main.crn).map(n=>byCRN.get(n))];
   if(!parts.every(eligible)||parts.some((r,i)=>parts.slice(i+1).some(q=>collides(r,q))))continue;
   const key=parts.map(r=>r.crn).sort().join('/');
   if(parts[0].kind==='Laboratory'&&parts.some(r=>r.kind==='Lecture'))continue;
   if(seen.has(key))continue;
   seen.add(key);
   const codes=[...new Set(parts.map(r=>r.code))];
   // CRNs with zero hours often carry the lab or recitation meetings for a lecture.
   if(codes.some(c=>!degreeData.records[c]||!parts.filter(r=>r.code===c).every(r=>Number.isFinite(r.hours))||Math.abs(parts.filter(r=>r.code===c).reduce((n,r)=>n+r.hours,0)-courseUnits(c))>0.01))continue;
   const signature=codes.join('|');
   if(!choices.has(signature))choices.set(signature,[]);
   choices.get(signature).push(parts);
  }
 }
 return choices;
}
const careerTracks={
 analyst:{label:'데이터 분석 · BI',topics:[['시각화',/visualization|visual analytics/i],['통계 분석',/statistical|statistics|regression|forecasting/i],['데이터 분석',/data analy|business analytics|data-driven/i]]},
 ml:{label:'머신러닝 · AI',topics:[['머신러닝',/machine learning|deep learning|neural network|data mining/i],['인공지능',/artificial intelligence|natural language processing|computer vision/i],['최적화',/optimization/i]]},
 engineer:{label:'데이터 엔지니어링',topics:[['데이터베이스',/database|data management|data warehouse/i],['분산 처리',/distributed|cloud computing|big data/i],['소프트웨어 개발',/software engineering|data structures|scientific programming/i]]},
 science:{label:'계산과학 · 연구',topics:[['모델링',/modeling|modelling|simulation/i],['수치 계산',/numerical|scientific computing|computational science/i],['연구 방법',/computational methods|scientific programming/i]]}
};
function careerTopics(codes,track){
 return (careerTracks[track]?.topics??[]).filter(([,pattern])=>codes.some(c=>pattern.test(degreeData.records[c]?.title??''))).map(([name])=>name);
}
function makeDegreePlan(history,settings,blocks,original=[]){
 const run=variant=>chooseCampusPlan(history,{...settings,variant},blocks,original);
 const standard=run('standard'),sequenced=run('sequence');
 const better=(a,b)=>a.end<b.end||a.end===b.end&&a.missing.length<b.missing.length;
 const fast=better(sequenced,standard)?sequenced:standard;
 if(settings.goal!=='career')return fast;
 const focused=run('career');
 const result=better(fast,focused)?fast:focused;
 return {...result,fastEnd:fast.end,careerFallback:result===fast};
}
function chooseCampusPlan(history,settings,blocks,original=[]){
 if(settings.korea&&settings.route==='auto'){
  const six=planCampusRoute(history,{...settings,route:'six'},blocks,original);
  const seven=planCampusRoute(history,{...settings,route:'seven'},blocks,original);
  if(seven.end<six.end||seven.end===six.end&&seven.missing.length<six.missing.length)return seven;
  return six;
 }
 return planCampusRoute(history,settings,blocks,original);
}
function planCampusRoute(history,settings,blocks,original=[]){
 const transcript=personal??{},passing=new Set(transcript.passed??history);
 const progress=new Set([...history].filter(c=>transcript.progress?.includes(c)&&!passing.has(c)));
 for(const c of history)if(!progress.has(c))passing.add(c);
 for(const c of [...passing])if(!history.has(c))passing.delete(c);
 const korea=settings.korea??(settings.campus==='Mason Korea');
 const semesters=transcript.semesters??{completed:[],ongoing:[],regular:[],unlocated:[]};
 const beforePlan=t=>/^20\d\d (spring|fall)$/.test(t)&&Number(t.slice(0,4))<2027;
 const earnedTerms=[...new Set([...semesters.completed,...(transcript.fairfaxConfirmed??[])])].filter(beforePlan),pendingTerms=[...new Set([...semesters.ongoing,...(transcript.confirmCurrentFairfax?['2026 fall']:[])])].filter(t=>beforePlan(t)&&!earnedTerms.includes(t));
 const previous=Math.min(2,earnedTerms.length+pendingTerms.length);
 const running=[...new Set([...progress,...(transcript.ongoingRepeats??[])])],terms=[];
 const evaluate=codes=>degreeAudit(passing,codes,transcript.earned??null,progress,korea,previous);
 const earnedAudit=degreeAudit(passing,[],transcript.earned??null,new Set(),korea,previous);
 const baseline=evaluate(running);let state=baseline,usTerms=previous,departure=null;
 const historySemesters=semesters.regular.filter(beforePlan).length;
 const seasonCache=new Map();
 function seasons(campus){
 if(seasonCache.has(campus))return seasonCache.get(campus);
 const fall=new Set(degreeData.fall.filter(r=>r[1]===campus||r[1]==='Online').map(r=>r[0]));
 const spring=new Set();
 for(const r of degreeData.sections){
  if(!campusOK(r,campus))continue;
  if(!r.linked)spring.add(r.code);
 }
 // Use official combinations for future same-season projections, even if currently full.
 const springById=new Map(degreeData.sections.map(r=>[r.crn,r]));
 for(const [id,options] of Object.entries(degreeData.links??{})){
  for(const ids of options){
   const parts=[id,...ids].map(n=>springById.get(n));
   if(parts.every(r=>r&&campusOK(r,campus)))spring.add([...new Set(parts.map(r=>r.code))].join('|'));
  }
 }
 const pair={fall,spring};seasonCache.set(campus,pair);return pair;
 }
 const existing=new Set(history), old=new Set(original.map(r=>r.crn));
 for(let t=0;t<14&&(t===0&&(settings.registered?.length||settings.fixedSpring)||state.some(r=>r.missing)||korea&&usTerms<2);t++){
  if(t===0&&(settings.registered?.length||settings.fixedSpring)){
   const groups=new Map();
   for(const r of settings.registered){
    if(!groups.has(r.code))groups.set(r.code,[]);
    groups.get(r.code).push(r);
   }
   const items=[];
   for(const [code,parts] of groups){
    existing.add(code);running.push(code);
    const next=evaluate(running);
    const why=next.filter((r,i)=>r.missing<state[i].missing).map(r=>r.label);
    items.push({code,codes:[code],parts,section:parts[0],credits:parts.reduce((n,r)=>n+r.hours,0),why:['등록 완료',...why],registered:true});
    state=next;
   }
   const physical=settings.registered.filter(r=>/on-campus|face.to.face|hybrid/i.test(r.method)&&r.campus!=='Online');
   if(korea&&usTerms<2&&physical.some(r=>r.campus==='Fairfax')){usTerms++;departure=t}
   terms.push({items,load:items.reduce((n,x)=>n+x.credits,0),campus:[...new Set(settings.registered.map(r=>r.campus))].join(' · '),registeredAudit:state,usTerms});
   continue;
  }
  const trackHours=settings.route==='seven'?92:76;
  const completedHours=state.find(r=>r.id==='total').amount;
  const extended=state.find(r=>r.id==='확장전공')?.amount??0;
  const ready=previous>0||(historySemesters+terms.filter(t=>t.load>0).length>=(settings.route==='seven'?6:5)&&completedHours>=trackHours&&extended>=9&&!state.some(r=>beforeTransition(r)&&r.missing));
  const eligibleGPA=transcript.gpa==null||transcript.gpa>=2||previous>0;
  const inUS=korea&&usTerms<2&&ready&&eligibleGPA;
  const campus=korea?(inUS||usTerms>=2&&(settings.route==='seven'||settings.campus==='Fairfax')?'Fairfax':'Mason Korea'):settings.campus;
  const current=t===0?registrationChoices(degreeData.sections,degreeData.links,{...settings,campus},blocks,history):null;
  const {fall,spring}=seasons(campus);
  const retakes=new Set(transitionCourses.filter(g=>!state.find(r=>r.id==='grade '+g[0])?.amount&&korea||g.some(c=>['ENGH 101','ENGH 100','ENGH 302'].includes(c))&&state.some(r=>r.id===(g.includes('ENGH 302')?'writtenUpper':'written')&&r.missing)).flat().filter(c=>passing.has(c)&&!satisfactory(c)&&!running.includes(c)));
  const targetCodes=new Set([...core.map(r=>r[0]),...Object.values(buckets).flatMap(v=>v[1].split(','))]);
  for(const c of targetCodes){
   if(history.has(c)||!state.some(r=>r.missing&&(r.id===c||buckets[r.id]?.[1].split(',').includes(c))))continue;
   for(const group of degreeData.records[c]?.requirements??[]){
    if(group.some(([p])=>running.includes(p)||passing.has(p)&&satisfactory(p)))continue;
    for(const [p,minConcurrent,min] of group)if(!minConcurrent&&min==='C'&&passing.has(p)&&!satisfactory(p))retakes.add(p);
   }
  }
  const projected=new Set(running);

  const prior=new Set([...passing,...running]),loadStart=state.find(x=>x.id==='total').amount;
  const season=t%2?fall:spring;
  const offerings=t===0?current.keys():new Set([...season].map(key=>{
   const peer=degreeData.records[key]?.concurrent;
   if(!peer||prior.has(peer)||degreeData.records[peer]?.concurrent!==key||!season.has(peer))return key;
   return [key,peer].sort().join('|');
  }));
  if(t>0){
   for(const group of degreeData.labs){
    if(group.length===2&&group.every(c=>season.has(c)&&!prior.has(c)))offerings.add(group.join('|'));
   }
  }
  const unlocks=new Map();
  if(settings.variant==='sequence'){
   for(const target of targetCodes){
    if(prior.has(target))continue;
    for(const group of degreeData.records[target]?.requirements??[]){
     if(group.some(([code])=>prior.has(code)))continue;
     for(const code of new Set(group.map(entry=>entry[0])))unlocks.set(code,(unlocks.get(code)??0)+1);
    }
   }
  }
  const pool=[...offerings].map(key=>({key,codes:key.split('|')})).filter(({codes})=>codes.every(c=>{
   const r=degreeData.records[c];
   return (!prior.has(c)||retakes.has(c))&&(transcript.attemptCounts?.[c]??0)<3&&r&&dsCode(c)<500&&dsCode(c)>=100&&(!c.startsWith('MLSC ')||['MLSC 400','MLSC 402'].includes(c))&&!/internship|directed study|independent study|honors (seminar|thesis)|special topics/i.test(r.title)&&(canTake(c,prior,loadStart,t>0,codes,projected)||(retakes.has(c)||transcript.attemptCounts?.[c]>0)&&c==='MATH 113');

  }));
  const items=[];let load=0;
  while(load<settings.cap&&(state.some(r=>r.missing)||inUS&&!items.length)){
   let best=null;
   for(const {key,codes} of pool){
    const c=codes[0];
    const h=codes.reduce((n,k)=>n+courseUnits(k),0);if(h<=0||codes.some(k=>existing.has(k)&&(!retakes.has(k)||running.includes(k)))||load+h>settings.cap)continue;
    if(codes.some(k=>k.startsWith('RECR '))&&[...existing,...codes].filter(k=>k.startsWith('RECR ')).reduce((n,k)=>n+courseUnits(k),0)>3)continue;
    const isCore=core.some(v=>v[0]===c);if(isCore&&items.filter(x=>core.some(v=>v[0]===x.code)).length>=settings.count)continue;
    let section=null,parts=[],quality=0;
    if(!t){
     for(const option of current.get(key)||[]){
      const r=option[0];
      if(inUS&&!items.length&&!option.some(q=>q.campus==='Fairfax'&&/on-campus|face.to.face|hybrid/i.test(q.method)))continue;
      if(items.some(x=>x.parts.some(q=>option.some(y=>collides(q,y)))))continue;
      const raw=facultyScore(r,settings.pref,settings.rank)+(old.has(r.crn)?20:0);
      const time=Number(r.meetings[0]?.start||1200)/1e6*(settings.late?1:-1);
      if(section===null||raw+time>quality){section=r;parts=option;quality=raw+time}
     }
     if(!section)continue;
    }
    if(t&&inUS&&!items.length&&!codes.some(c=>t%2?degreeData.fall.some(r=>r[0]===c&&r[1]==='Fairfax'):degreeData.sections.some(r=>r.code===c&&r.campus==='Fairfax'&&/on-campus|face.to.face|hybrid/i.test(r.method))))continue;
    const after=evaluate([...running,...codes]);
    const gains=after.map((r,i)=>({row:r,gain:Math.max(0,state[i].missing-r.missing)})).filter(x=>x.gain);
    if(inUS&&!items.length)gains.push({row:{id:'stay',label:'Fairfax 정규학기 대면 수강'},gain:1});
    if(codes.some(k=>retakes.has(k)))gains.push({row:{id:'repeat',label:'재수강 · '+codes.filter(k=>retakes.has(k)).map(k=>k+' 기존 '+(transcript.details?.[k]?.grade||'성적 미확인')).join(', ')+' → C 이상 필요 · 중복 취득학점 0'},gain:1});
    if(!gains.length)continue;
    const weight=id=>id==='repeat'?16:id.startsWith('prep ')||id.startsWith('grade ')?22:id==='total'?0.6:id==='residence'?0.3:id==='upper'?1.5:id==='localMajor'?2:id.startsWith('CDS ')?9:6;
    const topics=settings.variant==='career'?careerTopics(codes,settings.track):[];
    const priority=settings.variant==='sequence'?codes.reduce((n,k)=>n+Math.min(4,unlocks.get(k)??0)*5+(season.has(k)&&!(t%2?spring:fall).has(k)?3:0),0):topics.length?14+topics.length:0;
    const score=priority+gains.reduce((n,x)=>n+weight(x.row.id)*x.gain,0)+Math.min(quality,6)*0.12+(section&&old.has(section.crn)?4:0);
    if(!best||score>best.score)best={code:c,codes,parts,section,score,after,reasons:[...gains.map(x=>x.row.label),...(topics.length?['진로 연계 · '+topics.join(', ')]:[])]};
   }
   if(!best)break;
   best.codes.forEach(c=>existing.add(c));running.push(...best.codes);const units=best.codes.reduce((n,c)=>n+courseUnits(c),0);load+=units;state=best.after;
   if(t>0&&best.code==='MATH 113'&&!['MATH 104','MATH 105'].some(c=>prior.has(c)&&satisfactory(c)))best.reasons.push('GMU 수학 배치시험 자격 충족 조건');
   if(best.codes.some(c=>(transcript.attemptCounts?.[c]??0)>0&&!passing.has(c)))best.reasons.push('기존 미이수 과목 재수강');
   items.push({code:best.code,codes:best.codes,parts:best.parts,section:best.section,why:best.reasons,credits:units});
  }
  if(inUS&&items.length){usTerms++;departure??=t}
  terms.push({items,load,campus});
  if(t>=2&&!load&&!terms[t-1].load&&(!korea||historySemesters+terms.filter(t=>t.load>0).length>=6))break;
 }
 const missing=state.filter(r=>r.missing);
 if(korea&&usTerms<2)missing.push({label:'Fairfax 정규학기',missing:2-usTerms,unit:'학기'});
 return {korea,route:settings.route,departure,earnedTerms,pendingTerms,usTerms,earnedAudit,baseline,terms,missing,end:missing.length?Infinity:terms.length,picks:terms[0]?.items.flatMap(i=>i.parts)??[],state};
}
