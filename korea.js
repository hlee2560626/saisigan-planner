const el=id=>document.getElementById(id);
function add(host,tag,text,cls=''){const n=document.createElement(tag);n.textContent=text;n.className=cls;host.append(n);return n}
const clock=s=>s.slice(0,2)+':'+s.slice(2);
const times=r=>r.meetings.map(m=>m.days.map(d=>weekdays[d]).join('·')+' '+clock(m.start)+'–'+clock(m.end)).join(', ');
async function post(path,data){
 let response;try{response=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})}catch{const error=new Error('분석 서버와 연결이 끊겼습니다.');error.network=true;throw error}
 let result;try{result=await response.json()}catch{const error=new Error('서버 응답을 읽을 수 없습니다. 잠시 후 다시 시도하세요.');error.retry=true;throw error}
 if(!response.ok){const error=new Error(result.error??'서버 요청에 실패했습니다.');error.retry=response.status>=500;throw error}return result;
}
const options=document.querySelector('plan-options');
const termDifference=paths=>paths.open.end===null||paths.ideal.end===null?null:paths.open.end-paths.ideal.end;
let report=null,version=0;
const confirmedYears=new WeakMap(),confirmedMajors=new WeakMap();
const snuInputs=new WeakMap(),uploadIds=new WeakMap();
const activeFile=()=>document.querySelector('[name=historyMode]:checked')?.value==='edit'?window.historyDraft?.file:el('kaistFile').files[0];
function selectDomesticPaths(result){
 const pref=options.value;
 result.paths=result.variants[pref.priority==='career'?pref.interest:'reviews']??result.variants.reviews;
 result.delta=termDifference(result.paths);
 delete result.explanation;
}
options.addEventListener('planchange',async()=>{
 const preference=options.value;
 const frame=el('gmuFrame').querySelector('iframe');
 if(frame?.contentWindow.applyPlanOptions){frame.contentDocument.querySelector('plan-options').value=preference;frame.contentWindow.applyPlanOptions(preference);return}
 if(!report){if(window.historyDraft||el('kaistFile').files.length)calculate();return}
 if(report.scenario){
  const active=report,ui=await import('./scenario-ui.js');if(report!==active)return;
  report.paths=ui.recommendedPaths(report.scenario,options.value);report.delta=termDifference(report.paths);delete report.explanation;
 }else if(report.variants)selectDomesticPaths(report);
 render();
});


