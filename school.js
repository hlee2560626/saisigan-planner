const masonSchool='George Mason University';
const schedules=new Map();
let currentSchool=masonSchool, schoolDirectory=[];
el('schoolNameField').addEventListener('focus',async()=>{
 if(!schoolDirectory.length){
  try{const response=await fetch('./universities.json');schoolDirectory=(await response.json()).map(([name])=>name);suggestSchools()}catch{/* A school name can also be entered directly. */}
 }
});
function suggestSchools(){
 const query=el('schoolNameField').value.trim().toLowerCase();
 const names=[masonSchool,'KAIST',...schoolDirectory.filter(name=>name.toLowerCase().includes(query)).slice(0,15)];
 el('schoolOptions').replaceChildren();
 for(const name of new Set(names))add(el('schoolOptions'),'option','').value=name;
}
el('schoolNameField').oninput=suggestSchools;
el('schoolForm').onsubmit=e=>{
 e.preventDefault();
 const value=el('schoolNameField').value.trim();
 if(!value)return;
 currentSchool=/^(gmu|조지메이슨\s*(대학교|대학)?|george mason university)$/i.test(value)?masonSchool:schoolDirectory.find(name=>name.toLowerCase()===value.toLowerCase())??value;
 const kaist=/^(?:KAIST|카이스트|한국과학기술원|Korea Advanced Institute of Science (?:and|&) Technology)$/i.test(currentSchool);
 if(kaist)currentSchool='KAIST';
 el('kaistWorkspace').hidden=!kaist;
 const mason=currentSchool===masonSchool;
 el('schoolTrigger').textContent=currentSchool;
 el('masonWorkspace').hidden=!mason;el('generalWorkspace').hidden=mason||kaist;el('degreeHeading').hidden=!mason;
 el('schoolPicker').open=false;el('schoolTrigger').focus();
 el('generalClass').reset();drawManual();
};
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
 if(!code)return;
 if(end<=start){form.elements.end.setCustomValidity('종료 시간을 시작 시간 이후로 선택하세요.');form.elements.end.reportValidity();return}
 const row={manual:true,code,section:'',campus:currentSchool,method:'',meetings:[{days:[Number(data.get('day'))],start:start.replace(':',''),end:end.replace(':','')}]};
 const rows=schedules.get(currentSchool)??[];rows.push(row);schedules.set(currentSchool,rows);drawManual();form.reset();
};
el('generalClass').oninput=e=>e.currentTarget.elements.end.setCustomValidity('');

let kaistPlan=null,kaistRequest=0;
function displayKaist(){
 const host=el('kaistResult');host.replaceChildren();
 if(!kaistPlan)return;
 const result=kaistPlan[el('kaistSeats').value],hours=result.rows.reduce((n,r)=>n+r.hours,0);
 add(host,'h3','2027년 봄 · '+hours+'학점');
 add(host,'small','OTL 공개 분반 '+result.count+'개 기준 · '+(result.live?'조회':'저장본')+' '+result.at.slice(0,10));
 if(!result.verifiedMajor||!result.cohort)add(host,'p','성적표에서 학과 또는 입학년도를 확인하지 못해 화면에 표시한 주전공·입학년도 기준을 적용했습니다.');
 renderTimetable(add(host,'div',''),result.rows,'추천 시간표');
 if(!result.rows.length)add(host,'p','현재 조회 범위에서 남은 요건에 맞는 분반을 찾지 못했습니다.');
 for(const r of result.rows)add(host,'p',r.code+' '+r.section+' · '+r.title+' · '+r.instructor+' · '+r.type+' '+r.hours+'학점 · '+(r.seats===null?'잔여석 미확인':'잔여 '+r.seats+'석'));
 add(host,'h3','졸업요건 대조');
 if(result.total!=null)add(host,'p','누적 취득 '+result.total+' / 138학점 · 추천 과목 통과 후 '+(result.total+hours)+'학점 예상');
 else add(host,'p','총 138학점 필요 · 성적표에서 누적 취득학점 미확인');
 for(const r of result.audit)add(host,'small',r.name+' · 확인된 이수 '+r.earned+' / '+r.goal+'학점 · 추천 과목 통과 후 부족 '+Math.max(0,r.goal-r.earned-r.planned)+'학점');
 if(result.outstanding.length){
  const missing=add(host,'details','');add(missing,'summary','남은 지정 필수 과목 '+result.outstanding.length+'개');
  for(const c of result.outstanding)add(missing,'p',c.title+' · '+c.code+' · '+(c.planned?'이번 추천에 포함':'미배치'));
 }
 const detail=add(host,'details','');add(detail,'summary','성적표 판독 근거');add(detail,'p','이수 확인 · '+result.passed.join(', '));
 if(result.pending.length)add(detail,'p','수강 중 · '+result.pending.join(', '));if(result.unclear.length)add(detail,'p','성적 미확인 · '+result.unclear.join(', '));
 add(host,'small','최대 18학점에서 필수·남은 요건을 먼저 채우고, 같은 점수면 등교일과 공강을 줄입니다. 정원 0은 좌석 미확인으로 표시합니다. 교양 세부영역·AU, 심화/부전공 선택, 선수과목·개별 수강 허가는 학교에서 확인해야 합니다.');
}
el('kaistSeats').onchange=displayKaist;
el('kaistFile').onchange=async e=>{
 const file=e.target.files[0],serial=++kaistRequest;
 kaistPlan=null;displayKaist();if(!file)return;
 el('kaistState').textContent='성적표와 공개 분반을 대조하고 있습니다…';
 try{
  if(file.size>8*1024*1024)throw Error('8MB 이하 파일을 선택하세요.');
  const data=await postJson('kaist-plan',{content:await readEncoded(file),kind:/\.txt$/i.test(file.name)?'text':'pdf'});
  if(serial!==kaistRequest)return;
  kaistPlan=data;el('kaistState').textContent='성적표 대조 완료';displayKaist();
 }catch(error){if(serial===kaistRequest)el('kaistState').textContent=error.message}
};
