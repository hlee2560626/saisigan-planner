const cdsProgram='computational-data-sciences-bs';
let catalogPrograms=[],focusBlock='',aiPriorities=null,majorVersion=0;
const programReady=fetch('programs.json').then(r=>r.json()).then(programs=>{
 catalogPrograms=programs;
 const select=el('major');select.replaceChildren();
 for(const program of programs)add(select,'option',program.nameKo).value=program.id;
 select.value=cdsProgram;
});
function majorScope(){
 const program=catalogPrograms.find(p=>p.id===el('major').value);
 const blocks=program?.blocks.filter(b=>!focusBlock||b.title===focusBlock)??[];
 const hist=parseHistory(el('history').value),s=settings(),refs=new Map();
 for(const b of blocks)for(const row of b.rows)for(const code of row.courses)if(!refs.has(code))refs.set(code,b.title);
 const choices=registrationChoices(degreeData.sections,degreeData.links,s,blocked,hist);
 const options=[];
 const earned=personal?.earned??0,progress=new Set(personal?.progress??[]);
 for(const [key,groups] of choices){
  const codes=key.split('|');
  if(!codes.some(c=>refs.has(c))||codes.some(c=>hist.has(c)||dsCode(c)>=500||!canTake(c,hist,earned,false,codes,progress)))continue;
  const rank=codes.reduce((score,c)=>score+(/core|required|fundamental|foundation/i.test(refs.get(c)??'')?12:0)+(aiPriorities?.priorities.some(r=>r.code===c)?100:0)+(s.goal==='career'?careerTopics([c],s.track).length*8:0),0);
  options.push({key,codes,groups,rank});
 }
 options.sort((a,b)=>b.rank-a.rank||a.key.localeCompare(b.key));
 return {program,blocks,hist,s,refs,options};
}
let majorPicks=[];
function renderMajor(){
 majorPicks=[];
 lastPlan=null;el('results').hidden=true;el('majorPanel').hidden=false;
 const host=el('majorResults');host.replaceChildren();
 const {program,blocks,hist,s,refs,options}=majorScope();if(!program)return;
 add(host,'strong',program.nameKo);link(host,'2023–24 공식 전공 요건',program.url);
 add(host,'p','편람에 명시된 과목을 이수기록·선수조건·개설 분반과 대조합니다. 아래 시간표는 전공 탐색안이며 세부전공, 대체인정, 공통요건은 공식 Degree Audit에서 확인하세요.');
 const label=add(host,'label','집중해서 볼 요건');const filter=add(label,'select','');
 add(filter,'option','전체 요건').value='';for(const title of new Set(program.blocks.filter(b=>b.rows.some(r=>r.courses.length)).map(b=>b.title)))add(filter,'option',title);
 filter.value=focusBlock;filter.onchange=()=>{focusBlock=filter.value;aiPriorities=null;majorVersion++;renderMajor()};
 const button=add(host,'button','선택한 전공 요건을 AI로 자세히 분석');button.onclick=async()=>{
  const v=++majorVersion;button.disabled=true;button.textContent='공식 요건·이수기록 대조 중…';
  try{const response=await postJson('major-analysis',{major:program.id,offered:[...new Set(options.flatMap(o=>o.codes))],history:Object.fromEntries([...hist].map(c=>[c,{grade:personal?.details?.[c]?.grade,status:progressStatus(c)}])),focus:focusBlock||'전체 요건'});
   if(v===majorVersion){aiPriorities=response;renderMajor()}
  }catch(err){button.disabled=false;button.textContent=err.message+' · 다시 시도'}
 };
 if(aiPriorities){add(host,'p',aiPriorities.summary);for(const r of aiPriorities.priorities)add(host,'small',r.code+' · '+r.reason+' · 근거 “'+r.quote+'”')}
 if(aiPriorities&&personal){
  const report=add(host,'details','');add(report,'summary','이번 봄 전공요건 조합 검사');
  for(const g of aiPriorities.remaining)add(report,'p',g.label+' · 남은 '+g.credits+'학점 · '+g.quote);
  for(const condition of aiPriorities.unknown)add(report,'small','추가 확인 · '+condition);
  const checked=tryMajorTerm(aiPriorities.remaining,options,s.cap,personal.earned==null?null:personal.earned+[...new Set(personal.progress??[])].reduce((n,c)=>n+courseUnits(c),0));
  add(report,'p',checked.message);
  for(const r of checked.parts??[])drawRow(report,r);
 }
 const chosen=[],used=new Set();let load=0;
 for(const option of options){
  const h=option.codes.reduce((n,c)=>n+courseUnits(c),0);
  if(!h||load+h>s.cap||option.codes.some(c=>used.has(c)))continue;
  const ordered=option.groups.slice().sort((a,b)=>facultyScore(b[0],s.pref,s.rank)-facultyScore(a[0],s.pref,s.rank));
  const group=ordered.find(g=>!g.some(r=>chosen.some(q=>collides(r,q))));
  if(!group)continue;load+=h;chosen.push(...group);option.codes.forEach(c=>used.add(c));
 }
 add(host,'h3','2027년 봄 · '+load+'학점 탐색안');
 majorPicks=chosen;renderTimetable(add(host,'div',''),chosen,'추천 시간표');
 if(!chosen.length)add(host,'p','현재 캠퍼스·수강 조건에서 배치할 분반을 찾지 못했습니다.');
 for(const r of chosen){const box=drawRow(host,r);add(box,'small','전공 편람 · '+(refs.get(r.code)||'연계 분반'))}
 for(const b of blocks){const group=add(host,'details','');add(group,'summary',b.title);for(const r of b.rows)add(group,'div',r.text+(r.courses.some(c=>hist.has(c))?' · 이력에 포함 '+r.courses.filter(c=>hist.has(c)).join(', '):''))}
}
function tryMajorTerm(groups,options,cap,earned){
 if(!groups.length)return {message:'검증할 전공 잔여 요건 그룹이 없습니다. 공식 Degree Audit과 대조하세요.'};
 const start=performance.now();
 function search(index,remaining,credits,used,parts){
  if(performance.now()-start>1400)return null;
  if(index===groups.length)return parts;
  if(remaining<=0)return search(index+1,groups[index+1]?.credits??0,credits,used,parts);
  const group=groups[index];
  for(const opt of options){
   const applied=opt.codes.filter(c=>group.courses.includes(c));
   if(!applied.length||opt.codes.some(c=>used.has(c)))continue;
   const hours=opt.codes.reduce((n,c)=>n+courseUnits(c),0);
   if(!hours||credits+hours>cap)continue;
   for(const set of opt.groups){
    if(set.some(r=>parts.some(q=>collides(r,q))))continue;
    const found=search(index,remaining-applied.reduce((n,c)=>n+courseUnits(c),0),credits+hours,new Set([...used,...opt.codes]),[...parts,...set]);
    if(found)return found;if(performance.now()-start>1400)return null;
   }
  }
  return null;
 }
 const parts=search(0,groups[0].credits,0,new Set(),[]);
 if(!parts)return {message:'현재 학점 상한·캠퍼스에서 식별된 전공 요건을 모두 채우는 조합 미확인. 세부전공 선택과 대체·중복 인정에 따라 달라집니다.'};
 const units=[...new Set(parts.map(r=>r.code))].reduce((n,c)=>n+courseUnits(c),0);
 return {parts,message:'AI가 원문에서 식별한 전공 요건을 채우는 분반 조합 · '+units+'학점. '+(earned==null?'누적학점 미확인.':'진행 중 과목 통과 시 예상 총 '+(earned+units)+'학점.')+' 공통교양·전공 외 요건과 미확인 조건은 별도입니다.'};
}
function progressStatus(c){return personal?.progress?.includes(c)?'in progress':'completed'}
el('major').onchange=async()=>{
 await Promise.all([ready,programReady]);majorVersion++;reviewVersion++;focusBlock='';aiPriorities=null;comparison=null;blocked.clear();
 el('majorName').textContent=el('major').selectedOptions[0].textContent;
 if(el('major').value===cdsProgram){el('majorPanel').hidden=true;if(personal||el('history').value)changed()}
 else renderMajor();
};
async function connectionStatus(){
 const config=await (await fetch('/api/config')).json();
 el('aiStatus').textContent='이 Mac에서 분석 · '+config.model;
 if(config.mobile){
  const host=el('phoneLink');host.replaceChildren();add(host,'p','같은 Wi-Fi에서 휴대폰 카메라로 열기');const img=document.createElement('img');img.src='/api/phone-qr';img.alt='휴대폰 연결 QR 코드';host.append(img);link(host,'휴대폰용 연결 주소',config.mobile);
  const send=add(host,'button','현재 추천 계획을 휴대폰에서 보기');
  send.onclick=async()=>{
   const program=el('majorName').textContent,lines=[program];
   if(lastPlan){
    lines.push('졸업 예상 · '+endName(lastPlan.end));
    lastPlan.terms.forEach((t,i)=>{lines.push('',term(i)+' · '+t.campus+' · '+t.load+'학점');for(const item of t.items){
     if(!i)for(const r of item.parts)lines.push(label(r)+' · '+r.instructor+' · '+times(r));
     else lines.push(item.codes.join(' + ')+' · '+item.credits+'학점');
    }});
   }else if(!el('majorPanel').hidden){
    for(const card of el('majorResults').querySelectorAll('article.card'))lines.push(card.querySelector('strong')?.textContent+' · '+card.querySelector('div')?.textContent);
   }
   if(lines.length<2){el('aiStatus').textContent='먼저 추천 시간표를 생성하세요.';return}
   try{await postJson('phone-view',{text:lines.join('\n'),scenarios:lastPlan?scheduleScenarios:null,crns:(lastPlan?.picks??majorPicks).map(r=>r.crn),registered:Boolean(lastPlan?.terms[0]?.registeredAudit)});el('aiStatus').textContent='30분 동안 QR로 현재 계획을 열 수 있습니다.'}
   catch(err){el('aiStatus').textContent=err.message}
  };
 }else if(!config.local){
  const result=await (await fetch('/api/phone-view')).json();
  if(result.view){const panel=document.createElement('section');add(panel,'h2','Mac에서 보낸 추천 계획');await ready;const crns=new Set(result.crns??[]);if(result.scenarios)showScheduleComparison(add(panel,'div',''),result.scenarios);else renderTimetable(add(panel,'div',''),degreeData.sections.filter(r=>crns.has(r.crn)),result.registered?'등록 시간표':'추천 시간표');const text=add(panel,'div',result.view);text.style.whiteSpace='pre-wrap';document.querySelector('main>div').prepend(panel)}
 }

}
connectionStatus().catch(()=>el('aiStatus').textContent='AI 연결 상태를 읽지 못했습니다.');
function searchFinalTerm(plan,s,history,cap){
 const done=new Set([...history].filter(c=>!personal?.progress?.includes(c))),progress=new Set([...history].filter(c=>!done.has(c)));
 const running=[...new Set([...progress,...(personal?.ongoingRepeats??[])])];
 const previous=Math.min(2,plan.earnedTerms.length+plan.pendingTerms.length);
 const needsStay=plan.korea&&previous<2;
 if(needsStay&&(previous===0||plan.terms[0]?.campus!=='Fairfax'))return {reason:'페어팩스 두 정규학기 요건과 전환 시점 때문에 현재 경로는 이번 봄에 완료할 수 없습니다.'};
 const base=plan.baseline,remaining=base.filter(r=>r.missing>0);
 const shortage=remaining.find(r=>r.id==='total'&&r.missing>cap);
 if(shortage)return {reason:'총학점만 '+shortage.missing+'학점 남아 '+cap+'학점 상한을 넘습니다.'};
 if(!remaining.length&&!needsStay)return {reason:'진행 중 과목을 이수하면 계산된 학점 요건이 충족됩니다.'};
 const campus=plan.terms[0]?.campus??s.campus;
 const options=registrationChoices(degreeData.sections,degreeData.links,{...s,campus},blocked,history);
 const audit=codes=>degreeAudit(done,[...running,...codes],personal?.earned??null,progress,plan.korea,previous);
 const candidates=[];
 for(const [key,groups] of options){
  const codes=key.split('|'),units=codes.reduce((n,c)=>n+courseUnits(c),0);
  if(!units||units>cap||codes.some(c=>dsCode(c)>=500||dsCode(c)<100||(personal?.attemptCounts?.[c]??0)>=3||progress.has(c)||running.includes(c)||done.has(c)&&(!transitionCourses.some(g=>g.includes(c))||satisfactory(c))||!canTake(c,history,base.find(r=>r.id==='total').amount,false,codes,new Set(running))))continue;
  if(codes.some(c=>/^(RECR|MLSC) /.test(c)||/internship|directed study|independent study|honors (seminar|thesis)|special topics/i.test(degreeData.records[c].title)))continue;
  candidates.push({codes,groups,units});
 }
 const extended=remaining.find(r=>r.id==='확장전공')?.missing??0;
 const upperNeeded=remaining.find(r=>r.id==='upper')?.missing??0;
 if(extended&&upperNeeded){
  const approved=new Set(buckets['확장전공'][1].split(','));
  const upperExtended=new Set(candidates.flatMap(o=>o.codes).filter(c=>upper(c)&&approved.has(c)&&!history.has(c)));
  const overlap=[...upperExtended].reduce((n,c)=>n+courseUnits(c),0);
  const minimum=upperNeeded+Math.max(0,extended-overlap);
  if(minimum>cap)return {reason:'상위과목 '+upperNeeded+'학점과 확장전공 '+extended+'학점이 남았습니다. 현재 자격·좌석을 확인한 후보의 중복 충족 가능분은 최대 '+Math.min(upperNeeded,extended,overlap)+'학점이어서 최소 '+minimum+'학점이 필요합니다. 대학원 수업 승인이나 별도 대체인정은 학교 확인 대상입니다.'};
 }
 const stop=performance.now()+2300;
 let best=remaining,visits=0;
 function visit(selected,used,parts,load,rows){
  if(performance.now()>stop||++visits>8000)return null;
  const missing=rows.filter(r=>r.missing>0);
  if(missing.length<best.length)best=missing;
  if(!missing.length&&(!needsStay||parts.some(r=>r.campus==='Fairfax'&&/on-campus|face.to.face|hybrid/i.test(r.method))))return {items:selected,load,campus};
  const room=cap-load;
  if(!room||rows.some(r=>r.id==='total'&&r.missing>room))return null;
  const moves=[];
  for(const candidate of candidates){
   if(performance.now()>stop)return null;
   if(candidate.units>room||candidate.codes.some(c=>used.has(c)))continue;
   if([...used,...candidate.codes].filter(c=>core.some(r=>r[0]===c)).length>s.count)continue;
   const next=audit([...used,...candidate.codes]),gains=next.map((r,i)=>Math.max(0,rows[i].missing-r.missing));
   const score=gains.reduce((n,g,i)=>n+g*(['total','residence','upper'].includes(rows[i].id)?1:6),0);
   if(score||needsStay&&!parts.length)moves.push({candidate,next,score,gains});
  }
  const focus=rows.map((r,i)=>({r,i,count:moves.filter(m=>m.gains[i]>0).length})).filter(x=>x.r.missing&&x.count).sort((a,b)=>a.count-b.count)[0];
  for(const move of moves.filter(m=>!focus||m.gains[focus.i]).sort((a,b)=>b.score-a.score)){
   const {candidate,next}=move;
   for(const group of candidate.groups){
    if(group.some(r=>parts.some(q=>collides(r,q))))continue;
    const item={code:candidate.codes[0],codes:candidate.codes,section:group[0],parts:group,credits:candidate.units,why:rows.filter((r,i)=>move.gains[i]).map(r=>r.label)};
    const found=visit([...selected,item],new Set([...used,...candidate.codes]),[...parts,...group],load+candidate.units,next);
    if(found)return found;if(performance.now()>stop)return null;
   }
  }
  return null;
 }
 const term=visit([],new Set(),[],0,base);
 return term?{term,state:audit(term.items.flatMap(i=>i.codes))}:{reason:'조회한 분반 조합에서 완료안을 확인하지 못했습니다. 검토할 요건 · '+best.map(r=>r.label).join(', ')+'. 대체인정·시간 미정·예약석 및 검색 범위에 따라 달라질 수 있습니다.'};
}
let finalWitness=null,lastSearchKey='',lastSearchMessage='';
function witnessKey(s,history){return JSON.stringify([s,[...history],personal,degreeData.asOf,[...blocked]])}
function applyWitness(plan,s,h){
 if(s.registered?.length)return plan;
 const key=witnessKey(s,h);
 const missingTotal=plan.baseline.find(r=>r.id==='total')?.missing??Infinity;
 if(personal&&plan.end>1&&missingTotal<=s.cap&&lastSearchKey!==key&&finalWitness?.key!==key){
  lastSearchKey=key;const result=searchFinalTerm(plan,s,h,s.cap);
  lastSearchMessage=result.term?'현재 학점 상한 안에서 한 학기 분반 조합을 찾았습니다.':result.reason;
  if(result.term)finalWitness={key,result};
 }
 if(finalWitness?.key!==key)return plan;
 const {term,state}=finalWitness.result;
 return {...plan,terms:[term],end:1,missing:[],picks:term.items.flatMap(i=>i.parts),state,fastEnd:1};
}
function showUpperExtended(output,plan,s,h){
 const ext=plan.baseline.find(r=>r.id==='확장전공');
 const upperRow=plan.baseline.find(r=>r.id==='upper');
 if(!ext?.missing||!upperRow?.missing)return;
 const campus=plan.terms[0]?.campus??s.campus;
 const options=registrationChoices(degreeData.sections,degreeData.links,{...s,campus},blocked,h);
 const group=add(output,'details','');group.open=true;
 add(group,'summary','확장전공과 상위과목을 함께 채우는 과목');
 const running=new Set(personal?.progress??[]);
 for(const c of buckets['확장전공'][1].split(',').filter(upper)){
  const rows=degreeData.sections.filter(r=>r.code===c&&campusOK(r,campus));
  const choices=[...options].filter(([key])=>key.split('|').includes(c));
  let status;
  if(running.has(c))status='현재 수강 중 · 통과 가정이 이미 반영됨';
  else if(h.has(c))status='이수이력에 이미 반영됨';
  else if(!rows.length)status='선택 캠퍼스·온라인 개설 분반 없음';
  else if(dsCode(c)>=500)status='대학원 과목 · 별도 수강 승인 확인';
  else if(!s.ignoreSeats&&!rows.some(available))status='신청 가능 잔여석 없음';
  else if(!choices.length)status='수업 방식·시간·분반 묶음 또는 마감 설정으로 제외';
  else if(!choices.some(([key])=>canTake(c,h,plan.baseline.find(r=>r.id==='total').amount,false,key.split('|'),running)))status='선수조건 또는 등록 제한 확인 필요';
  else status='조합 검토 가능 · 수강신청번호 '+[...new Set(choices.flatMap(([,groups])=>groups.flat().filter(r=>r.code===c).map(r=>r.crn)))].join(', ');
  add(group,'p',c+' · '+status);
 }
}
el('finishCheck').onclick=()=>{
 const plan=lastPlan;if(!plan)return;
 const output=el('finishResult'),s=settings(),h=parseHistory(el('history').value);
 output.replaceChildren();
 showUpperExtended(output,plan,s,h);
 if(plan.end<=1){add(output,'p',plan.end?'현재 추천 분반으로 이번 봄 학점 요건을 충족합니다.':'추가 학기가 필요하지 않습니다.');return}
 for(const cap of new Set([s.cap,Math.max(s.cap,18),Math.max(s.cap,21)])){
  const result=searchFinalTerm(plan,s,h,cap);
  if(!result.term){add(output,'p',cap+'학점 검사'+(cap>18?' (초과 수강 승인 가정)':'')+' · '+result.reason);continue}
  const apply=()=>{
   el('cap').value=String(cap);finalWitness={key:witnessKey(settings(),h),result};render();updateReviewsAfterChange();
   add(output,'p','이번 봄 완료 후보 · '+cap+'학점 상한에서 '+result.term.load+'학점 배치. 진행 중 과목 통과·학업 상태·개인별 등록 권한 확인 조건.');
  };
  if(cap===s.cap)apply();
  else{add(output,'p',result.term.load+'학점으로 한 학기 조합을 찾았습니다 · '+result.term.items.map(i=>i.codes.join('+')).join(', '));add(output,'button',cap+(cap>18?'학점 승인 가정으로 보기':'학점 상한으로 적용')).onclick=apply}
  break;
 }
};

window.receiveTranscript=async function(file,program){
 await programReady;
 const upload=el('file'),transfer=new DataTransfer();transfer.items.add(file);upload.files=transfer.files;
 if(!program){
  el('major').selectedIndex=-1;
  el('analysisState').textContent='전공을 하나로 판독하지 못했습니다. 위에서 전공을 선택하면 올린 성적표로 분석합니다.';
  el('major').addEventListener('change',()=>upload.dispatchEvent(new Event('change')),{once:true});return;
 }
 el('major').value=program;await el('major').onchange();upload.dispatchEvent(new Event('change'));
};
