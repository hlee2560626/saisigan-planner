// The shared phone view contains only CRNs and projected terms.
let comparisonKey='',scheduleScenarios=null;
const comparisonViews=new WeakMap();
function compareSchedules(plan,settings,history){
 const key=witnessKey(settings,history)+JSON.stringify([plan.end,plan.picks.map(r=>r.crn),[...aiEvidence.keys()]]);
 if(comparisonKey===key)return scheduleScenarios;
 const holds=new Set(registeredRows.map(r=>r.crn));
 const offered=degreeData.sections.map(r=>holds.has(r.crn)?{...r,open:true,seats:Math.max(1,r.seats),cross:null}:r);
 function scenario(base){
  const rows=base.picks,ids=rows.map(r=>r.crn);
  const result={ids,end:Number.isFinite(base.end)?base.end:null,swaps:[]};
  const alternatives=registrationChoices(offered,degreeData.links,{...settings,campus:base.terms[0]?.campus?.split(' · ').find(c=>c!=='Online')??settings.campus},blocked,history);
  const linkedIds=new Map();
  for(const r of rows)for(const companions of degreeData.links[r.crn]??[]){
   if(companions.every(id=>ids.includes(id))){
    const bundle=new Set([r.crn,...companions]);for(const id of bundle)linkedIds.set(id,bundle);break;
   }
  }
  const isFairfax=parts=>parts.some(r=>r.campus==='Fairfax'&&/on-campus|face.to.face|hybrid/i.test(r.method));
  const endByPresence=new Map([[isFairfax(rows),result.end]]);
  const seen=new Set();
  for(const item of base.terms[0]?.items??[]){
   const original=new Set(item.parts.flatMap(r=>[...(linkedIds.get(r.crn)??[r.crn])]));
   const removed=rows.filter(r=>original.has(r.crn)),rest=rows.filter(r=>!original.has(r.crn));
   const codes=[...new Set(removed.map(r=>r.code))].sort().join('|');
   for(const [key,groups] of alternatives){
    if(key.split('|').sort().join('|')!==codes)continue;
    for(const group of groups){
     const to=group.map(r=>r.crn);
     if(to.every(id=>original.has(id))||group.some(r=>rest.some(other=>other.crn===r.crn||collides(r,other))))continue;
     const signature=[...original].sort().join('/')+'>'+to.slice().sort().join('/');
     if(seen.has(signature))continue;
     seen.add(signature);
     const edited=[...rest,...group],presence=isFairfax(edited);
     if(settings.korea&&!endByPresence.has(presence)){
      const revised=makeDegreePlan(history,{...settings,registered:edited},blocked);
      endByPresence.set(presence,Number.isFinite(revised.end)?revised.end:null);
     }
     result.swaps.push({from:[...original],to,end:settings.korea?endByPresence.get(presence):result.end});
    }
   }
  }
  return result;
 }
 const recommendedSettings={...settings,registered:[]};
 const recommended=registeredRows.length?applyWitness(makeDegreePlan(history,recommendedSettings,blocked),recommendedSettings,history):plan;
 scheduleScenarios={ignoreSeats:settings.ignoreSeats,recommended:scenario(recommended),registered:registeredRows.length?scenario(plan):null};
 comparisonKey=key;return scheduleScenarios;
}
function showScheduleComparison(host,data){
 const old=comparisonViews.get(host);
 const view=old?.data===data?old:{data,tab:old?.tab==='recommended'&&!!old.data.registered===!!data.registered?'recommended':data.registered?'registered':'recommended',selection:{}};
 comparisonViews.set(host,view);
 const byId=new Map(degreeData.sections.map(r=>[r.crn,r]));
 function paint(){
  host.replaceChildren();
  const tabs=add(host,'div','','nav nav-tabs');tabs.setAttribute('aria-label','봄 시간표 비교');
  for(const [id,title] of [['registered','내 등록 시간표'],['recommended','추천 시간표']]){
   const button=add(tabs,'button',title,'nav-link'+(id===view.tab?' active':''));
   button.disabled=!data[id];button.setAttribute('aria-pressed',String(view.tab===id));button.onclick=()=>{view.tab=id;paint();tabsFocus(id)};
  }
  const baseline=data[view.tab],index=view.selection[view.tab]??-1,swap=baseline.swaps[index];
  const ids=swap?[...baseline.ids.filter(id=>!swap.from.includes(id)),...swap.to]:baseline.ids;
  const rows=ids.map(id=>byId.get(id)).filter(Boolean);
  const controls=add(host,'div','','swap-controls');
  if(data.ignoreSeats)add(controls,'small','좌석 무관 추천 · 마감된 분반도 계획에 포함됩니다.');
  if(view.tab==='recommended'&&data.registered&&!data.ignoreSeats)add(controls,'small','추천안은 신청 가능한 분반으로 새로 구성합니다. 이미 확보한 자리는 등록안에서 확인하세요.');
  const field=add(controls,'label','분반 변경 미리보기');
  const select=add(field,'select','','form-select');add(select,'option','원래 분반').value='-1';
  const describe=keys=>keys.map(id=>{const r=byId.get(id);return r?r.code+' '+r.section:'CRN '+id}).join(' + ');
  baseline.swaps.forEach((opt,i)=>{
   const next=byId.get(opt.to.find(id=>!opt.from.includes(id)));
   add(select,'option',describe(opt.from)+' → '+describe(opt.to)+(next?' · '+times(next):'')).value=String(i);
  });
  select.value=String(index);select.disabled=!baseline.swaps.length;
  select.onchange=()=>{view.selection[view.tab]=Number(select.value);paint();host.querySelector('select').focus()};
  if(!baseline.swaps.length)add(controls,'small','현재 조건에서 시간 충돌 없이 바꿀 수 있는 같은 과목 분반이 없습니다.');
  const output=add(host,'div','','comparison-outcome');output.setAttribute('aria-live','polite');
  const end=swap?swap.end:baseline.end,display=n=>endName(n??Infinity);
  if(data.registered)add(output,'small','등록안 '+display(data.registered.end)+'  /  추천안 '+display(data.recommended.end));
  add(output,'strong','예상 졸업 · '+display(end));
  if(swap)add(output,'span',end===null||baseline.end===null?'기존 예상 '+display(baseline.end)+' → '+display(end):end===baseline.end?'분반 변경 후 같은 학기':Math.abs(end-baseline.end)+'학기 '+(end>baseline.end?'늦어짐':'앞당겨짐'));
  renderTimetable(add(host,'div',''),rows,(view.tab==='registered'?'등록 시간표':'추천 시간표')+(swap?' · 변경안':''));
  if(!rows.length)add(host,'small','표시할 분반이 없습니다.');
 }
 function tabsFocus(id){host.querySelectorAll('.nav-link')[id==='registered'?0:1].focus()}
 paint();
}