async function calculate(activation){
 el('scenarioHost').planSubscription?.abort();
 const editing=document.querySelector('[name=historyMode]:checked')?.value==='edit';
 const file=editing?window.historyDraft?.file:el('kaistFile').files[0],request=++version;report=null;el('report').hidden=true;
 el('retryPlan').hidden=true;el('fileName').hidden=!file;el('fileName').textContent=file?.name??'선택한 파일 없음';el('gmuFrame').replaceChildren();panels(currentSchool);if(!file)return;
 el('status').textContent=activation==='closure'||activation==='restore'?'분반 변경 후 시간표와 남은 졸업요건을 계산하고 있어요.':'성적표의 학교·학번을 확인하고 있습니다. 신규 과정은 공식 졸업요건과 개설표를 검색하므로 몇 분 걸릴 수 있습니다…';
 try{
  if(file.size>8*1024*1024)throw Error('8 MB 이하 파일을 선택하세요.');
  const content=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.onerror=reject;r.readAsDataURL(file)});
  if(!uploadIds.has(file))uploadIds.set(file,crypto.randomUUID());
  const result=await post('university-plan',{school:currentSchool,selectedCampus:typeof branch!=='undefined'?branch?.school[2]:null,selectedMajor:typeof branch!=='undefined'?branch?.major:null,confirmedYear:confirmedYears.get(file),confirmedMajor:confirmedMajors.get(file),snuAnswers:{...snuInputs.get(file),uploadId:uploadIds.get(file)},content,kind:/\.txt$/i.test(file.name)?'text':'pdf',track:el('track').value,preference:options.value,reviewedHistory:editing,historyRoute:editing?window.historyDraft?.route:null});
  if(request!==version)return;
  if(result.needsCauRoute){
   const host=el('status');host.replaceChildren();add(host,'p','경영학부가 주전공일 때, 다른 전공을 복수전공하고 있나요?');
   for(const [value,label] of [['single','아니요 · 단일전공'],['double','예 · 복수전공']]){
    const button=add(host,'button',label);button.type='button';button.onclick=()=>{snuInputs.set(file,{...snuInputs.get(file),cauRoute:value});calculate()};
   }
   return;
  }
  if(result.needsMajor){
   const host=el('status');host.replaceChildren();
   add(host,'p','성적표에서 읽은 소속: '+result.printedMajor+' · 선택한 전공: '+result.major);
   const confirm=add(host,'button','내 전공이 맞습니다 · '+result.major+'로 계속');confirm.type='button';
   confirm.onclick=()=>{confirmedMajors.set(file,result.major);calculate()};
   return;
  }
  if(result.needsYear){
   const host=el('status');host.replaceChildren();
   const label=add(host,'label','선택한 학교·전공으로 계속합니다. 성적표에서 읽지 못한 입학연도를 입력하세요.');
   const year=document.createElement('input');year.type='number';year.required=true;year.min=String(result.minYear||1900);year.max=String(result.maxYear||new Date().getFullYear()+1);year.placeholder='예: 2023';label.append(year);
   const submit=add(host,'button','이 학번으로 계산');submit.type='button';
   submit.onclick=()=>{if(year.reportValidity()){confirmedYears.set(file,year.valueAsNumber);calculate()}};
   year.focus();return;
  }
  if(result.ocrReview){
   const host=el('status');host.replaceChildren();
   const label=add(host,'label','스캔 성적표에서 읽은 내용입니다. 학교·학번·과목·학점·성적을 원본과 비교하고 잘못 읽힌 글자를 고쳐주세요.');
   const field=document.createElement('textarea');field.rows=12;field.style.width='100%';field.value=result.text;label.append(field);
   const confirm=add(host,'button','확인한 내용으로 계산');confirm.type='button';
   confirm.onclick=()=>{
    if(!field.value.trim()){field.focus();return}
    const files=new DataTransfer();files.items.add(new File([field.value],file.name.replace(/\.pdf$/i,'')+' (판독 확인).txt',{type:'text/plain'}));
    el('kaistFile').files=files.files;calculate();
   };
   return;
  }
  if(result.historyReview){window.dispatchEvent(new CustomEvent('edit-history-upload',{detail:result}));return}
  panels(result.school);
  if(typeof branch!=='undefined'&&branch){
   if(result.school==='GMU'&&branch.program&&result.program&&branch.program!==result.program)throw Error('선택한 학과와 성적표 전공이 다릅니다. 학과 선택을 확인하세요.');
   if(result.school==='GMU'&&!result.program)result.program=branch.program;
   if(result.major&&!(result.school==='CAU'&&['경영학부','경영학부(경영학전공)'].includes(branch.major))&&result.major.replace(/[·\s]/g,'')!==branch.major.replace(/[·\s]/g,''))throw Error('선택한 학과와 성적표의 '+result.major+' 표기가 다릅니다. 학과 선택을 확인하세요.');
  }
  if(result.school==='GMU'){const frame=document.createElement('iframe');frame.title='조지메이슨대학교 수강 계획';frame.onload=async()=>{
   if(!frame.isConnected||request!==version)return;
   try{const win=frame.contentWindow;
   const fit=()=>{if(frame.isConnected&&frame.clientWidth)frame.style.height=Math.ceil(win.document.body.getBoundingClientRect().height+2)+'px'};
   const observer=new win.ResizeObserver(fit);observer.observe(win.document.body);fit();
   if(branch?.school[3]==='GMU')win.document.getElementById('region').value=branch.school[0]==='한국 대학'?'Mason Korea':'Fairfax';win.document.querySelector('plan-options').value=options.value;win.applyPlanOptions(options.value);await win.receiveTranscript(file,result.program)}catch{if(request===version)el('status').textContent='조지메이슨대학교 계획기를 불러올 수 없습니다.'}};frame.src='./gmu-demo.html';el('gmuFrame').append(frame);el('gmuPanel').hidden=false;document.querySelector('.jump-result').href='#gmuPanel';el('status').textContent='조지메이슨대학교 · '+(result.year?'2023–24학년도 요람':'2023–24학년도 요람 적용 가정');return}
  const host=el('scenarioHost');host.replaceChildren();
  if(result.scenario){const ui=await import('./scenario-ui.js');if(request!==version)return;ui.mountScenario(host,result.scenario);result.paths=ui.recommendedPaths(result.scenario,options.value);result.delta=termDifference(result.paths)}
  configureCau(result.school==='CAU');
  if(result.variants)selectDomesticPaths(result);
  report=result;selectView('scheduleView');el('report').hidden=false;el('status').textContent=(result.school==='KAIST'?'한국과학기술원 · '+result.major:(result.schoolName??(result.school==='HANSEO'?'한서대학교':result.school==='CAU'?'중앙대학교 서울':result.school==='KNOU'?'한국방송통신대학교':'한국기술교육대학교'))+' · '+result.major)+' · '+result.cohort+'학번';render();
  if(activation?.type==='change'&&document.activeElement?.id==='startSample'){
   el('report').tabIndex=-1;el('report').focus({preventScroll:true});el('report').scrollIntoView({block:'start'});
  }
  if(activation==='closure'||activation==='restore'){
   const target=el('report').querySelector(activation==='closure'?'.closure-outcome':'.closure-picker summary');
   if(target){target.focus({preventScroll:true});target.scrollIntoView({block:'center'});}
  }
 }catch(e){if(request===version){el('status').textContent=e.network?'분석 서버와 연결이 끊겼습니다. 선택한 파일은 유지됩니다.':e.message;el('retryPlan').hidden=!(e.network||e.retry)}}

}
function render(){
 if(!report)return;
 el('kaistSeats').value=options.value.seat;
 const path=report.paths[el('kaistSeats').value],c=el('compare');c.replaceChildren();
 for(const [key,title] of [['ideal','좌석 무관'],['open','잔여석 확인']]){
  const card=add(c,'div','');add(card,'small',title);add(card,'b',(window.historyDraft?.conditional?'조건부 · ':'')+report.paths[key].graduation);
 }
 el('delta').textContent=report.delta===null?'미배치 또는 미확인 요건이 있어 학기 차이 산정 보류':report.delta===0?'두 계획의 예상 졸업 학기가 같습니다.':'잔여석 기준으로 '+Math.abs(report.delta)+'학기 '+(report.delta>0?'늦어집니다.':'앞당겨집니다.');
 if(!report.scenario&&options.value.priority==='reviews')el('delta').textContent+=' 이 학교는 확인된 교수평가·난이도 자료가 없어 졸업요건으로 추천합니다.';
 const route=path.track.route==='discovery'?'공식 자료 자동 검색':path.track.route==='hanseo'?'신입학 단일전공':path.track.route==='cau'?(report.doubleMajor?'경영학 주전공 · 복수전공':'경영학 단일 심화'):['koreatech','knou'].includes(path.track.route)?'단일전공':['advanced','csAdvanced'].includes(path.track.route)?'심화전공':path.track.route==='csMinor'?'전산학부 부전공':'미지원 이수 경로';
 el('notes').textContent=[window.historyDraft?.conditional?'편입·전과 인정 결과와 적용 교육과정을 기준으로 재확인이 필요한 계획':'',route+(path.track.assumption?' 가정 · 성적표에 이수 경로 미표기':''),!report.major||!report.cohort?'학과 또는 학번 미확인 · 표시된 지원 기준 가정':'',path.estimatedTotal?'누적 취득학점 미표기 · 판독된 학점 합계 사용':'','모든 배치 과목 통과 가정',...report.checks,report.source??(report.live?'개설 분반 조회':'개설 분반 저장본'),report.at.slice(0,10)].filter(Boolean).join(' · ');
 if(report.school==='CAU'){
  el('notes').append(' · ');const rules=add(el('notes'),'a',report.cohort+'학번 교양 기준');rules.href='https://ge.cau.ac.kr/upload/aa.pdf';rules.target='_blank';rules.rel='noopener';
  if(report.cohort===2023){
   const guide='2023년_경영학부_오리엔테이션_자료.pdf';
   el('notes').append(' · ');const a=add(el('notes'),'a','2023학번 이수 안내 PDF');
   a.href='https://biz.cau.ac.kr/_common/file_down.php?'+new URLSearchParams({downType:'BBS',uploadFileName:'1691732263_'+guide,uploadFileOrgName:guide.replaceAll('_',' ')});a.target='_blank';a.rel='noopener';
  }
  for(const [title,link] of [['이수 기준','sub02/sub02_01.php'],['경영학부 졸업 안내','sub02/sub02_03.php'],['마케팅 과목 설명','sub02/sub02_02.php#cont3'],['동계 시간표','sub06/sub06_01_view.php?bbsIdx=7553'],['봄 분반 출처','sub06/sub06_01_view.php?bbsIdx=7415'],['가을 분반 출처','sub06/sub06_01_view.php?bbsIdx=7534']]){
   el('notes').append(' · ');const a=add(el('notes'),'a',title);a.href='https://biz.cau.ac.kr/2016/'+link;a.target='_blank';a.rel='noopener';
  }
 }
 for(const [title,url] of report.sources??[]){el('notes').append(' · ');const a=add(el('notes'),'a',title);a.href=url;a.target='_blank';a.rel='noopener'}
 const host=el('terms');host.replaceChildren();
 if(report.courseMatches?.length){
  const group=add(host,'details','');
  add(group,'summary','성적표 과목 대조 · '+report.major);
  for(const row of report.courseMatches)add(group,'p',row.title+' · '+row.hours+'학점 · '+row.grade+' · '+(row.code?'편람 과목번호 '+row.code:'편람 일치 미확인'));
 }
 if(report.discovery){
  const d=report.discovery;
  add(host,'p','학번별 졸업요건 · '+(d.ruleCount?d.ruleCount+'개 확인':'공식 기준 미확인'));
  const count=d.catalogCount??d.sectionCount;
  add(host,'p','공식 개설 분반 · '+(count?(d.catalogTerm||'')+' '+count+'개 확인'+(d.majorCount?' (해당 학과 '+d.majorCount+'개)':''):'학기·분반 자료 미확인'));
 }
 if(report.discovery?.access){
  const info=report.discovery.access;
  const p=add(host,'p',info.term+' 학교 조회 안내 · '+info.text+' ');
  const a=add(p,'a','학교 조회 페이지 열기');a.href=info.url;a.target='_blank';a.rel='noopener';
 }
 if(report.catalogPlan)renderCatalogPlan(host,report.catalogPlan,activeFile(),snuInputs.get(activeFile())||{});
 if(report.snuDetails)renderSnu(host,report.snuDetails);
 el('auditView').querySelector('.official-proof')?.remove();
 if(report.discovery){
  const d=report.discovery;
  if(d.creditSharing?.length){
   const group=add(host,'details','');
   add(group,'summary','전공으로 인정되는 타과 과목 '+d.creditSharing.length+'개');
   const list=add(group,'ul','');
   for(const course of d.creditSharing)add(list,'li',course.title+' · '+course.hours+'학점 · '+course.department);
   const source=d.creditSharing[0];
   add(group,'p','분반·수업시간·여석은 학교 편람에서 확인해야 합니다.');
   const link=add(group,'a',source.term+' 전공 인정 공지');link.href=source.url;link.target='_blank';link.rel='noopener';
  }
  if(d.notices?.length){
   const group=add(host,'details','');add(group,'summary','학교 분반 공지 · 추가 확인 필요');
   for(const r of d.notices){const a=add(group,'a',r.year+'년 '+r.season+' · '+r.title+' ('+r.section+') '+r.when+(r.detail?' · '+r.detail:''));a.href=r.url;a.target='_blank';a.rel='noopener';add(group,'br','');}
  }
  if(d.sectionCount&&d.offerings)add(host,'small',Object.entries(d.offerings).map(([term,count])=>term+' '+count+'개 분반').join(' · '));
  if(!report.catalogPlan&&!path.terms.length)add(host,'p',options.value.seat==='open'?'공개 잔여석을 확인할 수 없습니다. 다음 학기 미리 짜기에서 공개 분반을 확인하세요.':d.note);
  const proof=add(el('auditView'),'details','','official-proof');
  add(proof,'summary','공식 원문과 쪽수 확인');
  for(const r of path.starting){const a=add(proof,'a',r.evidence);a.href=r.url;a.target='_blank';a.rel='noopener';}
  if(!d.ruleCount||!(d.catalogCount??d.sectionCount)){const retry=add(host,'button','공식 자료 다시 검색');retry.type='button';retry.onclick=calculate;}
  if(!path.terms.length&&d.samples?.length){const preview=add(host,'details','');add(preview,'summary','확인된 개설 분반 보기');for(const r of d.samples)add(preview,'p',r.year+' '+r.season+' · '+r.title+' '+r.section+'분반 · '+r.when)}
 }
 if(['HANSEO','CAU'].includes(report.school)&&options.value.seat==='open')add(host,'p','학교 공개 시간표에는 잔여석이 없습니다. 위에서 ‘다음 학기 미리 짜기’를 선택하면 분반과 수업 시간을 볼 수 있습니다.');
 for(const [i,t] of path.terms.entries()){
  const panel=add(host,'details','');panel.open=i===0;
  add(panel,'summary',t.label+' · '+t.load+'학점 · '+(t.future?(t.rows[0]?.year?t.rows[0].year+'년 같은 학기 개설 이력 기반 예상':'개설 이력 기반 예상'):'학교 공지 분반'));
  if(report.school==='DISCOVERY'){
   const periods=t.rows.filter(r=>r.slots.some(s=>s[1]==='period'));
   const timed=t.rows.filter(r=>r.meetings.length);
   if(timed.length)renderTimetable(add(panel,'div',''),timed,'주간 시간표');
   if(periods.length){
    const table=add(panel,'table','','period-grid');add(table,'caption','교시별 시간표');
    const labels='월화수목금토일',days=[...new Set(periods.flatMap(r=>r.slots.filter(s=>s[1]==='period').map(s=>s[0])))].sort();
    const header=add(table,'tr','');add(header,'th','교시');for(const day of days)add(header,'th',labels[day]);
    const occupied=new Map();
    for(const r of periods)for(const [day,kind,start,end] of r.slots)if(kind==='period')for(let i=start;i<end;i++){
     if(!occupied.has(i))occupied.set(i,new Map());occupied.get(i).set(day,r.title);
    }
    for(const [period,courses] of [...occupied].sort((a,b)=>a[0]-b[0])){const tr=add(table,'tr','');add(tr,'th',period%1===0.5?Math.floor(period)+'B':periods.some(r=>r.slots.some(s=>s[2]===period&&s[3]-s[2]===0.5))?period+'A':String(period));for(const d of days)add(tr,'td',courses.get(d)??'');}
   }
  }else if(report.school!=='KNOU')renderTimetable(add(panel,'div',''),t.rows,'주간 시간표');
  if(report.school==='KNOU'){
   const references=t.rows.filter(r=>r.reference);
   if(references.length){
    const detail=add(panel,'details','');add(detail,'summary','실제 출석 분반 이력 ('+references.length+'개)');
    for(const date of [...new Set(references.map(r=>r.reference.date))].sort()){
     const historical=references.filter(r=>r.reference.date===date).map(r=>({...r,section:'출석수업',campus:r.reference.room,instructor:r.reference.instructor,meetings:[{days:[(new Date(date+'T12:00:00Z').getUTCDay()+6)%7],start:r.reference.start,end:r.reference.end}]}));
     renderTimetable(add(detail,'div',''),historical,date+' 실제 출석 시간표');
     for(const r of historical)add(detail,'small',r.title+' · '+clock(r.reference.start)+'–'+clock(r.reference.end)+' · '+r.instructor+' · '+r.campus);
    }
   }
  }
  if(!t.rows.length)add(panel,'p',options.value.seat==='open'?'확인된 잔여석으로 배치할 분반이 없습니다. 다음 학기 미리 짜기에서 좌석 무관 계획을 볼 수 있습니다.':'이 조건에서 배치할 수 있는 분반이 없습니다.');
  for(const r of t.rows){const entry=add(panel,'small',r.code+' '+r.title+(['CAU','HANSEO','DISCOVERY'].includes(report.school)?' · '+r.section+'분반 · '+r.instructor+' · '+(r.method??''):'')+' · '+(r.au?r.au+' AU':r.hours+'학점')+(t.future?'':(report.school==='CAU'?' · ':' · '+r.section+' · ')+(r.seats===null?'좌석 미확인':'잔여 '+r.seats+'석'))+(r.prereqs.length?' · 선수 '+r.prereqs.join(', '):''));
   const lookup=add(entry,'button','강의 내용·평가');lookup.type='button';
   lookup.onclick=()=>window.dispatchEvent(new CustomEvent('browse-planned-course',{detail:{school:report.school,schoolName:report.schoolName,title:r.title}}));
  }
 }
 const audit=el('audit');audit.replaceChildren();add(audit,'p',(path.confirmedOnly?'수강 중 · 취득학점에서 제외 · ':'현재 수강 중인 과목은 통과 가정 · ')+(path.pending.join(', ')||'없음'));
 for(const r of path.starting)add(audit,'small',r.waived?r.name+' · 개별 면제 승인 (학점 가산 없음)':r.name+' · 시작 시점 '+(r.amount??'미확인')+' / '+r.goal+' '+r.unit+(r.amount===null?' · 이수 현황 확인 필요':' · 계획 종료 후 부족 '+(path.missing.find(a=>a.name===r.name)?.missing??0)));
 if(path.requiredMissing?.length)add(audit,'p','미배치 지정 전공필수 · '+path.requiredMissing.join(', '));
 if(report.unclear.length)add(audit,'p','판독 보류 · '+report.unclear.join(', '));
}
el('retryPlan').onclick=calculate;
for(const id of ['kaistFile','track'])el(id).onchange=calculate;
el('kaistSeats').onchange=render;
function selectView(view){
 for(const button of el('resultNav').querySelectorAll('button')){
  const selected=button.dataset.view===view;
  button.setAttribute('aria-pressed',String(selected));el(button.dataset.view).hidden=!selected;
 }
 if(view==='aiView')explain();
}
async function explain(){
 const plan=report;if(!plan||plan.loading)return;
 el('explainAgain').hidden=true;
 if(plan.explanation){el('localNote').textContent=plan.explanation;return}
 plan.loading=true;el('localNote').textContent='두 계획의 졸업 시점과 미충족 요건을 비교하고 있습니다…';
 try{
  const describe=p=>({졸업예상:p.graduation,미충족:p.missing.map(r=>r.name),첫학기:p.terms[0]?.label});
  const answer=await post('plan-explanation',{좌석무관:describe(plan.paths.ideal),잔여석기준:describe(plan.paths.open),차이학기:plan.delta});
  plan.explanation=answer.summary;if(report===plan)el('localNote').textContent=answer.summary;
 }catch(e){if(report===plan){el('localNote').textContent=e.message;el('explainAgain').hidden=false}}
 finally{plan.loading=false}
}
for(const b of el('resultNav').querySelectorAll('button'))b.onclick=()=>selectView(b.dataset.view);
el('explainAgain').onclick=explain;
fetch('/api/config').then(r=>r.json()).then(config=>{
 if(config.mobile){el('phoneTools').hidden=false;const a=add(el('phoneLink'),'a','같은 Wi-Fi에서 휴대폰 연결');a.href=config.mobile;const img=add(el('phoneLink'),'img','');img.alt='휴대폰 연결 QR';img.src='/api/phone-qr'}
}).catch(()=>{});
let currentSchool='auto';const schedules=new Map();
const supported=['auto','KAIST','KOREATECH','KNOU','GMU','CAU','HANSEO'];
function panels(school){
 document.querySelector('.jump-result').href='#report';
 options.hidden=false;
 el('kaistOptions').hidden=school!=='KAIST';
 el('knouSources').closest('.support').hidden=!['KNOU','KOREATECH','KAIST'].includes(school);
 el('knouSources').hidden=school!=='KNOU';
 el('ktSources').hidden=school!=='KOREATECH';
 el('kaistSources').hidden=school!=='KAIST';
 el('gmuPanel').hidden=school!=='GMU'||!el('gmuFrame').firstChild;
}
for(const name of ['서울대학교','연세대학교','고려대학교','세종대학교'])add(el('school'),'option',name+' · 직접 입력').value=name;
add(el('school'),'option','다른 대학 · 직접 입력').value='other';
el('otherSchoolName').oninput=()=>{currentSchool=el('otherSchoolName').value.trim();drawManual()};
el('school').onchange=()=>{el('scenarioHost').planSubscription?.abort();currentSchool=el('school').value;version++;report=null;el('report').hidden=true;el('status').textContent='';el('gmuFrame').replaceChildren();panels(currentSchool);el('kaistWorkspace').hidden=!supported.includes(currentSchool);el('generalWorkspace').hidden=supported.includes(currentSchool);el('otherSchoolLabel').hidden=currentSchool!=='other';if(currentSchool==='other')currentSchool=el('otherSchoolName').value.trim();el('generalClass').reset();drawManual();if(supported.includes(currentSchool)&&el('kaistFile').files.length)calculate()};
panels(currentSchool);
function drawManual(){
 const list=el('manualCourses');list.replaceChildren();
 const rows=schedules.get(currentSchool)??[];
 renderTimetable(el('manualWeek'),rows,'주간 시간표');
 for(const row of rows){
  const line=add(list,'div','','manual-row');
  add(line,'span',row.code+' · '+times(row));
  const remove=add(line,'button','삭제');remove.type='button';remove.setAttribute('aria-label',row.code+' '+times(row)+' 삭제');
  remove.onclick=()=>{schedules.set(currentSchool,rows.filter(r=>r!==row));drawManual()};
 }
}
el('generalClass').onsubmit=e=>{
 e.preventDefault();
 const form=e.currentTarget,data=new FormData(form),code=data.get('course').trim(),start=data.get('start'),end=data.get('end');
 if(!currentSchool){el('otherSchoolName').focus();return}if(!code)return;
 if(end<=start){form.elements.end.setCustomValidity('종료 시간을 시작 시간 이후로 선택하세요.');form.elements.end.reportValidity();return}
 const row={manual:true,code,section:'',campus:currentSchool,method:'',meetings:[{days:[Number(data.get('day'))],start:start.replace(':',''),end:end.replace(':','')}]};
 const rows=schedules.get(currentSchool)??[];rows.push(row);schedules.set(currentSchool,rows);drawManual();form.reset();
};
el('generalClass').oninput=e=>e.currentTarget.elements.end.setCustomValidity('');


