import {planSemester} from './snu-semester.mjs';
import {getSnuFeed} from './snu-feed.mjs';
const asset=async name=>(await fetch(new URL(name,import.meta.url))).json();
const registry=await asset('semester-sources.json');
const clean=x=>String(x??'').normalize('NFKC').replace(/\s+/g,'');
const category=x=>({'basicmajorcourse':'전공기초','requiredmajorcourse':'전공필수',Major:'전공선택',전기:'전공기초',전필:'전공필수',전선:'전공선택',교필:'교양필수',교선:'교양선택',일선:'일반선택'}[clean(x)]||clean(x));
export function documentedRules(p){
 if(p.historyRoute)return null;
 const record=registry.profiles.find(r=>r.domain===p.domain&&r.major===p.major&&p.cohort>=r.start&&p.cohort<=r.end);
 if(!record)return null;
 const make=(name,goal,title)=>({name,goal,title,unit:title?'과목':'학점',url:record.url,evidence:record.start+'~'+record.end+'학번 단일전공 · '+name+' '+goal+(title?'과목':'학점')});
 return {rules:[...Object.entries(record.credits).map(([n,g])=>make(n,g)),...record.titles.map(n=>make('전공필수 · '+n,1,n)),...(record.groups||[]).map(group=>({...make(group.name,group.goal),unit:'과목',group}))],audit:record.audit,verify:record.verify,details:record.details};
}
const feedCache=new Map();
async function departmentFeed(profile){
 const config=registry.departmentFeeds?.[profile.domain];
 if(!config||config.major!==profile.major)return null;
 const previous=feedCache.get(config.branch);
 if(previous&&previous.until>Date.now())return previous.result;
 const result=(async()=>{
  try{
   const url='https://raw.githubusercontent.com/hlee2560626/saisigan-planner/'+config.branch+'/catalog.json';
   const res=await fetch(url,{cache:'no-cache',signal:AbortSignal.timeout(6000)});
   if(!res.ok)return null;
   const feed=await res.json();
   return Number.isFinite(Date.parse(feed.at))&&Array.isArray(feed.rows)&&feed.rows.length&&Array.isArray(feed.observations)?feed:null;
  }catch{return null}
 })();
 feedCache.set(config.branch,{result,until:Date.now()+300000});return result;
}
export async function catalogFor(p){
 const file=registry.catalogs[p.domain];
 if(!file)return null;
 const data=file==='snu-catalog.json'?(await getSnuFeed()).catalog:await asset(file);
 const labels=new Set([p.major,...(registry.majorAliases?.[p.major]||[])]);
 const profile=registry.profiles.find(r=>r.domain===p.domain&&r.major===p.major&&r.start<=p.cohort&&p.cohort<=r.end);
 const fresh=await departmentFeed(p);
 const includeFresh=fresh&&Date.parse(fresh.at)>=Date.parse(data.at);
 const additions=includeFresh?fresh.rows.filter(r=>labels.has(r.department||r.major)&&/^\d{4}년 [12]학기$/.test(r.term)&&r.code&&r.section&&r.title):[];
 const rowKey=r=>[r.term,r.code,r.section].join('|');
 const combined=new Map(data.rows.map(r=>[rowKey(r),r]));
 for(const row of additions)combined.set(rowKey(row),{...combined.get(rowKey(row)),...row});
 const available=additions.length?[...combined.values()]:data.rows;
 const own=available.filter(r=>labels.has(r.department||r.major));
 if(!own.length)return null;
 const rows=available.filter(r=>(labels.has(r.department||r.major)||/교양/.test(r.kind||r.category)||profile?.codes?.includes(r.code))&&!profile?.excludeCodes?.includes(r.code));

 const term=data.season?data.year+'년 '+data.season:own.map(r=>r.term).filter(s=>/^\d{4}년 [12]학기$/.test(s)).sort().at(-1);
 if(!term)return null;
 const selected=rows.filter(r=>!r.term||r.term===term);
 if(!selected.length)return null;
 const lookup=registry.seatLookup?.[p.domain];
 const feedHasTerm=additions.some(r=>r.term===term);
 const observed=new Map((feedHasTerm?fresh.observations:(lookup?.observations||[])).filter(o=>o.term===term&&o.major===p.major&&!p.historyRoute)
  .map(o=>[o.code+'-'+o.section,o]));
 const matched=selected.map(r=>{
  const o=observed.get(r.code+'-'+r.section);
  const row={...r,title:registry.courseNames?.[r.title]||r.title};
  if(o&&o.title===row.title&&o.major===(r.department||r.major)&&Number.isInteger(o.enrolled)&&Number.isInteger(o.capacity)&&o.enrolled>=0&&o.capacity>=0){
   Object.assign(row,{seats:Math.max(0,o.capacity-o.enrolled),seatNote:o.at+' · '+o.group+' 신청 '+o.enrolled+' / 배정 '+o.capacity});
  }
  return row;
 });
 return {refreshOnUpload:!!data.refreshOnUpload,feedStatus:registry.departmentFeeds?.[p.domain]?.major===p.major?(feedHasTerm?'자동 갱신 자료':'자동 갱신본 미확인 · 저장된 편람'):null,seatLookup:lookup&&{url:lookup.url,instructions:lookup.instructions,groups:lookup.groups},rows:matched,majorCount:own.filter(r=>!r.term||r.term===term).length,year:Number(term.slice(0,4)),season:term.slice(-3),at:feedHasTerm?fresh.at:data.at,source:feedHasTerm?additions.find(r=>r.term===term).source:data.source||selected[0].source};
}
function normalizeTime(raw,times){
 if(raw.meetings?.length){
  const slots=raw.meetings.flatMap(m=>m.days.map(day=>[day,'clock',+m.start,+m.end]));
  const when=raw.meetings.map(m=>m.days.map(d=>'월화수목금토일'[d]).join('')+' '+m.start.slice(0,2)+':'+m.start.slice(2)+'–'+m.end.slice(0,2)+':'+m.end.slice(2)).join(' / ');
  return {slots,meetings:raw.meetings,when};
 }
 const when=raw.when||'',clockPart=when.split(/\s+·\s+/)[0].replace(/\[[^\]]+\]/g,'').replace(/,\s*(?=[월화수목금토일])/g,'/');
 const parsed=times(clockPart);
 if(parsed)return {...parsed,when};
 const dayNames=['MON','TUE','WED','THU','FRI','SAT','SUN'];
 const firstDay=when.search(/\b(?:MON|TUE|WED|THU|FRI|SAT|SUN)(?=[(0-9])/);
 if(firstDay>=0){
  const pattern=when.slice(firstDay).replace(/MON|TUE|WED|THU|FRI|SAT|SUN/g,d=>'월화수목금토일'[dayNames.indexOf(d)]);
  return {...times(pattern),when:pattern};
 }
 const parts=when.split(/,\s*(?=[월화수목금토일]\s)/);
 const clock=[];
 for(const part of parts){
  const m=part.match(/^([월화수목금토일])\s+(\d\d?:\d\d)(?:-(\d\d?:\d\d)|\((\d+)\))(?:\s+[\w가-힣.-]+)?$/);
  if(!m)return {when,slots:[],meetings:[]};
  const [h,n]=m[2].split(':').map(Number),end=h*60+n+Number(m[4]||0);
  clock.push(m[1]+'('+m[2]+'~'+(m[3]||Math.floor(end/60)+':'+String(end%60).padStart(2,'0'))+')');
 }
 return {...times(clock.join('/')),when};
}
export function catalogComparison({catalog,history,rules,flags,answers={},times,verify,creditLimit}){
 const rows=catalog.rows.map(r=>({...r,...normalizeTime(r,times),category:category(r.kind||r.category),key:r.code+'-'+r.section,
  permitted:r.permitted!==false&&!/전용|수강불가|수강 불가|학생만|소속만/.test(r.note||r.target||'')&&!(catalog.excluded||[]).includes(r.code+'-'+r.section),
  seats:Number.isInteger(r.seats)&&r.seats>=0?r.seats:Number.isInteger(r.capacity)&&Number.isInteger(r.enrolled)?Math.max(0,r.capacity-r.enrolled):null}));
 const userSeats=answers.userSeats;
 if(catalog.seatLookup?.groups&&userSeats?.term===catalog.year+catalog.season){
  for(const row of rows){
   const v=userSeats.entries?.[row.key];
   if(!v||!catalog.seatLookup.groups.includes(v.group)||!Number.isInteger(v.seats)||v.seats<0||v.seats>999||!Number.isFinite(v.at)||Date.now()-v.at>30*60*1000||v.at>Date.now()+60000)continue;
   row.seats=v.seats;row.seatNote='직접 확인 · '+v.group+' · '+new Date(v.at).toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul'})+' (한국시간)';
  }
 }
 const hasSeats=rows.some(r=>r.seats!==null);
 const allowClosed=answers.seatMode?answers.seatMode==='ideal':!hasSeats;
 const spec={catalog,rows,history,rules,flags:[...flags,...(verify?[verify]:[])],allowClosed,creditLimit};
 const baseline=planSemester(spec);
 const blocked=answers.closedTerm===catalog.year+catalog.season&&Array.isArray(answers.closedSections)?answers.closedSections:[];
 const plan=blocked.length?planSemester({...spec,blocked,preferred:baseline.selected.map(r=>r.key)}):baseline;
 // Ignore timetable conflicts to compute a generous upper bound. If even
 // that falls short, moving unrelated classes cannot recover these credits.
 const closureLimits=[];
 if(blocked.length){
  for(const rule of rules){
   if(rule.unit!=='학점'||rule.group||rule.title||!plan.unmet.some(m=>m.name===rule.name))continue;
   const options=rows.filter(r=>r.category===rule.name);
   if(!options.some(r=>blocked.includes(r.key)&&baseline.selected.some(b=>b.key===r.key)))continue;
   const courses=new Map();
   for(const r of options){
    if(blocked.includes(r.key)||history.some(h=>h.code===r.code||clean(h.title)===clean(r.title)))continue;
    if(!courses.has(r.code)||r.hours>courses.get(r.code).hours)courses.set(r.code,r);
   }
   const ceiling=rule.count([...history,...courses.values()],1);
   if(Number.isFinite(ceiling)&&ceiling<rule.goal)closureLimits.push({name:rule.name,goal:rule.goal,ceiling,titles:[...courses.values()].map(r=>r.title)});
  }
 }
 const entryRows=catalog.seatLookup?.groups?rows.map(r=>({key:r.key,title:r.title})):undefined;
 return {...plan,closureLimits,entryRows,feedStatus:catalog.feedStatus,baseline:baseline.selected,baselineEligible:baseline.eligible,baselineUnmet:baseline.unmet.length,blocked,verify,hasSeats,seatLookup:catalog.seatLookup,generic:true,historyFlags:flags};
}
export async function detailedAudit(details,text,history,catalog){
 const map=await asset(details.areaFile);
 const entries=Object.entries(map),byTitle=new Map(entries.map(([code,g])=>[clean(g.title),{...g,code}]));
 const oldCodes=new Map(entries.filter(([,g])=>g.oldCode).map(([,g])=>[g.oldCode,g]));
 const info=r=>map[r.code]||oldCodes.get(r.code)||byTitle.get(clean(r.title));
 const area=r=>info(r)?.[details.areaColumn];
 const general=r=>category(r.category||r.kind).includes('교양');
 const hours=items=>items.reduce((n,r)=>n+r.hours,0);
 const req=(name,goal,unit,count)=>({name,goal,unit,count});
 const figure=label=>{const line=text.split('\n').find(s=>s.trim().startsWith(label));return Number(line?.slice(line.indexOf(label)+label.length).match(/^\s*[:：]\s*(\d+(?:\.\d+)?)/)?.[1]??NaN)};
 const rules=details.titles.map(title=>req(title,1,'과목',items=>Number(items.some(r=>general(r)&&clean(r.title)===clean(title)))));
 const inAreas=(items,areas)=>items.filter(r=>general(r)&&areas.includes(area(r)));
 const langs=items=>inAreas(items,[details.language]).filter(r=>clean(r.title)!=='기초영어');
 rules.push(req('외국어 이수학점',details.languageCredits,'학점',items=>hours(langs(items))),
 req('서로 다른 외국어 교과목',details.languageCount,'과목',items=>new Set(langs(items).map(r=>clean(r.title))).size),
 req('학문의 세계 학점',details.breadthCredits,'학점',items=>hours(inAreas(items,details.breadth))),
 req('학문의 세계 영역 수',details.breadthCount,'영역',items=>new Set(inAreas(items,details.breadth).map(area)).size),
 req('자연·생명 영역',details.naturalCredits,'학점',items=>hours(inAreas(items,details.natural))));
 if(!(figure(details.scoreLabel)>=details.englishWaiver))rules.push(req('영어 이수 또는 입학성적 면제',1,'과목',items=>Number(langs(items).some(r=>/^(대학영어|고급영어)/.test(clean(r.title))))));
 const missing=[];
 if(!(figure('등록학기')+1>=details.semesters))missing.push('등록학기');
 for(const name of ['전체 평점평균','전공 평점평균'])if(!(figure(name)>=details.gpa))missing.push(name);
 if(!text.split('\n').some(l=>new RegExp('^'+details.approval+'(?: 심사)?\\s*[:：]\\s*(합격|통과)\\s*$').test(l.trim())))missing.push(details.approval+' 합격');
 if(history.some(r=>details.excludedTitles.includes(clean(r.title))))missing.push('제외과목의 인정 여부');
 // The second writing course requires the first to have been completed previously.
 if(!history.some(r=>clean(r.title)===clean(details.titles[0])&&!r.pending))catalog.rows=catalog.rows.filter(r=>clean(r.title)!==clean(details.titles[1]));
 catalog.rows=catalog.rows.filter(r=>!details.excludedTitles.includes(clean(r.title)));
 return {rules,verify:missing.join('·')};
}
export function creditRules(rules){
 return rules.filter(r=>r.group||r.title||(!r.unit||r.unit==='학점')&&/^(총학점|전공|교양|일반선택|효원.*교양)/.test(r.name)).map(r=>({...r,count:items=>r.generalLimit&&r.name==='총학점'?items.reduce((sum,i)=>sum+i.hours,0)-Math.max(0,items.filter(i=>category(i.category).includes('교양')).reduce((sum,i)=>sum+i.hours,0)-r.generalLimit):r.group?new Set(items.filter(i=>r.group.names?r.group.names.some(n=>clean(n)===clean(i.title)):category(i.category)===r.group.category).map(i=>clean(i.title))).size:r.title?Number(items.some(i=>clean(i.title)===clean(r.title)&&(!r.name.includes('전공')||category(i.category).startsWith('전공')))):items.reduce((n,i)=>n+(r.name==='총학점'||(r.name==='전공'||r.name==='교양'?category(i.category).includes(r.name):category(i.category)===r.name)?i.hours:0),0)}));
}

