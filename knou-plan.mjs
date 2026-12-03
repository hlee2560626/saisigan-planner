import {recognizedCredits} from './academic-history.mjs';
import {careerMatch,earlierPlan} from './career-preference.mjs';

const catalog=await (await fetch(new URL('knou-offerings.json',import.meta.url))).json();
const compact=s=>s.normalize('NFKC').replace(/[\s·ㆍ‧・•]/g,'').toUpperCase();
const keys=['교양','전공','총 취득학점','등록학기'];
function readHistory(text,records){
 const earned=new Map(),pending=new Map(),unclear=[],semesters=new Set();
 const byTitle=new Map(records.map(r=>[compact(r.title),r]));
 let term=null;
 for(const line of text.split('\n')){
  const semester=line.match(/((?:19|20)\d{2})\s*(?:학년도|년도|년|[-.])\s*([12])\s*(?:학기|(?=\s))/);
  if(semester)term=semester[1]+'-'+semester[2];
  const grade=line.match(/(?:^|[\s|])([A-D][+0-]?|P|PASS|S|F|FAIL|U|W|IP|수강중|이수)(?=$|[\s|])/i);
  if(!grade)continue;
  const code=line.match(/(?:^|[^\d])(\d{5})(?!\d)/)?.[1];
  const words=compact(line);
  const matches=code?[]:[...byTitle].filter(([name])=>words.includes(name)).sort((a,b)=>b[0].length-a[0].length);
  const course=code?records.find(r=>r.code===code):matches[0]?.[1];
  const id=code??course?.code;
  if(!id){unclear.push(line.trim().slice(0,90));continue}
  if(term)semesters.add(term);
  const g=grade[1].toUpperCase();if(['F','FAIL','W','U'].includes(g))continue;
  const h=Number(line.slice(0,grade.index).match(/(?:^|[\s|])(\d(?:\.\d+)?)\s*(?:학점)?\s*$/)?.[1]??course?.hours);
  const kind=line.match(/교양|전공|일선|일반선택/)?.[0]??course?.kind;
  if(!h||!kind){unclear.push(id);continue}
  (['IP','수강중'].includes(g)?pending:earned).set(id,{kind,h});
 }
 for(const key of earned.keys())pending.delete(key);
 return {earned,pending,unclear,semesters};
}
function summary(text,label){
 const match=text.match(new RegExp('(?:^|[\\s|])(?:누적\\s*)?'+label+'\\s*[:：]\\s*(\\d+(?:\\.\\d+)?)','m'));
 return match?Number(match[1]):null;
}
export function knouPlan(text,cohort,preference){
 if(!cohort||cohort<2000||cohort>2026)throw Error('방송대는 2000~2026학번 기준을 지원합니다. 입학연도나 학번 표기를 확인해 주세요.');
 if(/프라임칼리지|대학원|(?:복수|연계)전공\s*[:：]\s*(?!없음|해당없음)[가-힣]+학과/.test(text))throw Error('방송대 일반 학부 단일전공 성적표를 지원합니다.');
 const header=text.split('\n').filter(l=>!/부전공|복수전공/.test(l)&&!/\b\d{5}\b/.test(l)).join(' ');
 const ms=Object.keys(catalog).filter(k=>compact(header).includes(compact(k)));
 if(ms.length!==1)throw Error('방송대 성적표에서 지원하는 주전공 한 곳을 확인해야 합니다. 지원 학과 목록을 확인해 주세요.');
 const major=ms[0],terms=catalog[major],all=Object.values(terms).flat(),h=readHistory(text,all);
 const transfer=text.match(/([23])\s*학년\s*편입|편입(?:학년)?\s*[:：]?\s*([23])\s*학년?/);
 if(!transfer&&/편입(?:학|생)|입학구분\s*[:：]?\s*편입/.test(text))throw Error('편입학년이 표시된 성적표가 필요합니다. 2학년·3학년 편입은 전공 및 등록학기 요건이 다릅니다.');
 const level=transfer?Number(transfer[1]??transfer[2]):1;
 const goals=[24,(cohort<2010?[0,51,51,63]:[0,51,60,69])[level],130,[0,8,6,4][level]];
 const counted=(set,i)=>[...set.values()].reduce((v,r)=>v+(i===2||r.kind===keys[i]?r.h:0),0);
 const reported=[summary(text,'교양(?:\\s*취득)?\\s*학점'),summary(text,'전공(?:\\s*취득)?\\s*학점'),summary(text,'(?:총|누적)\\s*취득\\s*학점')];
 if(!h.earned.size&&!h.pending.size&&!reported.every(n=>n!==null))throw Error('과목명 또는 과목코드와 성적을 읽을 수 없습니다. 성적 내역이 있는 파일을 확인해 주세요.');
 const registered=summary(text,'(?:등록\\s*(?:학기|횟수)|이수\\s*학기)(?:수)?');
 const pools=recognizedCredits(text),extra=[pools.general,pools.major,pools.total];
 const initial=reported.map((v,i)=>(v??(counted(h.earned,i)+extra[i]))+counted(h.pending,i));initial.push(registered??h.semesters.size);
 const checks=[(cohort<2010?'2009학번 이전':'2010학번 이후')+' 졸업요건','일반졸업 기준 · '+(level===1?'신입학':'편입 '+level+'학년'),'학기당 최대 18학점','2027년 이후 시간·담당교수 미확정','분반 시간이 없는 과목은 충돌 확인 전'];
 if(!transfer&&!/신입/.test(text))checks.push('입학구분 미표기 · 신입학 가정');
 if(registered===null)checks.push('등록학기는 성적표 학기 표기에서 집계');
 if(level>1&&reported.some(v=>v===null))checks.push('성적표에 분류별로 포함된 편입 인정학점만 반영');
 const starting=keys.map((name,i)=>({name,goal:goals[i],amount:initial[i],unit:i===3?'학기':'학점'}));
 const makePath=(verified,pref)=>{
  const amounts=[...initial],done=new Set([...h.earned.keys(),...h.pending.keys()]),plan=[];
  const missing=()=>starting.map((r,i)=>({...r,missing:Math.max(0,r.goal-amounts[i])})).filter(r=>r.missing);
  for(let n=0;n<16&&!verified&&missing().length;n++){
   const season=1+n%2,rows=[],slots=new Set(),label=(2027+Math.floor(n/2))+'년 '+season+'학기';
   const candidates=terms[season].filter(r=>!done.has(r.code));
   // General education courses listed by other departments can also earn general education credit.
   const added=new Set(candidates.map(r=>r.code));
   for(const t of Object.values(catalog))for(const r of t[season]){
    if(r.kind==='교양'&&!all.some(own=>own.code===r.code&&own.kind!=='교양')&&!added.has(r.code)&&!done.has(r.code)){added.add(r.code);candidates.push({...r,reference:null})}
   }
   let load=0;
   while(load<18&&candidates.length){
    const priority=r=>(amounts[1]<goals[1]&&r.kind==='전공'?8:0)+(amounts[0]<goals[0]&&r.kind==='교양'?6:0)+(amounts[2]<goals[2]?2:0)+(amounts[3]<goals[3]&&!load?1:0);
    candidates.sort((a,b)=>priority(b)-priority(a)||Number(careerMatch(b.title,pref))-Number(careerMatch(a.title,pref))||Number(!!b.reference)-Number(!!a.reference));
    const r=candidates.shift();if(!priority(r))break;
    const slot=r.reference&&r.reference.date+' '+r.reference.start;
    if(done.has(r.code)||load+r.hours>18||slot&&slots.has(slot))continue;
    if(slot)slots.add(slot);done.add(r.code);load+=r.hours;
    if(r.kind==='전공')amounts[1]+=r.hours;if(r.kind==='교양')amounts[0]+=r.hours;amounts[2]+=r.hours;
    rows.push({...r,section:'분반 미발표',prereqs:[],seats:null,campus:'한국방송통신대학교',meetings:[]});
   }
   if(load)amounts[3]++;
   plan.push({future:true,label,load,rows});if(!load&&n>0&&!plan[n-1].load)break;
  }
  const gaps=missing(),unverified=h.unclear.length||registered===null&&!h.semesters.size||!h.earned.size&&!h.pending.size||level>1&&reported.some(v=>v===null);
  const end=gaps.length||unverified?null:plan.length;
  return {track:{route:'knou'},estimatedTotal:reported[2]===null,pending:[...h.pending.keys()],starting,terms:plan,missing:gaps,end,graduation:end===null?(verified?'좌석 자료 미공개':'산정 보류'):end?(plan.at(-1).label+' 종료 후'):'추가 학기 없음'};
 };
 return {major,cohort,source:'방송대 교무처·지역대학',at:'2026-11-30',checks,unclear:h.unclear,paths:{ideal:earlierPlan(makePath(false,preference),makePath(false)),open:makePath(true)},delta:null};
}
