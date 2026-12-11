import {inspectTranscript,standing} from './transcript-rules.mjs';
import {ask,model,readTranscriptText} from './browser-io.mjs';export {ask,model,readTranscriptText};
const object=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const string={type:'string'};
const array=items=>({type:'array',items});
const courseSchema=object({code:string,status:{enum:['passed','in_progress','unsuccessful','unclear']},evidence:string,hours:{type:['number','null']},grade:string,origin:{enum:['mason','transfer','unknown']},originEvidence:string});
const schema=object({courses:array(courseSchema),earnedCredits:{type:['number','null']},totalEvidence:string,gpa:{type:['number','null']},gpaEvidence:string});
const normalized=s=>s.toUpperCase().replace(/\s+/g,' ').trim();
const compact=s=>normalized(s).replace(/\s/g,'');
export async function analyzeTranscript(input){
 const text=await readTranscriptText(input);
 const inspected=inspectTranscript(text);
 const chunks=[];let current='';
 for(const line of text.split(/\r?\n/)){
  if(current.length>6000){chunks.push(current);current=''}
  current+=line+'\n';
 }
 if(current.trim())chunks.push(current);
 if(chunks.some(x=>x.length>16000))throw Error('과목별 줄 구분이 있는 성적표를 사용하세요.');
 const groups=new Map(), totals=new Set(),uncertain=new Set(),details={},gpas=new Set();
 for(const match of text.matchAll(/^\s*(?:overall|cumulative)\s+(?:earned\s+(?:credits|hours)|(?:credits|hours)\s+earned)\s*[:=]?\s*(\d{1,3}(?:\.\d+)?)\s*$/gim)){
  if(Number(match[1])<=300)totals.add(Number(match[1]));
 }
 const totalsTable=/^[ \t]*Earned Hrs\s+GPA Hrs\s+Points\s+GPA[ \t]*\n((?:[ \t]*TOTAL (?:INSTITUTION|TRANSFER)[ \t]+[\d. \t]+\n)+)[ \t]*OVERALL[ \t]+(\d+(?:\.\d+)?)[ \t]+[\d.]+[ \t]+[\d.]+[ \t]+(\d(?:\.\d+)?)[ \t]*$/im.exec(text.replace(/\r/g,''));
 if(totalsTable){
  totals.add(Number(totalsTable[2]));
  if(Number(totalsTable[3])<=4)gpas.add(Number(totalsTable[3]));
 }
 let fallback='';
 for(const match of text.matchAll(/^\s*(?:overall|cumulative)\s+GPA\s*[:=]?\s*(\d(?:\.\d+)?)\s*$/gim))if(Number(match[1])<=4)gpas.add(Number(match[1]));
 for(const chunk of chunks){
  let data;try{data=await ask('Extract ONLY real university transcript course attempts with course code, status, and a short exact verbatim excerpt containing the code and evidence for status. Do not treat W/F/I, excluded repeats, or courses in progress as passed. In progress is separate. Transfer credit counts only when applied to a named equivalent. If ambiguous use unclear. Use null for earnedCredits unless the exact cumulative OVERALL earned hours including transfer is explicitly identified; never use GPA hours, attempted, institution-only, or term totals. Copy exact supporting line including number as totalEvidence. Include earned course hours (in-progress: enrolled hours) and letter grade only when printed in the verbatim course line. origin is mason only with explicit institutional coursework context, transfer only under explicit transfer context; copy the exact section heading into originEvidence, else unknown. Give cumulative Mason institutional GPA only when printed, with exact gpaEvidence, else null.',{transcript:chunk},schema,60000);
   if(!Array.isArray(data?.courses)||data.courses.some(c=>!c||typeof c!=='object'))throw Error('로컬 AI 과목표 형식이 올바르지 않습니다.');
  }catch(error){
   if(![...inspected.attempts.values()].some(rows=>rows.some(r=>r.grade||r.status==='in_progress')))throw Error(error.message+' 확인 가능한 과목 행도 찾지 못했습니다. 같은 파일로 다시 시도할 수 있습니다.');
   fallback=error.message+' 성적표 원문에서 확인되는 성적과 수강 중 표시로 계산했습니다. 누락된 과목과 누적학점을 확인하세요.';break;
  }
  const source=compact(chunk);
  for(const c of data.courses){
   const m=/^([A-Z]{2,6})\s*(\d{3}[A-Z]?)$/.exec(String(c.code).trim().toUpperCase());if(!m)continue;
   const code=m[1]+' '+m[2],snippet=compact(String(c.evidence||''));
   if(!snippet.includes(compact(code))||!source.includes(snippet)){uncertain.add(code);continue}
   const literal=String(c.evidence||'');
   const rawGrade=String(c.grade||'').trim().toUpperCase();
   const printed=rawGrade&&literal.split(/[\s,;|]+/).includes(rawGrade);
   let status=c.status;
   if(printed)status=standing(rawGrade);
   if(status==='passed'&&!printed&&!/\b(?:passed|transfer credit awarded|credit awarded)\b/i.test(literal))status='unclear';
   if(/\bexcluded\b/i.test(literal))status='excluded_repeat';
   if(status==='passed'||status==='in_progress'){
    const h=c.hours;
    const hours=typeof h==='number'&&h>0&&h<=15&&[...literal.replace(/\b[A-Z]{2,6}\s*\d{3}[A-Z]?/ig,'').matchAll(/\b\d+(?:\.\d+)?\b/g)].some(m=>Number(m[0])===h)?h:null;
    const g=String(c.grade||'').trim().toUpperCase();
    const grade=literal.toUpperCase().split(/[\s,;|]+/).includes(g)?g:'';
    const origin=c.originEvidence&&source.includes(compact(c.originEvidence))?c.origin:'unknown';
    if(status==='passed'||!details[code])details[code]={hours,grade,origin};
   }
   if(!groups.has(code))groups.set(code,new Set());groups.get(code).add(status);
  }
  if(typeof data.gpa==='number'&&data.gpa>=0&&data.gpa<=4&&data.gpaEvidence&&source.includes(compact(data.gpaEvidence))&&data.gpaEvidence.match(/\d+(?:\.\d+)?/g)?.some(x=>Number(x)===data.gpa))gpas.add(data.gpa);
  const n=data.earnedCredits,ev=String(data.totalEvidence||'');
  if(n!==null&&Number.isFinite(n)&&n>=0&&n<=300&&source.includes(compact(ev))&&ev.match(/\d+(?:\.\d+)?/g)?.some(v=>Number(v)===n))totals.add(n);
 }
 const reasons={},attemptCounts={},ongoingRepeats=[];
 for(const [code,rows] of inspected.attempts){
  const active=rows.filter(r=>r.status!=='excluded_repeat');
  const graded=active.filter(r=>r.grade&&['passed','unsuccessful'].includes(r.status)&&!['W','WE','WM','AW','AU'].includes(r.grade));
  attemptCounts[code]=rows.filter(r=>r.origin!=='transfer'&&(graded.includes(r)||r.status==='excluded_repeat')).length;
  const chronology=r=>Number(r.term?.slice(0,4))*4+['spring','summer','fall'].indexOf(r.term?.slice(5));
  if(graded.length>1&&(graded.some(r=>!r.term||r.origin==='transfer')||new Set(graded.map(r=>r.term)).size!==graded.length)){
   groups.set(code,new Set(['unclear']));delete details[code];reasons[code]='재수강 시도별 학점 인정 여부 미확인';continue;
  }
  const last=graded.sort((a,b)=>chronology(a)-chronology(b)).at(-1);
  const pending=active.find(r=>r.status==='in_progress'&&(!last||!r.term||chronology(r)>=chronology(last)));
  if(last&&pending)ongoingRepeats.push(code);
  const row=last??pending??active.at(-1);
  if(!row){groups.set(code,new Set(['excluded_repeat']));delete details[code];continue}
  if(row.grade||row.status==='in_progress'){
   groups.set(code,new Set([row.status]));
   details[code]={...details[code],grade:row.grade,origin:row.origin==='unknown'?details[code]?.origin??'unknown':row.origin};
   if(row.hours!=null)details[code].hours=row.hours;
   reasons[code]=(graded.length>1?row.term+' 재수강 최종 성적 '+row.grade:row.grade)||'성적표에 수강 중으로 표시';
  }else if(!groups.has(code))groups.set(code,new Set(['unclear']));
 }
 const passed=[],progress=[],excluded=[];
 for(const [code,states] of groups){
  if(states.has('passed'))passed.push(code);
  else if(states.has('in_progress'))progress.push(code);
  else if(states.has('unclear'))uncertain.add(code);
  else excluded.push(code);
 }
 if(!groups.size)throw Error('이수 여부가 표시된 과목 행을 확인하지 못했습니다. 성적이 포함된 성적표를 선택하세요.');
 const lowerCoreWaiver=/^\s*(?:lower[- ]level Mason Core|Mason Core (?:Foundation and Exploration|lower[- ]level))\s*[:–-]?\s*(?:requirements?\s+)?waived\s*[.]?\s*$/im.test(text);
 return {passed,progress,excluded,details,reasons,attemptCounts,ongoingRepeats,semesters:inspected.semesters,koreaHistory:[...inspected.attempts.values()].flat().some(r=>r.campus==='Mason Korea'&&r.origin!=='transfer'),campus:inspected.campus,campusBasis:inspected.campusBasis,campusTerm:inspected.latestTerm,lowerCoreWaiver,gpa:gpas.size===1?[...gpas][0]:null,uncertain:[...uncertain].filter(c=>!passed.includes(c)&&!progress.includes(c)&&!excluded.includes(c)),earned:totals.size===1?[...totals][0]:null,model:fallback?null:model,fallback};
}
export async function analyzeReviews(input){
 const evidence=input.evidence;
 if(!Array.isArray(evidence)||evidence.length>100||evidence.some(x=>typeof x.crn!=='string'||!/^\d{5}$/.test(x.crn)))throw Error('분반 근거 형식 오류');
 if(!evidence.length)return {items:[]};
 const item=object({crn:string,adjustment:{type:'integer',minimum:-1,maximum:1},reason:string});
 const result=await ask('Compare supplied GMU sections as a neutral academic advisor. Respond in Korean. Each row has an all-course aggregate rating, sample size and optionally a same-course review summary. Return one item per CRN. Missing reviews are unknown, not negative. Base a small adjustment (-1,0,+1) ONLY on explicit same-course evidence of learning support or challenges; use zero without evidence. Do not invent, attribute preferences, or repeat transcript details. Give one concise reason per row. Other constraints are handled by a deterministic planner.',{sections:evidence},object({items:array(item)}));
 return {items:result.items.filter(x=>evidence.some(e=>e.crn===x.crn)&&[-1,0,1].includes(x.adjustment)).map(x=>({...x,adjustment:evidence.find(e=>e.crn===x.crn).sameCourse?x.adjustment:0,reason:String(x.reason).slice(0,300)}))};
}