function configureCau(enabled){
 const select=options.querySelector('select');if(!select)return;
 const item=select.querySelector('[value=marketing]');
 if(enabled&&!item)select.add(new Option('마케팅','marketing'));
 if(!enabled&&item)item.remove();
 for(const o of select.options)o.hidden=enabled&&o.value!=='marketing';
 if(enabled)select.value='marketing';
 options.sync();
}

function renderSnu(host,{questions,waivable,nextPlan}){
 const file=activeFile(),saved=snuInputs.get(file)||{};
 const panel=add(host,'section','','snu-next');
 add(panel,'h3',nextPlan.label+' 졸업 계획');
 add(panel,'p',nextPlan.eligible?'아래 계획대로 등록·이수하고 평점을 유지하면 졸업요건을 충족할 것으로 예상합니다.':'현재 자료로 다음 학기 졸업을 확정할 수 없습니다.');
 if(nextPlan.pending.length)add(panel,'p','이번 학기 통과 가정 · '+nextPlan.pending.join(', '));
 for(const r of nextPlan.confirmed)add(panel,'p',r.title+' · '+r.section+'분반 · '+r.hours+'학점 · '+r.when);
 if(!nextPlan.available)add(panel,'p','이 학기의 공식 개설 분반을 확인하지 못했습니다. 아래 과목과 영역은 수강신청 때 확인할 대상입니다.');
 if(nextPlan.catalogPlan)renderCatalogPlan(panel,nextPlan.catalogPlan,file,saved);
 if(nextPlan.strategyComparison){
  const {rows,without}=nextPlan.strategyComparison;
  const panelDetails=add(panel,'details','');
  add(panelDetails,'summary','경영전략 · 실제 분반으로 마감 대안 비교');
  add(panelDetails,'p','2026년 2학기 공식 편람 · 2026년 12월 6일 조회. 이전 학기 분반을 현재 이수계획에 대입합니다. 정원과 신청인원의 차이는 조회 당시의 수치입니다. 수강신청은 종료됐습니다.');
  add(panelDetails,'small','공식 편람 조회 · 상세검색 → 이전학기 검색조건 → 2026년 2학기 → 경영전략');
  const field=(label,initial)=>{
   const wrap=add(panelDetails,'label',label),select=add(wrap,'select','');
   select.setAttribute('aria-label',label);
   for(const r of rows)select.add(new Option(r.section+' · '+r.instructor+' · '+r.when,r.section));
   select.value=initial;return select;
  };
  const from=field('마감된다고 가정할 분반','004'),to=field('대체 분반','002');
  const outcome=add(panelDetails,'div','');outcome.setAttribute('aria-live','polite');
  function compare(){
   const a=rows.find(r=>r.section===from.value),b=rows.find(r=>r.section===to.value);
   outcome.replaceChildren();
   for(const r of [a,b]){
    const p=add(outcome,'p',r.section+(r.room?' · 영어강의 · '+r.room:'')+' · 신청 '+r.applied+' / 정원 '+r.capacity+'명 · 총수강 '+r.enrolled+'명 · 정원과 신청인원 차이 '+(r.capacity-r.applied)+'명 ');
    const link=add(p,'a','공식 편람');link.href=r.url;link.target='_blank';link.rel='noopener';
   }
   if(a===b){add(outcome,'p','마감된 분반과 다른 분반을 선택하세요.');return}
   add(outcome,'p','대체 없이 마감 · '+(without.length?'미충족 또는 미확인 '+without.join(', '):'다른 계획 과목으로 요건 충족'));
   add(outcome,'p',b.section+'분반 대체 · '+(b.eligible?'이 분반을 등록해 통과하면 한 학기 안에 졸업요건 충족 예상':b.conflict?'계획 과목과 수업 시간이 겹칩니다.':b.missing.length?'미충족 또는 미확인 '+b.missing.join(', '):'학점 상한이나 성적표 판독 결과 확인 필요'));
   add(outcome,'small',a.when===b.when?'두 분반의 요일과 시간이 같습니다.':'변경 후 수업 시간 · '+b.when);
  }
  from.onchange=to.onchange=compare;compare();
 }
 const remaining=nextPlan.unmet.filter(r=>r.amount!==null&&r.amount<r.goal);
 if(remaining.length){
  const list=add(panel,'details','');list.open=true;add(list,'summary','남은 과목과 졸업 조건');
  const ul=add(list,'ul','');
  for(const r of remaining)add(ul,'li',r.name+' · '+(r.goal-r.amount).toFixed(2).replace(/\.?0+$/,'')+r.unit+' 필요');
 }
 const unknown=nextPlan.unmet.filter(r=>r.amount===null);
 if(unknown.length)add(panel,'p','추가 확인 · '+unknown.map(r=>r.name).join(', '));
 const form=add(panel,'form','');
 if(questions.length)add(form,'h4','성적표에서 확인되지 않았거나 갱신이 필요한 정보');
 const updates={...saved};
 function control(host,label,type,choices,value,set){
  const wrap=add(host,'label',label),input=add(wrap,choices?'select':'input','');
  if(choices){input.add(new Option('선택',''));for(const choice of choices)input.add(new Option(choice,choice))}
  else input.type=type;
  input.value=value??'';input.oninput=()=>set(input.value);return input;
 }
 for(const q of questions){
  if(q.type==='exam'){
   const group=add(form,'fieldset','');add(group,'legend',q.label);
   const record={...(q.known??{})};
   const change=(key,val)=>{record[key]=val;updates[q.key]=record};
   control(group,'시험 종류','',q.options,record.test,v=>change('test',v));
   control(group,'점수 또는 등급','text',null,record.score,v=>change('score',v));
   control(group,'성적표에 적힌 만료일','date',null,record.expiry,v=>change('expiry',v));
  }else{
   const input=control(form,q.label,q.type,q.options,saved[q.key],v=>updates[q.key]=v);
   if(q.type==='number'){input.min='0';input.max=q.max??200;input.step=q.step??'1'}
  }
 }
 if(waivable.length){
  const extra=add(form,'details','');add(extra,'summary','학교에서 개별 면제를 승인받았어요');
  for(const name of waivable){
   const label=add(extra,'label',''),box=add(label,'input','');box.type='checkbox';box.checked=saved.waivers?.includes(name)||false;
   label.append(' '+name);box.onchange=()=>{const set=new Set(updates.waivers??[]);if(box.checked)set.add(name);else set.delete(name);updates.waivers=[...set]};
  }
 }
 if(questions.length||waivable.length){const button=add(form,'button','입력한 내용으로 다시 계산');button.type='submit'}
 form.onsubmit=e=>{e.preventDefault();snuInputs.set(file,updates);calculate()};
 if(Object.keys(saved).length){const reset=add(form,'button','추가 입력 지우고 다시 확인');reset.type='button';reset.onclick=()=>{snuInputs.delete(file);calculate()}}
}

