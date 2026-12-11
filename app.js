let registeredRows=[];
let comparison=null,fileVersion=0,reviewVersion=0,lastPlan=null;
const el=id=>document.getElementById(id),blocked=new Set();
function add(parent,tag,text,cls=''){const node=document.createElement(tag);node.textContent=text;node.className=cls;parent.append(node);return node}
function link(parent,text,url){const a=add(parent,'a',text);a.href=url;a.target='_blank';a.rel='noopener';}
function clock(v){return v.slice(0,2)+':'+v.slice(2)}
function times(r){return r.meetings.map(m=>m.start&&m.end?m.days.map(d=>'월화수목금토일'[d]).join('·')+' '+clock(m.start)+'–'+clock(m.end):/async/i.test(r.method)?'비동기':'시간 미정').join(' / ')||'시간 미정'}
function label(r){return r.code+' '+r.section+' · CRN '+r.crn}
function endName(n){return !Number.isFinite(n)?'미배치 요건 있음':n?term(n-1):'추가 학기 없음'}
function selectedCampus(){return el('region').value==='auto'?personal?.campus||'Fairfax':el('region').value}
function campusName(name){return ({Fairfax:'페어팩스','Mason Korea':'한국캠퍼스',Online:'온라인'})[name]??name}
function campusNote(){
 const auto=el('region').value==='auto';
 el('campusNote').textContent=(auto?(personal?.campus?(personal.campusBasis==='field'?'성적표 캠퍼스 표기':'수강 기록에서 추정한 검색 위치'):'캠퍼스 미확인 · 기본 검색 위치'):'직접 선택한 검색 위치')+' · '+campusName(selectedCampus());
}
function settings(){const route=el('route').value;return {ignoreSeats:el('seatPolicy').value==='ideal',registered:registeredRows,goal:document.querySelector('input[name=goal]:checked').value,track:el('track').value,route,korea:['six','seven'].includes(route)||route==='auto'&&((el('region').value==='auto'&&(personal?.campus==='Mason Korea'||personal?.koreaHistory))||selectedCampus()==='Mason Korea'),cap:+el('cap').value,count:+el('count').value,campus:selectedCampus(),mode:el('mode').value,pref:el('pref').value,rank:el('rank').value,late:el('clock').value==='late'}}
function matching(p,code){return (p?.reviews??[]).filter(r=>r.course.toUpperCase().replace(/[^A-Z0-9]/g,'')===code.replace(/ /g,''))}
function drawRow(host,r){
 const g=add(host,'article','','card');add(g,'strong',label(r));add(g,'div',r.instructor+' · '+campusName(r.campus)+' · '+times(r));add(g,'small','잔여 '+r.seats+'석 · 대기 '+r.wait+'명');
 const live=latestReviews.get(r.instructor),p=profileFor(r);
 if(r.instructor&&r.instructor!=='담당 미정'){
  const other=add(g,'details','');add(other,'summary','Coursicle 교수 평가');
  let loading=false;
  other.ontoggle=async()=>{
   if(!other.open||loading)return;loading=true;
   try{const info=await postJson('course-detail',{school:'GMU',instructor:r.instructor,code:r.code,title:r.title});
    const rating=info.reviews?.[0];
    if(rating)link(other,rating.score+'/100 · '+rating.count+'건 · 교수 전체 교내 상대 지표',rating.url);
    else add(other,'small','공개 점수를 확인하지 못했습니다.');
   }catch{add(other,'small','Coursicle 응답을 확인하지 못했습니다.')}
  };
 }
 if(p){link(g,'RMP '+p[1]+'/5 · 교수 전체 '+p[3]+'건 · 난이도 '+p[2], 'https://www.ratemyprofessors.com/professor/'+p[0]);
  const same=matching(live,r.code);
  add(g,'small',live?.state==='found'&&!live.snapshot?'교수 페이지 조회 '+new Date(live.checked).toLocaleString('ko-KR')+' · 최근 공개 목록에서 같은 과목 '+same.length+'건'+(same.length?' · 최신 '+same[0].date:''):'저장된 교수 통계 · 최신 원문 미확인');
  if(live?.ranked){
   const list=add(g,'details','');add(list,'summary','교수 후기 보기 · 최근 / 높은 평점 / 낮은 평점');
   add(list,'small','공개 후기 '+live.reviewCount+'건 기준'+(live.complete?'':' · 일부 목록만 조회됨')+' · 교수 평점은 명료성·도움 정도의 평균');
   for(const [key,title] of [['recent','최근순'],['high','높은 평점순'],['low','낮은 평점순']]){
    const tab=add(list,'details','');const rows=live.ranked[key]??[];add(tab,'summary',title+' '+rows.length+'개');
    for(const review of rows){add(tab,'strong',review.course+' · '+review.date+' · '+(review.score??'—')+'/5');add(tab,'p',review.text)}
   }
  }
 }else add(g,'small',live?.state==='unavailable'?'RMP 조회 실패':'확인된 GMU 교수 평가 없음');
 if(!live?.ranked&&/^\p{L}[\p{L} .’'-]+$/u.test(r.instructor)&&r.instructor!=='담당 미정'){
  const button=add(g,'button','교수 후기 조회');
  button.onclick=async()=>{
   button.disabled=true;
   try{
    const {profiles}=await postJson('public-reviews',{names:[r.instructor]});
    const found=profiles[0];if(!found?.ranked){button.textContent='조회 가능한 GMU 후기 없음';return}
    latestReviews.set(r.instructor,found);const next=document.createElement('div');drawRow(next,r);
    const review=[...next.querySelectorAll('details')].find(d=>d.querySelector('details'));if(review){g.append(review);review.open=true}button.remove();
   }catch{button.disabled=false;button.textContent='후기 다시 조회'}
  };
 }
 if(aiEvidence.has(r.crn))add(g,'p','AI · '+aiEvidence.get(r.crn).reason,'review');
 return g;
}
function auditRow(host,label,goal,earned,projected,unit,evidence){
 const completed=Math.min(goal,earned),ongoing=Math.max(0,Math.min(goal,projected)-completed);
 const remaining=Math.max(0,goal-completed-ongoing);
 const group=add(host,'details','','audit-row'),summary=add(group,'summary',label);
 const parts=add(summary,'span','','parts'),meter=add(summary,'span','','meter');
 meter.setAttribute('aria-hidden','true');
 for(const [state,amount,cls] of [['이수 완료',completed,'done'],['이번 학기 수강 중',ongoing,'studying'],['추가 필요',remaining,'needed']]){
  if(!amount)continue;
  add(parts,'span',state+' '+Number(amount.toFixed(2))+unit,'part '+cls);
  const segment=add(meter,'span','','');segment.className=cls;segment.style.width=(amount/goal*100)+'%';
 }
 add(group,'small',evidence);
}
function filterAudit(){
 const state=el('auditFilters').querySelector('[aria-pressed=true]').dataset.state;
 const rows=[...el('audit').querySelectorAll('.audit-row')];
 for(const r of rows){
  const complete=!r.querySelector('.needed,.studying');
  r.hidden=state==='done'?!complete:state==='all'?false:!r.querySelector('.'+state);
 }
 el('auditCount').textContent=rows.filter(r=>!r.hidden).length+'개 요건';
}
el('auditFilters').onclick=e=>{
 const choice=e.target.closest('button');if(!choice)return;
 for(const b of el('auditFilters').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b===choice));
 filterAudit();
};
function planOverview(plan,s){
 const host=el('planSummary');host.replaceChildren();
 const career=s.goal==='career';
 for(const [label,value] of [['졸업 예상',endName(plan.end)],['추천 목표',career?careerTracks[s.track].label:'교수평가·난이도'],['추천 학점',String(plan.terms[0]?.load??0)+'학점']]){
  const box=add(host,'div','');add(box,'small',label);add(box,'strong',value);
 }
 let note='학점 상한과 캠퍼스를 유지하고, 계산한 후보 중 졸업 예상 학기가 가장 이른 계획을 선택했습니다.';
 if(career){
  const delta=plan.end-plan.fastEnd;
  const compare=Number.isFinite(delta)?(delta===0?'빠른 졸업안과 같은 학기':Math.abs(delta)+'학기 '+(delta>0?'늦음':'빠름')):'졸업 학기 차이 미확정';
  note='빠른 졸업안 '+endName(plan.fastEnd)+' · '+compare+'. '+(plan.careerFallback?'졸업이 늦어지거나 미배치 요건이 늘어나는 진로 후보를 제외했습니다.':'관심 진로와 과목명이 연결되는 수업에 추천 이유를 표시합니다.');
 }
 add(host,'p',s.registered.length?'이미 등록한 봄 분반을 기준으로 졸업 시점을 계산했습니다.':note);
}
function render(){
 if(!degreeData)return;campusNote();
 el('registrationPanel').hidden=el('major').value!=='computational-data-sciences-bs';
 if(el('major').value!=='computational-data-sciences-bs'){renderMajor();return}
 el('majorPanel').hidden=true;el('finishResult').replaceChildren();
 const history=parseHistory(el('history').value),s=settings();
 const plan=applyWitness(makeDegreePlan(history,s,blocked,comparison?.picks??[]),s,history);lastPlan=plan;
 for(const id of ['audit','impact','changes','future','current','closed'])el(id).replaceChildren();
 el('match').textContent=history.size+'과목 대조';
 const scope=new Set(degreeData.sections.map(r=>r.code.split(' ')[0])).size;
 const latest=new Date(degreeData.asOf).toLocaleString('ko-KR',{timeZone:'America/New_York'});el('stamp').textContent='GMU 전체 '+scope+'개 교과 · '+degreeData.sections.length.toLocaleString('ko-KR')+'개 분반 조회 · '+latest+' (미 동부)';
 planOverview(plan,s);
 const registeredTerm=plan.terms[0]?.registeredAudit;
 el('finishCheck').hidden=Boolean(registeredTerm);
 if(registeredTerm){
  const out=el('finishResult');
  add(out,'strong','등록 시간표 통과 후 · '+plan.terms[0].load+'학점 수강');
  for(const [i,row] of registeredTerm.entries()){
   if(plan.baseline[i].missing||['확장전공','upper','total'].includes(row.id))add(out,'p',row.label+' · 부족 '+plan.baseline[i].missing+' → '+row.missing);
  }
  if(plan.korea)add(out,'p','페어팩스 정규학기 · 봄 이수 후 '+plan.terms[0].usTerms+'/2학기');
  add(out,'p',registeredTerm.every(r=>!r.missing)&&(!plan.korea||plan.terms[0].usTerms>=2)?'등록한 시간표로 이번 봄 계산된 요건 충족 예상 · 진행 중·등록 과목 통과 및 GPA 요건 충족 조건':'봄 이수 후에도 남는 요건이 있습니다.');
 }else showUpperExtended(el('finishResult'),plan,s,history);if(lastSearchKey===witnessKey(s,history)&&lastSearchMessage)add(el('finishResult'),'small',lastSearchMessage);
 for(const [i,row] of plan.baseline.entries()){
  const before=plan.earnedAudit[i];
  const unit=row.id.startsWith('grade ')||row.id.startsWith('prep ')?'요건':'학점';
  auditRow(el('audit'),row.label,row.goal,before.amount,row.amount,unit,row.codes.length?row.codes.join(', '):'목표 '+row.goal+unit);
 }
 if(plan.korea)auditRow(el('audit'),'페어팩스 정규학기',2,plan.earnedTerms.length,plan.earnedTerms.length+plan.pendingTerms.length,'학기',[...plan.earnedTerms,...plan.pendingTerms].join(', ')||'이수 근거가 확인된 학기 없음');
 filterAudit();
 add(el('audit'),'small','이수 중인 과목은 통과를 가정합니다. 편입 동등과목·면제·예외 승인 내역이 성적표에 없으면 적용 여부는 미확인입니다.');
 const free=plan.terms.flatMap(t=>t.items).filter(x=>x.why.includes('총 이수학점 (선택과목 포함)')&&x.why.filter(w=>!w.startsWith('진로 연계')).every(w=>['총 이수학점 (선택과목 포함)','상위과목','GMU 이수','GMU 상위 전공'].includes(w)));
 if(free.length){const detail=add(el('audit'),'details','');add(detail,'summary','현재 계획의 자유선택 · '+free.reduce((n,x)=>n+x.credits,0)+'학점');add(detail,'small',free.map(x=>x.code).join(', '));}
 add(el('audit'),'p','누적 GPA 2.00 기준 · '+(personal?.gpa==null?'성적표 근거 미확인':personal.gpa.toFixed(2)+(personal.gpa<2?' · 미달':' · 충족')),personal?.gpa==null?'':'part '+(personal.gpa<2?'needed':'done'));
 const uncertain=[...history].filter(c=>!courseUnits(c)||sourceOf(c)==='unknown');
 if(uncertain.length)add(el('audit'),'small','이수기관 또는 학점 미확인 '+uncertain.length+'과목 · 거주학점은 확인된 GMU 과목만 인정합니다.');
 showScheduleComparison(el('week'),compareSchedules(plan,s,history));
 if(registeredTerm)registeredClosure(el('finishResult'),plan,s,history);
 if(plan.picks.length===0)add(el('current'),'p','현재 조건에서 배치한 분반이 없습니다.');
 for(const item of plan.terms[0]?.items??[]){
  const host=item.parts.length>1?add(el('current'),'div','','bundle'):el('current');
  if(item.parts.length>1){
   const official=item.parts.some(r=>r.linked);
   add(host,'strong',(official?'학교 지정 연계 분반':'강의·실습 함께 수강')+' · '+item.credits+'학점');
   if(!official)add(host,'small','요람의 동시수강 조건 또는 공통교양 실험 요건을 반영한 조합');
  }
  for(const r of item.parts){
   const box=drawRow(host,r);if(item.parts.length>1)add(box,'small',r.kind);
   if(item.registered)add(box,'strong','등록 완료 · 좌석 확보');else add(box,'button','마감 가정').onclick=()=>{comparison??=plan;blocked.add(r.crn);render();updateReviewsAfterChange()};
  }
  add(host,'small',item.why.join(' · '));

 }
 add(el('impact'),'strong',(plan.korea?'학점·페어팩스 학기 충족 예상 · ':'학점 요건 충족 예상 · ')+endName(plan.end));
 if(plan.korea){
  add(el('impact'),'small',plan.route==='seven'?'기준 경로 · 7·8학기 페어팩스 마무리':'기준 경로 · 6·7학기 페어팩스 후 한국 복귀');
  add(el('impact'),'p','페어팩스 정규학기 · 성적표 및 본인 확인 '+plan.earnedTerms.length+'학기'+(plan.earnedTerms.length?' ('+plan.earnedTerms.join(', ')+')':'')+' · 남은 '+Math.max(0,2-plan.earnedTerms.length)+'학기');
  if(plan.pendingTerms.length)add(el('impact'),'small','진행 중인 페어팩스 학기는 완료를 가정합니다 · '+plan.pendingTerms.join(', '));
  if(personal?.semesters?.unlocated?.length||personal?.progress?.length){
   const panel=add(el('impact'),'details','');add(panel,'summary','캠퍼스 미표기 학기 · 페어팩스에서 실제 수강한 학기 확인');
   add(panel,'small','봄·가을에 페어팩스에서 대면 수강을 마친 학기만 선택하세요. 선택한 학기는 본인 확인으로 표시됩니다.');
   for(const t of personal?.semesters?.unlocated??[]){
    const label=add(panel,'label',''),input=document.createElement('input');input.type='checkbox';input.checked=personal.fairfaxConfirmed?.includes(t)??false;label.append(input,document.createTextNode(' '+t));
    input.onchange=()=>{const terms=new Set(personal.fairfaxConfirmed??[]);if(input.checked)terms.add(t);else terms.delete(t);personal.fairfaxConfirmed=[...terms];render();updateReviewsAfterChange()};
   }
   if(personal.progress?.length&&!personal.semesters?.ongoing?.includes('2026 fall')&&!plan.earnedTerms.includes('2026 fall')){
    const label=add(panel,'label',''),input=document.createElement('input');input.type='checkbox';input.checked=Boolean(personal.confirmCurrentFairfax);label.append(input,document.createTextNode(' 2026년 가을 현재 페어팩스 대면 수강 중 (이수 예정)'));
    input.onchange=()=>{personal.confirmCurrentFairfax=input.checked;render();updateReviewsAfterChange()};
   }
   if(personal.fairfaxConfirmed?.length)add(el('impact'),'small','본인 확인 · '+personal.fairfaxConfirmed.join(', '));
  }
  add(el('impact'),'strong',plan.departure!=null?term(plan.departure)+'부터 페어팩스 수강 계획':plan.earnedTerms.length+plan.pendingTerms.length>=2?'추가 페어팩스 학기 배치 불필요':'전환 가능 학기를 배치하지 못했습니다.');
  add(el('impact'),'small','출국 시점은 공식 예시안의 선행 과목과 누적 학점(6학기 경로 약 76, 7학기 경로 약 92)을 기준으로 추정합니다. 전환에는 지도교수의 사전 과목 검토와 누적 GPA 2.0 이상이 필요합니다.');
  link(el('impact'),'전공별 전환 계획과 두 학기 요건','https://masonkorea.gmu.edu/advising-and-course-registration/four-year-plans');
 }
 for(const [code,n] of Object.entries(personal?.attemptCounts??{})){if(n>=3&&!satisfactory(code))add(el('impact'),'small',code+' · 성적이 부여된 시도 '+n+'회. 추가 재수강 승인 여부 확인 필요');}
 if(plan.missing.length)add(el('impact'),'small','미배치: '+plan.missing.map(r=>r.label+' '+r.missing+(r.unit??(r.id?.startsWith('grade ')||r.id?.startsWith('prep ')?'요건':'학점'))).join(', '));
 if(personal?.gpa==null||personal.gpa<2)add(el('impact'),'small','GPA 충족 여부는 위 예상 학기에 별도 확인이 필요합니다.');
 if(comparison){
  const difference=plan.end-comparison.end;
  add(el('changes'),'p',endName(comparison.end)+' → '+endName(plan.end)+(Number.isFinite(difference)?(difference===0?' · 예상 졸업 학기 유지':' · '+Math.abs(difference)+'학기 '+(difference>0?'늦어짐':'앞당겨짐')):''));
  for(const old of comparison.picks.filter(r=>!plan.picks.some(q=>q.crn===r.crn))){
   const r=plan.picks.find(q=>q.code===old.code&&q.kind===old.kind),i=plan.terms.findIndex(t=>t.items.some(x=>x.codes.includes(old.code)));
   add(el('changes'),'small',label(old)+' → '+(r?label(r):i>=0?term(i)+' 예상':'다른 요건 과목으로 대체 또는 미배치'));
  }
  add(el('changes'),'button','비교 초기화').onclick=changed;
 }
 for(const crn of blocked)add(el('closed'),'button','CRN '+crn+' 다시 열기').onclick=()=>{blocked.delete(crn);render();updateReviewsAfterChange()};
 plan.terms.forEach((t,i)=>{
  const details=add(el('future'),'details','','line');details.open=i===0;
  add(details,'summary',term(i)+' · '+t.campus+(i?' · 조건부 계획':' · 공개 시간표')+' · '+t.load+'학점');
  if(!t.items.length)add(details,'small','조건에 맞는 과목 미배치');
  for(const item of t.items)add(details,'div',item.codes.map(c=>c+' · '+degreeData.records[c].title).join(' + ')+' ('+item.credits+'학점) · '+item.why.join(', '));
 });
 showSections();
}
function showSections(){
 if(!degreeData)return;const host=el('realResults');host.replaceChildren();
 const scope=degreeData.sections.filter(r=>campusOK(r,selectedCampus())&&(!el('mode').value||(el('mode').value==='Online')===(r.campus==='Online')));
 const select=el('realCourse'),key=selectedCampus()+'/'+el('mode').value+'/'+degreeData.asOf;
 if(select.dataset.scope!==key){
  const previous=select.value,codes=[...new Set(scope.map(r=>r.code))].sort();select.replaceChildren();
  for(const c of codes)add(select,'option',c);
  if(codes.includes(previous))select.value=previous;else if(codes.includes('CDS 303'))select.value='CDS 303';
  select.dataset.scope=key;
 }
 const rows=scope.filter(r=>r.code===select.value);
 if(!rows.length)add(host,'small','이 캠퍼스와 수업 방식에 해당하는 분반이 없습니다.');
 for(const r of rows){
  const box=drawRow(host,r);
  if(r.linked){
   const options=degreeData.links?.[r.crn];
   add(box,'small',options?.length?'함께 신청 가능한 수강신청번호 · '+options.map(ids=>ids.join(' + ')).join(' 또는 '):'연계 분반 · 해당 강의의 신청 조합에서 확인');
  }
 }
}
function changed(){comparison=null;blocked.clear();el('results').hidden=false;render()}
const ready=fetch('degree-data.json').then(r=>r.json()).then(d=>{
 degreeData=d;campusNote();for(const campus of [...new Set(d.sections.map(r=>r.campus))].sort()){if(campus&&campus!=='Online'&&![...el('region').options].some(o=>o.value===campus))add(el('region'),'option',campus)}showSections();
});
let imageRead=0;
el('regText').oninput=()=>{imageRead++};
el('regImage').onchange=async e=>{
 const file=e.target.files[0],version=++imageRead;if(!file)return;
 const status=el('regStatus');status.textContent='캡처에서 등록 표를 읽는 중…';
 try{
  if(file.size>8*1024*1024)throw Error('8 MB 이하 이미지를 선택하세요.');
  const result=await postJson('registration-image',{image:await readEncoded(file)});
  if(version!==imageRead)return;
  el('regText').value=result.text;status.textContent='인식된 수강신청번호과 등록 완료 행 수를 원본과 비교한 뒤 적용하세요.';
 }catch(err){if(version===imageRead)status.textContent=err.message}
};
el('regApply').onclick=async()=>{
 await ready;
 const text=el('regText').value,ids=[...new Set(text.match(/\b\d{5}\b/g)??[])];
 const status=el('regStatus'),rows=ids.map(id=>degreeData.sections.find(r=>r.crn===id));
 if(/waitlist|dropped|withdrawn|pending|not registered/i.test(text)){status.textContent='등록 대기·취소 행을 지우고 등록 완료 행만 적용하세요.';return}
 const registeredCount=(text.match(/\bRegistered\b/gi)??[]).length;
 if(registeredCount&&registeredCount!==ids.length){status.textContent='등록 완료 행 수와 수강신청번호 수가 다릅니다. 등록된 수강신청번호 목록을 확인하세요.';return}
 if(!ids.length||rows.some(r=>!r)){status.textContent='2027년 봄 수강신청번호을 확인하세요. '+ids.filter((id,i)=>!rows[i]).join(', ');return}
 for(const c of new Set(rows.map(r=>r.code))){
  const parts=rows.filter(r=>r.code===c);
  if(parts.some(r=>!Number.isFinite(r.hours))||parts.reduce((n,r)=>n+r.hours,0)!==courseUnits(c)){status.textContent=c+'의 분반별 학점을 확인할 수 없습니다. 강의·실습 수강신청번호을 함께 확인하세요.';return}
 }
 for(const row of rows.filter(r=>r.linked)){
  if(!degreeData.links[row.crn]?.some(group=>group.every(id=>ids.includes(id)))){status.textContent=row.code+'의 연계 분반 수강신청번호을 함께 넣으세요.';return}
 }
 registeredRows=rows;status.textContent='등록 시간표 적용 · '+rows.map(r=>r.code+' ('+r.crn+')').join(', ');changed();updateReviewsAfterChange();
};
el('regClear').onclick=()=>{imageRead++;registeredRows=[];el('regText').value='';el('regImage').value='';el('regImage').dispatchEvent(new Event('change'));el('regStatus').textContent='등록 시간표를 해제했습니다.';changed();updateReviewsAfterChange()};
async function postJson(route,data){
 let res;try{res=await fetch('/api/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 }catch{throw Error('앱 서버와 연결이 끊겼습니다. 선택한 파일로 다시 시도하세요.')}
 let result;try{result=await res.json()}catch{throw Error('앱 서버 응답을 읽지 못했습니다. 다시 시도하세요.')}if(!res.ok)throw Error(result.error||'분석 요청 실패');return result;
}
function readEncoded(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=()=>reject(Error('파일 읽기 실패'));reader.readAsDataURL(file)})}
function updateReviewsAfterChange(){refreshReviews(fileVersion).catch(()=>{el('status').textContent='일부 교수 리뷰를 갱신하지 못했습니다.'})}
async function refreshReviews(version){
 const request=++reviewVersion;
 const s=settings(),items=lastPlan?.picks??[];s.campus=lastPlan?.terms[0]?.campus??s.campus;
 const candidates=[...items];
 for(const r of items){
  const options=degreeData.sections.filter(q=>q.code===r.code&&q.crn!==r.crn&&campusOK(q,s.campus)&&available(q)&&hasTime(q));
  candidates.push(...options);
 }
 const names=[...new Set(candidates.map(r=>r.instructor).filter(n=>/^\p{L}[\p{L} .’'-]+$/u.test(n)&&n!=='담당 미정'))].slice(0,32);
 const {profiles}=await postJson('public-reviews',{names});if(version!==fileVersion||request!==reviewVersion)return;
 for(const p of profiles)latestReviews.set(p.name,p);
 const unique=new Map();
 for(const r of candidates){
  const p=latestReviews.get(r.instructor),same=matching(p,r.code);
  if(p?.state!=='found'||!same.length)continue;
  const k=r.instructor+'|'+r.code;if(!unique.has(k))unique.set(k,{crn:r.crn,course:r.code,professor:r.instructor,quality:p.score,ratings:p.count,sameCourse:same.slice(0,3).map(v=>v.date+' '+v.text.slice(0,500)).join('\n')});
 }
 render();
 if(unique.size){
  const data=await postJson('review-analysis',{evidence:[...unique.values()]});if(version!==fileVersion||request!==reviewVersion)return;
  for(const r of candidates){const rep=unique.get(r.instructor+'|'+r.code),x=data.items.find(v=>v.crn===rep?.crn);if(x)aiEvidence.set(r.crn,x)}
  render();
 }
 return profiles.filter(p=>p.state==='found').length;
}
async function getSeats(){
 const snap=await postJson('sections',{});degreeData.sections=snap.sections;degreeData.links=snap.links;degreeData.asOf=snap.asOf;
 
}
async function run(person,version,snapshotOK){
 if(version!==fileVersion)return;majorVersion++;aiPriorities=null;personal=person;latestReviews.clear();aiEvidence.clear();el('history').value=[...new Set([...person.passed,...person.progress])].join(', ');
 const info=el('extraction');info.replaceChildren();add(info,'p','이수 '+person.passed.length+'과목 · 진행 중 '+person.progress.length+'과목'+(person.earned!=null?' · 취득 '+person.earned+'학점':' · 누적학점 미확인'));
 if(person.fallback)add(info,'p',person.fallback);
 const identified=person.passed.reduce((n,c)=>n+courseUnits(c),0);
 if(person.earned!=null&&person.earned>identified+0.01)add(info,'small','누적 취득학점 중 '+Number((person.earned-identified).toFixed(2))+'학점은 개별 과목과 대조하지 못했습니다. 해당 학점이 다른 요건도 충족한다면 졸업 예상 시점이 앞당겨질 수 있습니다.');
 const unresolved=(person.uncertain??[]).filter(c=>courseUnits(c)>0);
 if(unresolved.length&&person.earned!=null&&Math.abs(person.earned-identified-unresolved.reduce((n,c)=>n+courseUnits(c),0))<0.01)add(info,'small','차액과 성적 미확정 과목의 요람 학점 합계가 일치합니다 · '+unresolved.map(c=>c+' '+courseUnits(c)+'학점').join(', ')+'. 이수 판정은 각 과목의 최종 성적을 기준으로 합니다.');
 if(person.passed.some(c=>c.startsWith('RECR ')))add(info,'small','College of Science의 RECR 활동과목 선택학점 상한은 3학점입니다. 활동과목 분류는 공식 Degree Audit에서 확인하세요.');
 const grades=add(info,'details','');add(grades,'summary','과목별 이수 판정 근거');
 for(const [label,codes] of [['이수',person.passed],['진행 중',person.progress],['미이수',person.excluded??[]],['미확정',person.uncertain??[]]]){
  for(const c of codes){
   let reason=person.reasons?.[c]||person.details?.[c]?.grade||(label==='미확정'?'최종 성적이 표시된 행을 특정하지 못함':'성적표 이수 상태');
   if(label==='이수'&&['C-','D','XP'].includes(person.details?.[c]?.grade))reason+=' · 학점 취득, C 이상을 요구하는 요건에는 적용되지 않음';
   const hours=person.details?.[c]?.hours;
   add(grades,'small',c+' · '+label+(hours!=null?' · '+hours+'학점':'')+' · '+reason);
  }
 }
 link(grades,'GMU 2023–24 성적 판정 기준','https://catalog.gmu.edu/archives/2023-2024/policies/academic/grading/');
 if(person.progress.length)add(info,'small','최종 성적 대기 · 아래 과목은 취득학점에서 제외하고 향후 계획에만 통과를 가정합니다: '+person.progress.join(', '));
 if(person.uncertain?.length)add(info,'small','판독 확인 필요: '+person.uncertain.join(', '));
 if(person.excluded?.length)add(info,'small','미이수: '+person.excluded.join(', '));
 changed();if(el('major').value!=='computational-data-sciences-bs'){el('analysisState').textContent='전공별 수강 후보를 갱신했습니다.';return}el('analysisState').textContent='학기별 계획 생성 완료 · 추천 분반과 대체 분반 교수의 최신 공개 리뷰 조회 중…';
 try{
  const n=await refreshReviews(version);if(version===fileVersion&&n!=null)el('analysisState').textContent='학기별 계획 완료 · GMU 교수 프로필 '+n+'개 확인'+(snapshotOK?'':' · 잔여석은 저장된 조회값 사용');
 }catch{if(version===fileVersion)el('analysisState').textContent='학기별 계획 완료 · 교수 리뷰 조회 또는 AI 분석 일부 미완료. 분반별 출처를 확인하세요.'}
}
function changeObjective(){
 el('trackField').hidden=document.querySelector('input[name=goal]:checked').value!=='career';
 if(!el('majorPanel').hidden){renderMajor();return}if(!lastPlan||el('results').hidden)return;
 comparison=null;render();updateReviewsAfterChange();
}
for(const input of document.querySelectorAll('input[name=goal],#track'))input.onchange=changeObjective;
el('realCourse').onchange=showSections;
for(const id of ['pref','cap','rank','mode','seatPolicy','region','count','clock'])el(id).oninput=changed;
el('region').oninput=()=>{campusNote();if(lastPlan){changed();updateReviewsAfterChange()}else if(!el('majorPanel').hidden)renderMajor();else showSections()};
el('route').oninput=()=>{if(lastPlan){changed();updateReviewsAfterChange()}};
el('history').onchange=changed;
el('refresh').onclick=async()=>{const button=el('refresh');button.disabled=true;const version=fileVersion;try{await ready;const old=lastPlan;await getSeats();if(version!==fileVersion)return;comparison=old;render();await refreshReviews(version);el('status').textContent='분반 및 교수 출처를 다시 확인했습니다.'}catch{el('status').textContent='자료 일부 갱신 실패 · 표시된 시점을 확인하세요.'}finally{button.disabled=false}};
el('retryTranscript').onclick=()=>el('file').dispatchEvent(new Event('change'));
el('file').onchange=async e=>{
 el('retryTranscript').hidden=true;
 const file=e.target.files[0];if(!file)return;const version=++fileVersion;el('results').hidden=true;el('extraction').replaceChildren();el('analysisState').textContent='성적표 인식 및 GMU 공개 분반 조회 중…';
 try{if(file.size>8*1024*1024)throw Error('8MB 이하 파일을 선택하세요.');await ready;
  let refreshed=false;
  const live=getSeats().then(()=>{refreshed=true;return true}).catch(()=>false);
  const data=await postJson('transcript',{content:await readEncoded(file),kind:/\.txt$/i.test(file.name)?'text':'pdf'});
  const hadLive=refreshed;
  await run(data,version,hadLive);
  if(!hadLive&&await live&&version===fileVersion){render();el('status').textContent='학교 편람의 최신 잔여석과 연계 분반으로 갱신했습니다.';updateReviewsAfterChange()}

 }catch(err){if(version===fileVersion){el('analysisState').textContent=err.message;el('retryTranscript').hidden=false}}
};
if(location.search==='?source=campus')ready.then(async()=>{
 const {user}=await (await fetch('/api/me')).json();if(!user?.profile||user.school.domain!=='gmu.edu'||!/^2023/.test(user.profile.catalogYear))return;
 await run({passed:[...parseHistory(user.profile.courses.join(' '))],progress:[],earned:null,details:{}},++fileVersion,false);
}).catch(()=>el('analysisState').textContent='학교 이력 연결을 확인하세요.');

for(const picker of document.querySelectorAll('.picker input')){
 picker.addEventListener('change',()=>{picker.closest('.picker').querySelector('small').textContent=picker.files[0]?.name??'선택한 파일 없음'});
}

const registrationLink=new URLSearchParams(location.hash.slice(1)).get('crns');
if(registrationLink&&/^\d{5}(,\d{5}){0,24}$/.test(registrationLink)){
 el('regText').value=registrationLink.split(',').join(', ');
 el('regStatus').textContent='링크에 있는 등록 분반을 채웠습니다. 본인 성적표를 불러온 뒤 등록 시간표 적용을 누르세요.';
}

function applyPlanOptions(value){
 el('seatPolicy').value=value.seat;
 document.querySelector('input[name=goal][value="'+(value.priority==='career'?'career':'fast')+'"]').checked=true;
 el('track').value=value.interest;
 if(degreeData&&(lastPlan||!el('majorPanel').hidden)){
  comparison=null;render();
  const tabs=el('week').querySelectorAll('.nav-link');
  if(lastPlan&&registeredRows.length&&tabs[1])tabs[1].click();
  updateReviewsAfterChange();
 }
}
document.querySelector('plan-options').addEventListener('planchange',e=>applyPlanOptions(e.currentTarget.value));
