import {historyFile,parseHistoryRows} from './academic-history.mjs';
const host=document.getElementById('historyEditor'),basis=document.getElementById('historyBasis'),upload=document.getElementById('historyUpload');
host.innerHTML=`<form><div class="tree-grid"><label>현재 대학<input name="campus" required placeholder="예: 서울대학교"></label>
<label>현재 학과·전공<input name="major" required placeholder="예: 경영학과"></label><label>입학연도 (학번)<input name="year" type="number" min="1900" max="2100" required placeholder="예: 2023"></label>
</div><details data-academic><summary>편입·전과 및 등록 학기</summary><label>현재 대학 등록 학기 수 (선택)<input name="semesters" type="number" min="0" max="40"></label>
<fieldset><legend>해당하는 학적 변경</legend><label><input type="checkbox" name="transfer"> 편입</label> <label><input type="checkbox" name="changed"> 전과</label>
<label hidden data-change-year>편입·전과한 연도<input name="changeYear" type="number" min="1900" max="2100"></label><label hidden data-level>편입학년<select name="level"><option value="">선택</option><option>2</option><option>3</option><option>4</option></select></label></fieldset></details>

<details data-review hidden><summary>판독한 원문 확인</summary><pre></pre></details>
<div data-rows></div><div class="history-actions"><button type="button" data-add>과목 추가</button><label class="import-history">성적표에서 과목 가져오기<input name="original" type="file" accept=".pdf,.txt"></label></div>
<label hidden data-verify><input type="checkbox" name="verified"> 원문과 과목·성적·인정 내역을 대조했고 누락된 이력을 보완했습니다.</label>
<p role="status" data-note></p><button type="submit">이 이력으로 수강 계획 계산</button></form>`;
const form=host.querySelector('form'),f=form.elements,rows=host.querySelector('[data-rows]'),note=host.querySelector('[data-note]');
let serial=0,snuEvidence=[];
function invalidate(){
 serial++;window.historyDraft=null;basis.hidden=true;version++;report=null;
 el('report').hidden=true;el('gmuFrame').replaceChildren();el('scenarioHost').planSubscription?.abort();el('status').textContent='';options.hidden=false;
}
function sync(){
 const editing=document.querySelector('[name=historyMode]:checked').value==='edit';
 host.hidden=!editing;upload.hidden=editing;invalidate();el('retryPlan').hidden=true;
 if(editing){if(branch){f.campus.value=branch.school[2];f.major.value=branch.major}if(!rows.children.length)row();}
 else if(el('kaistFile').files.length)calculate();
}
for(const button of document.querySelectorAll('[name=historyMode]'))button.onchange=sync;
function field(box,label,key,choices,value=''){
 const l=document.createElement('label');l.textContent=label;const c=document.createElement(choices?'select':'input');
 if(choices)for(const option of choices){const [v,t]=Array.isArray(option)?option:[option,option];c.add(new Option(t,v))}
 c.value=value;c.dataset.key=key;l.append(c);box.append(l);return c;
}
function row(d={}){
 const box=document.createElement('fieldset');rows.append(box);
 const legend=document.createElement('legend');legend.textContent='과목 이력';box.append(legend);
 const grid=document.createElement('div');grid.className='tree-grid';box.append(grid);
 const origin=field(grid,'수강 당시 소속','origin',[['unconfirmed','소속 선택'],['current','현재 학교·전공'],['transfer','편입 전 학교'],['major','전과 전 학과']],d.origin||'current');
 field(grid,'이전 학교·학과명 (선택)','from',null);
 field(grid,'과목명','title',null,d.title).required=true;
 field(grid,'과목코드','code',null,d.code);
 field(grid,'학기 (선택)','term',null,d.term).placeholder='예: 2024년 1학기';
 const decision=field(grid,'현재 학교 인정 상태','decision',[['pending','심사 중·미확인'],['equivalent','대체과목으로 인정'],['area','영역 학점으로 인정 (전공·교양)'],['credit','총학점만 인정'],['denied','불인정']],'pending');
 field(grid,'대체 인정 과목명','equivalent',null);
 field(grid,'대체 인정 과목코드','equivCode',null);
 const hours=field(grid,'학점','hours',null,d.hours);hours.type='number';hours.step='0.1';hours.min='0';
 field(grid,'성적','grade',[['','선택'],'A+','A0','A','A-','B+','B0','B','B-','C+','C0','C','C-','D+','D0','D','D-','F','P','S','NP','NC','U','W',['IP','수강 중']],d.grade);
 field(grid,'현재 교육과정 이수구분','category',[['','미지정'],'전공필수','전공선택','교양필수','교양선택','전공','교양','일반선택'],d.category);
 function display(){
  const prior=origin.value!=='current',mapped=prior&&decision.value==='equivalent';
  for(const key of ['decision','from','equivalent','equivCode'])box.querySelector('[data-key="'+key+'"]').closest('label').hidden=['decision','from'].includes(key)?!prior:!mapped;
  hours.closest('label').firstChild.textContent=prior?'현재 학교 인정학점':'이수·신청 학점';
 }
 const mainFields=['title','hours','grade','category'];
 const extra=document.createElement('details'),caption=document.createElement('summary');
 caption.textContent='과목코드·학기·이전 소속';extra.append(caption);
 const extraGrid=document.createElement('div');extraGrid.className='tree-grid';extra.append(extraGrid);box.append(extra);
 for(const key of ['code','term','origin','from','decision','equivalent','equivCode']){
  extraGrid.append(grid.querySelector('[data-key="'+key+'"]').closest('label'));
 }
 for(const key of mainFields)grid.append(grid.querySelector('[data-key="'+key+'"]').closest('label'));
 extra.open=origin.value!=='current'||f.transfer.checked||f.changed.checked||/KAIST|한국과학기술원|한국기술교육|조지메이슨|George Mason/i.test(f.campus.value);
 origin.onchange=()=>{decision.value='pending';if(origin.value==='transfer')f.transfer.checked=true;if(origin.value==='major')f.changed.checked=true;toggle();if(origin.value!=='current')host.querySelector('[data-academic]').open=true;display()};decision.onchange=display;display();
 const del=document.createElement('button');del.type='button';del.textContent='이 과목 삭제';del.onclick=()=>{box.remove();invalidate()};box.append(del);
}
function toggle(){host.querySelector('[data-change-year]').hidden=!(f.transfer.checked||f.changed.checked);host.querySelector('[data-level]').hidden=!f.transfer.checked}
f.transfer.onchange=f.changed.onchange=toggle;
form.oninput=()=>{invalidate();note.textContent=''};
host.querySelector('[data-add]').onclick=()=>{row();invalidate();rows.lastChild.querySelector('[data-key=title]').focus()};
function importText(text){
 snuEvidence=/서울대학교/.test(text)?text.split(/\r?\n/).map(s=>s.trim()).filter(s=>/^(?:TOEIC|NEW TEPS|TEPS (?:Speaking|Writing)|TOEFL|OPIc|면제 승인:|입학 NEW TEPS:|입학 영어 배치요건:|졸업논문·보고서 심사:)/i.test(s)):[];
 const transfer=/(?:[23]\s*학년\s*편입|편입학|편입생|학사편입|일반편입|전적대|입학구분\s*[:：]\s*편입)/.test(text),changed=/전과|이전\s*(?:전공|학과)\s*[:：]/.test(text);
 f.transfer.checked||=transfer;f.changed.checked||=changed;toggle();
 if(f.transfer.checked||f.changed.checked)host.querySelector('[data-academic]').open=true;
 if(!f.campus.value)f.campus.value=text.match(/(?:^|\n)\s*([가-힣]+대학교|한국과학기술원|George Mason University)\s*(?:\n|$)/i)?.[1]||'';
 if(!f.major.value)f.major.value=text.match(/(?:현재 전공|주전공|학과|Major)\s*[:：]\s*([^\n]+)/i)?.[1]?.trim()||'';
 f.year.value||=text.match(/(?:학번|입학연도|적용 교육과정 연도)\s*[:：]?\s*(20\d\d)/)?.[1]||'';
 f.semesters.value||=text.match(/(?:등록학기|등록횟수)\s*[:：]\s*(\d+)/)?.[1]||'';
 f.changeYear.value||=text.match(/(?:학적변동|편입|전과)(?:연도|일자)\s*[:：]\s*(20\d{2})/)?.[1]||'';
 f.level.value||=text.match(/([23])\s*학년\s*편입/)?.[1]||'';
 const parsed=parseHistoryRows(text);
 if(rows.children.length===1&&!rows.querySelector('[data-key=title]').value)rows.replaceChildren();
 for(const r of parsed.rows)row({...r,origin:f.transfer.checked||f.changed.checked?'unconfirmed':'current'});
 if(!rows.children.length)row();
 host.querySelector('pre').textContent=text;host.querySelector('[data-review]').hidden=false;
 host.querySelector('[data-verify]').hidden=false;f.verified.required=true;f.verified.checked=false;
 note.textContent=parsed.rows.length+'개 과목을 가져왔습니다. 원문과 비교하고, 이전 소속 과목은 현재 학교의 인정 결과를 선택하세요.';
}
f.original.onchange=async()=>{
 invalidate();const n=serial,file=f.original.files[0];if(!file)return;
 try{if(file.size>8*1024*1024)throw Error('8 MB 이하 파일을 선택하세요.');
 const content=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=reject;reader.readAsDataURL(file)});
 const result=await post('history-text',{content,kind:/\.txt$/i.test(file.name)?'text':'pdf'});if(n===serial)importText(result.text);
 }catch(e){if(n===serial)note.textContent=e.message}
};
window.addEventListener('edit-history-upload',({detail})=>{
 form.reset();rows.replaceChildren();toggle();document.querySelector('[name=historyMode][value=edit]').checked=true;sync();importText(detail.text);host.scrollIntoView({block:'start'});
});
form.onsubmit=e=>{
 e.preventDefault();invalidate();
 try{
 const entries=[...rows.children].map(box=>Object.fromEntries([...box.querySelectorAll('[data-key]')].map(c=>[c.dataset.key,c.value.trim()])));
 const profile={school:f.campus.value,major:f.major.value,year:f.year.value,semesters:f.semesters.value,transfer:f.transfer.checked,changed:f.changed.checked,level:f.level.value,changeYear:f.changeYear.value};
 if(entries.some(r=>r.origin==='transfer'&&!profile.transfer||r.origin==='major'&&!profile.changed))throw Error('과목의 이전 소속과 학적 변경 선택을 확인하세요.');
 const result=historyFile(profile,entries);
 window.historyDraft={file:new File([result.text,...(profile.school.trim()==='서울대학교'?snuEvidence.map(s=>'\n'+s):[])],'입력한 이수이력.txt',{type:'text/plain'}),conditional:result.conditional,route:[profile.transfer?'편입':'',profile.changed?'전과':''].filter(Boolean).join('·')};
 basis.hidden=false;basis.textContent=[profile.school+' '+profile.major+' · '+profile.year+'학년도 기준','취득·인정 '+result.total+'학점',...result.decisions,result.conditional?'학적 변경 요건과 인정 여부를 확인 중인 항목이 있어 졸업 시점은 조건부입니다.':''].filter(Boolean).join(' / ');
 note.textContent='';calculate();
 }catch(err){note.textContent=err.message;if(/코드|인정|이전 소속/.test(err.message))rows.querySelectorAll('details').forEach(d=>d.open=true)}
};
window.addEventListener('browse-school',e=>{
 const name=e.detail?.name;if(!name||host.hidden)return;
 if(f.campus.value&&f.campus.value!==name){invalidate();note.textContent='학교가 변경되었습니다. 현재 전공과 각 과목의 인정 결과를 확인하세요.';f.major.value=''}
 if(e.detail.major&&f.major.value!==e.detail.major){invalidate();f.major.value=e.detail.major}
 f.campus.value=name;
});