function renderCatalogPlan(panel,plan,file,saved){
 const section=add(panel,'section','');
 if(plan.nextLabel){
  add(section,'h3',plan.nextLabel);
  add(section,'p','2026년 1학기 공식 분반으로 미리 짠 계획입니다. 2027년 분반·시간·여석은 미확정입니다.');
  if(plan.selected.length){
   renderTimetable(add(section,'div',''),plan.selected,'다음 학기 예상 주간 시간표');
   for(const row of plan.reasons)add(section,'p',row.title+' '+row.section+'분반 · '+row.hours+'학점 · '+row.reason);
  }else add(section,'p','현재 조건으로 배치할 수 있는 분반이 없습니다.');
 }
 const update=(patch,activation)=>{snuInputs.set(file,{...saved,closedTerm:plan.year+plan.season,...patch});calculate(activation)};
 if(plan.selected.length){
  const picker=add(section,'details','','closure-picker');
  add(picker,'summary','분반 마감 시 대안 보기');
  for(const r of plan.selected){
   const choose=add(picker,'button',r.title+' '+r.section+' 마감 가정');
   choose.type='button';
   choose.onclick=()=>update({closedSections:[...new Set([...plan.blocked,r.key])]},'closure');
  }
 }
 add(section,'h4',plan.year+'년 '+plan.season+' 공식 편람 · '+(plan.current?'다음 학기 계획':'최근 학기 분반으로 미리 짜기'));
 add(section,'p',(plan.current?'':'다음 학기 개설 여부는 미확정입니다. ')+plan.at.slice(0,16).replace('T',' ')+' 기준 · '+(plan.generic?'대조 대상 ':'학부 ')+plan.total.toLocaleString()+'개 분반');
 if(plan.feedStatus)add(section,'small',plan.feedStatus+' · 표시 기준시점 이후 인원은 달라질 수 있습니다.');
 const source=add(section,'a','학교 공식 편람');source.href=plan.source;source.target='_blank';source.rel='noopener';
 if(plan.conditionalGraduation)add(section,'p',plan.conditionalGraduation);
 if(plan.thesisEvidence)add(section,'p','졸업논문제 · '+plan.thesisEvidence);
 if(plan.hasSeats!==false)add(section,'small','여석은 공식 조회값 또는 편람의 정원·신청인원을 기준으로 표시합니다. 신청 기간·수강반 제한·승인은 학교에서 확인하세요.');
 if(plan.historyFlags?.length)add(section,'p','이수기록 확인 · '+plan.historyFlags.join(', '));
 if(plan.verify)add(section,'p','졸업 판정에 추가 확인이 필요한 항목 · '+plan.verify);
 if(plan.hasSeats===false)add(section,'p','이 편람에서 분반별 여석을 확인할 수 없어 좌석 무관 시간표만 구성할 수 있습니다.');
 if(plan.seatLookup){
  const link=add(section,'a','학교에서 분반별 인원 확인');link.href=plan.seatLookup.url;link.target='_blank';link.rel='noopener';
  add(section,'small',plan.seatLookup.instructions);
 }

 if(plan.entryRows?.length){
  const detail=add(section,'details','');add(detail,'summary','학교에서 확인한 여석 반영');
  add(detail,'p','학교 화면에서 지금 확인한 본인 배정구분의 잔여석을 입력하세요. 입력값은 30분 동안 계산에 사용합니다.');
  const choose=(label,entries)=>{const field=add(add(detail,'label',label),'select','');for(const [name,v] of entries)field.add(new Option(name,v));return field};
  const course=choose('분반',plan.entryRows.map(r=>[r.title+' '+r.key,r.key]));
  const group=choose('배정구분',[['선택',''],...plan.seatLookup.groups.map(g=>[g,g])]);
  const n=add(add(detail,'label','잔여석'),'input','');n.type='number';n.min=0;n.max=999;n.step=1;n.required=true;
  const save=add(detail,'button','이 여석으로 다시 계산');save.type='button';
  save.onclick=()=>{group.required=true;if(!group.reportValidity()||!n.reportValidity())return;
   const term=plan.year+plan.season,existing=saved.userSeats?.term===term?saved.userSeats.entries:{};
   update({userSeats:{term,entries:{...existing,[course.value]:{group:group.value,seats:n.valueAsNumber,at:Date.now()}}},seatMode:'open'})};
 }
 if(plan.evidence){
  const facts=add(section,'details',''),pending=plan.evidence.filter(item=>!item.ok);
  facts.open=pending.length>0;
  add(facts,'summary','개인별 졸업요건 · '+(pending.length?pending.length+'개 확인 필요':'모두 확인'));
  const fields=[];
  for(const item of plan.evidence){
   const row=add(facts,'p','');
   if(!item.ask){add(row,'span',item.label+' · '+item.source+(item.note?' ('+item.note+')':''));continue}
   const label=add(row,'label',item.label+' ');
   if(item.note)add(row,'small',item.note);
   const input=add(label,item.type==='number'?'input':'select','');
   if(item.type==='number'){
    input.type='number';input.min=item.min;input.max=item.max;input.step='0.5';
    input.placeholder='학교 인정학점';input.value=item.value??'';
   }else{
    for(const [s,v] of [['확인 전',''],['학교 기록에서 충족 확인','yes'],['미충족','no']])input.add(new Option(s,v));
    input.value=item.value||'';
   }
   fields.push([item.label,input]);
  }
  if(fields.length){
   add(facts,'small','학교 졸업자가진단 또는 학과 승인 결과를 기준으로 입력하세요.');
   const apply=add(facts,'button','확인한 항목 반영');apply.type='button';
   apply.onclick=()=>{if(fields.every(([,input])=>input.reportValidity()))update({evidence:{...saved.evidence,...Object.fromEntries(fields.map(([name,input])=>[name,input.value]))}})};
  }
 }
 const mode=add(section,'button',plan.allowClosed?'잔여석 기준으로 보기':'좌석 무관으로 보기');mode.type='button';mode.onclick=()=>update({seatMode:plan.allowClosed?'open':'ideal'});
 const noSeatData=!plan.allowClosed&&plan.hasSeats===false;
 if(noSeatData)add(section,'p','잔여석이 확인된 대안 0개 · 같은 학기 졸업 가능 여부 판단 보류');
 else add(section,'p',(plan.allowClosed?'좌석 무관 · ':'표시 여석 기준 · ')+(plan.eligible?'표시된 과목을 모두 등록·통과하면 한 학기 안에 졸업요건 충족 예상':plan.generic&&!plan.unmet.length?'확인한 수강요건 충족 · 최종 졸업 판정 보류':'이번 조합에서 졸업요건 충족을 확인하지 못했습니다.'));
 if(plan.hasSeats===false&&plan.eligible)add(section,'p','시간과 졸업요건이 맞습니다. 실제 등록 가능 여부는 여석 확인 후 결정됩니다.');
 if(plan.blocked.length){
  const limits=plan.closureLimits||[];
  const heading=add(section,'h4',limits.length?limits.map(r=>r.name+' '+(r.goal-r.ceiling)+'학점 남음').join(' · '):'분반 변경 결과','closure-outcome');
  heading.tabIndex=-1;
  const old=new Set(plan.baseline.map(r=>r.key)),current=new Set(plan.selected.map(r=>r.key));
  const names=arr=>arr.map(r=>r.title+' '+r.section).join(', ')||'없음';
  if(!plan.generic)add(section,'p','마감 전 '+(plan.baselineEligible?'한 학기 충족 예상':'충족 미확인')+' → 변경 후 '+(plan.eligible?'한 학기 충족 예상':'충족 미확인'));
  if(plan.generic&&!noSeatData){
   const before=plan.baselineEligible?'해당 학기 수강요건 충족 예상':plan.baselineUnmet?'미충족 '+plan.baselineUnmet+'개':'확인한 수강요건 충족';
   const after=plan.eligible?'해당 학기 등록·통과 시 졸업요건 충족 예상':plan.unmet.length?'미충족 '+plan.unmet.length+'개':'확인한 수강요건 충족';
   add(section,'p','마감 전 '+before+' → 변경 후 '+after);
  }
  add(section,'p','빠진 분반 · '+names(plan.baseline.filter(r=>!current.has(r.key))));
  add(section,'p','새로 배치 · '+names(plan.selected.filter(r=>!old.has(r.key))));
  for(const limit of plan.closureLimits||[]){
   add(section,'p',limit.name+' '+limit.goal+'학점 중 최대 '+limit.ceiling+'학점 · 이번 편람에서 마감 가정 후 남은 과목: '+(limit.titles.join(', ')||'없음'));

   if(!plan.baselineEligible)add(section,'p','마감 전에도 졸업 시점이 미확정이어서 이 변경으로 졸업이 몇 학기 늦어지는지는 계산할 수 없습니다.');
  }
  const reset=add(section,'button','마감 가정 모두 해제');reset.type='button';reset.onclick=()=>update({closedSections:[]},'restore');
 }
 if(!plan.nextLabel)renderTimetable(add(section,'div',''),plan.selected,'요일별 시간표');
 for(const r of plan.selected){
  const p=add(section,'p',r.title+' '+r.section+' · '+(r.instructor||'교수 미정')+' · '+r.when+' · 여석 '+(r.seats??'미확인')+' ');
  if(r.seatNote)add(p,'small',r.seatNote);

  if(plan.thesisEvidence&&!/선수과목/.test(r.note||''))add(section,'small',r.title+' '+r.section+' · 공식 분반 유의사항에 선수과목 표기 없음');
  if(r.note?.trim()){const detail=add(section,'details','');add(detail,'summary',r.title+' 수강 유의사항');add(detail,'p',r.note)}
 }
 if(plan.unmet.length&&!noSeatData)add(section,'p','남은 요건 · '+plan.unmet.map(r=>r.name+' '+(r.missing===null?'확인 필요':r.missing+r.unit)).join(', '));
 if(plan.limited)add(section,'small','탐색한 조합 중 가장 많이 충족한 결과입니다. 다른 조합이 가능할 수 있습니다.');
 const browse=add(section,'details','');add(browse,'summary','남은 요건별 전체 후보 분반');
 const select=add(browse,'select','');select.setAttribute('aria-label','졸업요건 선택');
 const lookup=new Map(plan.offerings.map(r=>[r.key,r]));
 for(const [i,g] of plan.groups.entries())select.add(new Option(g.name+' ('+g.keys.length+')',i));
 const filter=add(browse,'input','');filter.placeholder='과목명 또는 과목번호';filter.setAttribute('aria-label',filter.placeholder);
 const result=add(browse,'div',''),more=add(browse,'button','더 보기');more.type='button';let limit=25;
 function show(){
  result.replaceChildren();
  const keys=plan.groups[select.value]?.keys||[],q=filter.value.trim().toLowerCase();
  const records=keys.map(k=>lookup.get(k)).filter(r=>(r.code+r.title).toLowerCase().includes(q));
  if(!records.length)add(result,'p','이 요건에 연결된 분반을 찾지 못했습니다.');
  for(const r of records.slice(0,limit))add(result,'p',r.title+' '+r.section+' · '+r.instructor+' · '+(r.when||'시간 미정')+' · '+(r.seats===null?'여석 미확인':'여석 '+r.seats+'명')+(r.note?' · '+r.note:''));
  more.hidden=records.length<=limit;
 }
 select.onchange=filter.oninput=()=>{limit=25;show()};more.onclick=()=>{limit+=25;show()};browse.ontoggle=()=>{if(browse.open)show()};
}
