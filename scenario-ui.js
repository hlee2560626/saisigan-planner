import {buildPath} from './kaist-path.mjs';
import {earlierPlan,careerMatch} from './career-preference.mjs';
import {planner,code,section,seats,demo} from './scenario.mjs';

function node(parent,tag,text,cls){
 const e=document.createElement(tag);e.textContent=text??'';
 if(cls)e.className=cls;parent.append(e);return e;
}
function button(parent,text,fn){const b=node(parent,'button',text);b.type='button';b.onclick=fn;return b}
function dropdown(parent,label,rows){
 const field=node(parent,'label',label),select=node(field,'select');
 for(const r of rows){const o=node(select,'option',name(r));o.value=r.id}
 return select;
}
const name=r=>r.title+' · '+code(r)+' '+section(r)+'반';
const seatLabel=r=>seats(r)===null?'좌석 미공개':seats(r)+'석';
const time=n=>String(Math.floor(n/60)).padStart(2,'0')+String(n%60).padStart(2,'0');
const weekRow=r=>({code:code(r),title:r.title,section:section(r),campus:'KAIST',method:'',instructor:r.professors.map(p=>p.name).join(', '),meetings:r.classtimes.map(m=>({days:[m.day],start:time(m.begin),end:time(m.end)}))});

const pathCache=new WeakMap();
export function recommendedPaths(data,preference){
 let paths=pathCache.get(data);if(!paths){paths=new Map();pathCache.set(data,paths)}
 const key=preference.priority+(preference.priority==='career'?preference.interest:'');
 if(!paths.has(key)){
  const history={...data,passed:new Map(data.passed),pending:new Set(data.pending),unclear:new Set(data.unclear)};
  const open=buildPath(history,data,false,data.track,0,preference);
  const ideal=earlierPlan(buildPath(history,data,true,data.track,0,preference),open);
  paths.set(key,{open,ideal});
 }
 return paths.get(key);
}
export function mountScenario(host,data){
 host.planSubscription?.abort();host.planSubscription=new AbortController();
 const controls=document.querySelector('plan-options');
 const plan=planner(data),initial=(data.initial??[]).map(id=>data.rows.find(r=>r.id===id)).filter(Boolean);
 let registered=initial.slice(),draft=null,mode='registered',lost=null,openOnly=true,replacement=null;
 const cached=new Map();
 function result(rows){
  const key=rows.map(r=>r.id).sort().join(',');
  if(!cached.has(key))cached.set(key,plan.assess(rows));
  return cached.get(key);
 }
 function setRows(rows){
  if(mode==='registered')registered=rows;else draft=rows;
  lost=null;replacement=null;paint();
 }
 function paint(){
  host.replaceChildren();host.classList.add('scenario');
  const rows=mode==='registered'?registered:(draft??registered),base=result(rows);
  const preference=controls.value;
  const path=recommendedPaths(data,preference)[preference.seat],term=path.terms[0];
  const picks=(term?.rows??[]).map(r=>data.rows.find(s=>String(s.id)===r.crn)).filter(Boolean);
  const recommend=node(host,'div','','scenario-recommendation');
  node(recommend,'h2',preference.seat==='open'?'지금 신청할 추천 시간표':'다음 학기 추천 시간표');
  node(recommend,'p','2027년 봄 · '+picks.length+'개 분반 · 예상 졸업 '+path.graduation);
  if(!picks.length)node(recommend,'small','현재 조건에서 추천할 분반이 없습니다.');
  for(const r of picks){
   const why=preference.priority==='career'?(careerMatch(r.title,preference)?'관심 진로 연관':'졸업요건'):r.review_total_weight>.01?'OTL 강의·학습 부담 평가 반영':'공개 평가 없음';
   node(recommend,'small',name(r)+' · '+(seats(r)===0?'마감':seatLabel(r))+' · '+why);
  }
  if(picks.length){
   if(host.id==='demoScenario'){const week=node(recommend,'details');node(week,'summary','추천 주간 시간표');week.ontoggle=()=>{if(week.open&&week.childElementCount===1)renderTimetable(node(week,'div'),picks.map(weekRow),'2027년 봄')}}
   button(recommend,'추천안으로 초안 시작',()=>{draft=picks.slice();mode='draft';lost=null;paint()});
  }
  node(host,'h2','내 시간표로 졸업 계산');
  const nav=node(host,'div','','scenario-actions');
  for(const [key,title] of [['registered','등록한 시간표'],['draft','다음 학기 초안']]){
   const b=button(nav,title,()=>{mode=key;lost=null;replacement=null;paint()});b.setAttribute('aria-pressed',String(key===mode));
  }
  node(host,'p',mode==='registered'?'2027년 봄에 이미 확보한 분반을 추가하세요. 마감된 분반도 유지됩니다.':'2027년 봄 등록 시간표에서 시작합니다. 초안을 바꿔도 등록 기록은 유지됩니다.');
  const summary=node(host,'div','','scenario-verdict');summary.setAttribute('aria-live','polite');
  node(summary,'small','현재 선택한 '+rows.length+'개 분반 기준');
  node(summary,'h3',base.eta==='산정 보류'?'졸업 시점 산정 보류':base.missing.length?'예상 졸업 · '+base.eta:'한 학기 내 졸업 가능 · 2027년 봄');
  if(base.missing.length)node(summary,'p','봄 학기 후 남는 요건 · '+base.missing.map(x=>x.name+' '+x.missing+x.unit).join(', '));
  else node(summary,'p','선택한 과목을 통과하면 계산에 포함한 학점·교과 요건을 모두 채웁니다.');
  if(mode==='draft')node(summary,'p','등록안 예상 '+result(registered).eta+' → 초안 예상 '+base.eta);
  for(const check of data.checks??[])node(summary,'small',check);
  if(data.pending.length)node(summary,'small','진행 중인 '+data.pending.join(', ')+' 통과 가정');
  if(data.total==null)node(summary,'small','누적 학점은 판독된 과목 학점 합계로 추정했습니다.');
  if(data.track.assumption)node(summary,'small','성적표에 이수 경로가 없어 심화전공으로 계산했습니다.');
  const proof=node(host,'details');node(proof,'summary','졸업 판정 근거 · '+base.rules.length+'개 요건');
  for(const [i,r] of base.rules.entries()){
   const before=plan.baseline[i];node(proof,'p',r.name+' · '+before.amount+' → '+r.amount+' / '+r.goal+r.unit+' · '+(r.missing?'부족 '+r.missing+r.unit:'충족'));
  }
  for(const row of rows){
   const without=plan.assess(rows.filter(r=>r!==row),false);
   const impact=base.rules.filter((r,i)=>r.missing<without.rules[i].missing).map(r=>r.name);
   const item=node(host,'div','','scenario-course'),label=node(item,'div');
   node(label,'b',name(row));node(label,'small',seatLabel(row)+' · '+(impact.join(' · ')||'추가 이수'));
   const actions=node(item,'div','','scenario-actions');
   button(actions,'마감 가정',()=>{lost=row;replacement=null;paint();host.querySelector('.scenario-impact')?.scrollIntoView({block:'nearest'})});
   button(actions,'제거',()=>setRows(rows.filter(x=>x!==row)));
  }
  if(lost){
   const rest=rows.filter(r=>r!==lost),alternatives=plan.alternatives(lost,rest,openOnly);
   const alt=alternatives.find(r=>r.id===replacement)??alternatives[0];
   const box=node(host,'div','','scenario-impact');node(box,'h3',lost.title+' '+section(lost)+'반 마감 가정');
   const field=node(box,'label'),check=node(field,'input');check.type='checkbox';check.checked=openOnly;
   field.append(' 잔여석 확인된 대안만');check.onchange=()=>{openOnly=check.checked;replacement=null;paint()};
   const lostPlan=result(rest);
   node(box,'p','현재 '+base.eta+' → 대체 없이 제외 '+lostPlan.eta);
   if(lostPlan.missing.length)node(box,'small','제외 후 부족 · '+lostPlan.missing.map(r=>r.name+' '+r.missing+r.unit).join(', '));
   if(alt){
    const pick=dropdown(box,'대체 분반',alternatives);pick.value=alt.id;
    pick.onchange=()=>{replacement=Number(pick.value);paint()};
    node(box,'b','대체 후 예상 졸업 · '+result([...rest,alt]).eta);
    node(box,'small',seatLabel(alt)+(alt.classtimes.length?'':' · 수업시간 미정'));
    button(box,'이 대안으로 초안 만들기',()=>{draft=[...rest,alt];mode='draft';lost=null;paint()});
   }else node(box,'p','이 조건에서 추가할 수 있는 대체 분반이 없습니다.');
   button(box,'비교 닫기',()=>{lost=null;paint()});
  }
  const edit=node(host,'div','','scenario-editor'),choices=data.rows.filter(r=>!plan.reason(r,rows));
  const searchLabel=node(edit,'label','과목명·과목번호·분반 ID 검색'),search=node(searchLabel,'input');search.type='search';
  const field=dropdown(edit,'추가할 개설 분반',[]);
  const apply=button(edit,mode==='registered'?'등록한 분반 추가':'초안에 추가',()=>{
   const chosen=choices.find(r=>String(r.id)===field.value);if(chosen)setRows([...rows,chosen]);
  });
  function filter(){field.replaceChildren();
   const q=search.value.trim().toLowerCase();
   for(const r of choices.filter(r=>(name(r)+' '+r.id).toLowerCase().includes(q))){
    const o=node(field,'option',name(r)+' · '+seatLabel(r));o.value=r.id;
   }apply.disabled=!field.options.length;if(apply.disabled)node(field,'option','일치하는 분반 없음');
  }
  search.oninput=filter;filter();
  if(mode==='draft')button(edit,'등록 시간표로 초기화',()=>setRows(registered.slice()));
  const grid=node(host,'div');renderTimetable(grid,rows.map(weekRow),'봄 학기 주간 시간표');
  if(base.terms.length){const future=node(host,'details');node(future,'summary','그 이후 학기별 예상 계획');for(const term of base.terms)node(future,'p',term.label+' · '+(term.rows.map(r=>r.title).join(', ')||'배정 과목 없음'))}
  node(host,'small','개설 자료 '+String(data.at).slice(0,10)+' 기준 · 이후 학기는 과거 같은 계절 개설 이력으로 추정합니다. 시간 미정 분반은 충돌 여부를 확인해야 합니다. 편집 내용은 이 화면을 열어 둔 동안 유지됩니다.');
 }
 controls.addEventListener('planchange',()=>{if(host.isConnected)paint()},{signal:host.planSubscription.signal});
 paint();
}
const demoHost=document.getElementById('demoScenario');
if(demoHost)try{
 const response=await fetch('./kaist-spring.json');if(!response.ok)throw Error();
 mountScenario(demoHost,demo(await response.json()));
}catch{demoHost.textContent='예시 데이터를 불러올 수 없습니다. 화면을 새로고침해 주세요.'}