// Closing a held seat is a hypothetical edit. The registered CRNs stay intact.
function registeredClosure(host,plan,settings,history){
 const panel=add(host,'details',''),summary=add(panel,'summary','등록 분반 마감 시 졸업 시점 비교');
 const field=add(panel,'label','마감으로 가정할 과목'),pick=add(field,'select','','form-select');
 const registered=settings.registered,linked=new Map();
 for(const r of registered){
  const group=(degreeData.links[r.crn]??[]).find(ids=>ids.every(id=>registered.some(row=>row.crn===id)));
  if(group){const ids=[r.crn,...group];for(const id of ids)linked.set(id,ids)}
 }
 for(const r of registered)add(pick,'option',r.code+' '+r.section+' · '+r.crn).value=r.crn;
 const output=add(panel,'div','');output.setAttribute('aria-live','polite');
 const compare=()=>{
  output.replaceChildren();
  const lost=registered.find(r=>r.crn===pick.value);if(!lost)return;
  const ids=new Set(linked.get(lost.crn)??[lost.crn]);
  for(const r of registered)if(r.code===lost.code)ids.add(r.crn);
  const rest=registered.filter(r=>!ids.has(r.crn)),occupied=new Set(rest.map(r=>r.code));
  const blocks=new Set([...blocked,...ids]);
  const project=rows=>makeDegreePlan(history,{...settings,registered:rows,fixedSpring:true},blocks);
  const loss=project(rest);
  add(output,'p','등록 유지 '+endName(plan.end)+' → 대체 없이 제외 '+endName(loss.end));
  const missing=loss.terms[0].registeredAudit.filter(r=>r.missing);
  if(missing.length)add(output,'small','봄 이후 부족 · '+missing.map(r=>r.label+' '+r.missing).join(', '));
  const campus=plan.terms[0].campus.split(' · ').find(c=>c!=='Online')??settings.campus;
  const offerings=registrationChoices(degreeData.sections,degreeData.links,{...settings,campus},blocks,history);
  const originalCodes=new Set(registered.filter(r=>ids.has(r.crn)).map(r=>r.code));
  const earned=plan.baseline.find(r=>r.id==='total').amount,progress=new Set(personal?.progress??[]);
  const candidates=[];
  for(const [key,groups] of offerings){
   const codes=key.split('|');
   if(codes.some(c=>occupied.has(c)||history.has(c)||dsCode(c)>=500||!canTake(c,history,earned,false,codes,progress)))continue;
   const same=codes.every(c=>originalCodes.has(c))&&codes.length===originalCodes.size;
   const relevant=same||missing.some(r=>codes.some(c=>r.id===c||buckets[r.id]?.[1].split(',').includes(c)||r.id==='upper'&&dsCode(c)>=300));
   if(!relevant)continue;
   for(const parts of groups)if(!parts.some(r=>rest.some(o=>collides(o,r)))&&rest.concat(parts).reduce((v,r)=>v+r.hours,0)<=Math.max(settings.cap,plan.terms[0].load))candidates.push({parts,same});
  }
  candidates.sort((a,b)=>Number(b.same)-Number(a.same));
  if(!candidates.length){add(output,'p','현재 조건에서 추천 가능한 대체 분반이 없습니다.');return}
  const label=add(output,'label','초안에 넣을 대체 분반'),select=add(label,'select','','form-select');
  for(const [i,{parts}] of candidates.entries())add(select,'option',parts.map(r=>r.code+' '+r.section+' ('+r.crn+')').join(' + ')).value=String(i);
  const preview=add(output,'div','');
  function draw(){
   const rows=rest.concat(candidates[Number(select.value)].parts),updated=project(rows);
   preview.replaceChildren();add(preview,'strong','대체 후 예상 졸업 · '+endName(updated.end));
   renderTimetable(add(preview,'div',''),rows,'2027년 봄 변경 초안');
  }
  select.onchange=draw;draw();
 };
 panel.ontoggle=()=>{if(panel.open&&!output.childElementCount)compare()};
 pick.onchange=compare;
}