// A profile supplies the cohort's course dictionary and evidence criteria.
// Course corrections allocate existing credits; they never create earned hours.
export function profileAudit(spec,text,history,catalog,rules,answers={}){
 const normalizeTitle=t=>clean(t).replace(/\(Capstone[12]\)/gi,'');
 const canonical=t=>spec.aliases?.[normalizeTitle(t)]||normalizeTitle(t);
 const lines=text.split(/\r?\n/).map(clean);
 const field=key=>lines.find(line=>line.startsWith(clean(key)+':'))?.split(':')[1];
 const hours=rows=>rows.reduce((n,r)=>n+r.hours,0);
 const excluded=r=>(spec.excluded||[]).some(t=>clean(t)===clean(r.title));
 const key=r=>r.code?(spec.courses||[]).find(c=>c[1]===r.code):(spec.courses||[]).find(c=>clean(c[2])===clean(r.title));
 const classify=r=>{const entry=key(r);if(entry){r.category=entry[0];r.kind=entry[0];r.code=entry[1]}};
 const prepare=r=>{
  if(spec.aliases?.[normalizeTitle(r.title)])r.title=canonical(r.title);
  classify(r);
  const kind=spec.categories?.[category(r.kind||r.category)]||spec.titleCategories?.[canonical(r.title)];
  if(kind){r.kind=kind;r.category=kind}
 };
 history.forEach(prepare);
 const completed=new Set(history.filter(r=>!r.pending).map(r=>canonical(r.title)));
 catalog.rows=catalog.rows.filter(r=>!excluded(r)).map(r=>{const copy={...r};prepare(copy);
 const prior=spec.prerequisites?.[canonical(copy.title)];
 if(prior&&!prior.every(t=>completed.has(canonical(t))))copy.permitted=false;
 return copy});
 for(const rule of rules){
  const count=rule.count;
  rule.count=items=>{
   const valid=items.filter(r=>!excluded(r));
   const excess=rule.name==='총학점'?Math.max(0,hours(valid.filter(r=>r.category?.includes('교양')))-(spec.generalCap??Infinity)):0;
   const exact=spec.creditCategories?.[rule.name];
   return (exact?hours(valid.filter(r=>exact.includes(category(r.category)))):count(valid))-excess;
  };
 }
 const unknown=hours(history.filter(r=>r.category.startsWith('전공')&&!(spec.areas||[]).includes(r.category)));
 const items=[],edits=[];let allocated=0;
 for(const label of spec.areas||[]){
  const rule=rules.find(r=>r.name===label),auto=rule.count(history);
  if(!unknown||auto>=rule.goal)continue;
  const official=field(label+'인정학점'),value=official??answers[label];
  const number=value!==undefined&&value!==''?Number(value):NaN;
  const valid=Number.isFinite(number)&&number>=auto&&number<=auto+unknown;
  if(valid)allocated+=number-auto;
  edits.push({rule,delta:valid?number-auto:0});
  items.push({label,type:'number',auto,min:auto,max:auto+unknown,value,ask:official===undefined,ok:valid,source:official!==undefined?'성적표':valid?'직접 확인':'확인 필요'});
 }
 if(allocated<=unknown){for(const {rule,delta} of edits){const count=rule.count;rule.count=rows=>count(rows)+delta}}
 else for(const item of items){item.ok=false;item.source='배분 합계가 미분류 전공학점을 초과합니다'}
 for(const fact of spec.facts){
  const done=history.filter(r=>!r.pending&&!excluded(r));
  const measure=fact.metric?field(fact.metric):undefined;
  const countTitles=rows=>fact.titles.filter(t=>rows.some(r=>!excluded(r)&&clean(r.title)===clean(t))).length;
  const titleCount=fact.titles?countTitles(done):undefined;
  const marked=[fact.label,...fact.approval||[]].map(field).filter(Boolean);
  const negative=marked.some(v=>/^(미충족|불합격|불인정|미승인)$/.test(v));
  const reported=marked.some(v=>/^(충족|인정|합격|통과|승인|면제|완료)$/.test(v)||fact.notApplicable&&v==='해당없음');
  const number=measure!==undefined&&/^\d+(\.\d+)?$/.test(measure)?Number(measure):undefined;
  const tagCredits=hours(done.filter(r=>fact.categoryPrefix?r.category.startsWith(fact.categoryPrefix):r.category===fact.category));
  const weighted=fact.weights?done.reduce((sum,r)=>sum+(fact.weights[canonical(r.title)]||0),0):0;
  const courseCredits=fact.creditTitles?hours(done.filter(r=>fact.creditTitles.some(t=>canonical(t)===canonical(r.title)))):0;
  const numericOk=number!==undefined?number>=fact.min:fact.creditTitles&&courseCredits>=fact.min||fact.weights&&weighted>=fact.min;
  const auto=!negative&&(reported||numericOk||titleCount>=fact.min||(fact.category||fact.categoryPrefix)&&tagCredits>=fact.min);
  const ask=!auto&&!negative&&number===undefined;
  const ok=Boolean(auto||ask&&answers[fact.label]==='yes');
  if(fact.titles&&!fact.completedOnly&&!ok&&!negative){
   rules.push({name:fact.label,unit:'과목',goal:fact.min,count:countTitles,url:spec.sources[0][1]});
  }
  items.push({plannedRule:Boolean(fact.titles&&!fact.completedOnly&&!negative),label:fact.label,type:'status',ask,ok,value:answers[fact.label],source:auto?'성적표':ask&&answers[fact.label]?'직접 확인':ask?'확인 필요':'성적표 · 미충족',note:fact.note});
 }
 return {items,verify:items.filter(x=>!x.ok&&!x.plannedRule).map(x=>x.label).join(' · ')};
}