export async function analyzeMajor(program,input){
 const codes=Object.keys(input.history??{}).slice(0,250);
 const available=new Set(input.offered??[]);
 const catalogCodes=new Set(program.blocks.flatMap(b=>b.rows.flatMap(r=>r.courses)));
 const shortlist=[...available].filter(c=>catalogCodes.has(c)).slice(0,300);
 const result=await ask('Analyze the selected 2023-24 GMU degree requirements and recorded coursework in Korean. Summarize remaining major requirements, including alternatives, concentrations, grades and missing evidence. Prioritize eligible spring courses. For a one-term feasibility test, identify remaining explicit major requirement groups, the minimum REMAINING credits in each and all acceptable course codes named in the catalog, including unavailable courses. For each group copy an exact supporting quote from a catalog row. List unresolved conditions separately. Never claim degree completion. Return up to 12 priorities.',{major:program.name,requirements:program.blocks,history:Object.fromEntries(codes.map(c=>[c,input.history[c]])),offered:shortlist,focus:input.focus},object({summary:string,priorities:array(object({code:string,quote:string,reason:string})),remaining:array(object({label:string,credits:{type:'number'},courses:array(string),quote:string})),unknown:array(string)}));
 const source=program.blocks.flatMap(b=>b.rows.map(r=>r.text)).join('\n');
 const remaining=[],unknown=[...result.unknown];
 for(const group of result.remaining){
  const matched=group.courses.filter(c=>catalogCodes.has(c));
  if(group.credits>0&&group.credits<=150&&matched.length&&group.quote&&source.includes(group.quote)){
   remaining.push({...group,courses:matched});
  }else unknown.push(group.label+' · 요건 원문 또는 학점 확인 필요');
 }
 return {summary:result.summary,remaining,unknown,priorities:result.priorities.filter(r=>shortlist.includes(r.code)&&r.quote&&source.includes(r.quote)).slice(0,12)};
}
