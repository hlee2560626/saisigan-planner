import {recognizedCredits} from './academic-history.mjs';

const sections=await (await fetch(new URL('./hanseo-sections.json',import.meta.url))).json();
const majors=[...new Set(sections.map(r=>r.major).filter(Boolean))];
const normalize=s=>s.normalize('NFKC').replace(/\s/g,'').toUpperCase().replace('커뮤니케이션영어','ENGLISHLISTENINGANDSPEAKING').replace(/^(사고와글쓰기|사고와말하기)$/,'융합적$1').replace(/^프리즘디테일드림I$/,'진로탐색과사회진출전략');
const board=id=>'https://www.hanseo.ac.kr/boardCnts/view.do?boardID=298&boardSeq='+id+'&lev=0&m=040101&opType=N&page=1&s=hs&searchType=null&statusYN=W';
function meetings(slots){
 const ranges=[];
 for(const n of slots){
  const prev=ranges.at(-1);
  if(prev&&prev[1]===n&&Math.floor(prev[0]/100)===Math.floor(n/100))prev[1]++;
  else ranges.push([n,n+1]);
 }
 const clock=n=>String(9+Math.floor((n%100)/2)).padStart(2,'0')+(n%2?'30':'00');
 return ranges.map(([a,b])=>({days:[Math.floor(a/100)],start:clock(a),end:clock(b)}));
}
function parse(text,pool){
 const earned=new Map(),unclear=[];
 for(const line of text.split('\n')){
  const m=line.trim().match(/^(.*?)\s+([0-9](?:\.\d+)?)\s*(?:학점\s*)?(A[+0-]?|B[+0-]?|C[+0-]?|D[+0-]?|F|NP|W|S|P|IP|수강중)(?:\s+[0-4]\.\d+)?$/i);
  if(!m){if(/\s[ABCD][+0-](?:\s|$)/.test(line))unclear.push('판독 보류 · '+line.trim().slice(0,70));continue}
  if(['F','NP','W'].includes(m[3].toUpperCase()))continue;
  const fields=m[1].replace(/^(?:20\d{2}[-.년 ]+[12](?:학기)?\s+)/,'');
  const kind=fields.match(/^(전공필수|전공선택|전공|전필|전선|교양필수|교필|교양선택|교선|자유선택|일선)\s+/);
  const title=fields.slice(kind?.[0].length??0).replace(/^\d{7}\s+/,'').trim();
  const id=normalize(title),ref=pool.find(r=>normalize(r.title)===id);
  const category=kind?({'교선':'교양선택','교필':'교양필수'}[kind[1]]??kind[1]):ref?.category;
  if(!category)unclear.push(title+' 이수구분 미확인');
  const row={title,category:category??'',area:ref?.area??'',hours:+m[2],pending:/^(IP|수강중)$/i.test(m[3])};
  if(!earned.has(id)||!row.pending)earned.set(id,row);
 }
 if(!earned.size&&!recognizedCredits(text).total)throw Error('한서대 과목명·학점·성적이 보이는 성적표가 필요합니다.');
 return {rows:[...earned.values()],unclear};
}
export function hanseoPlan(text,cohort){
 const header=text.split('\n').filter(l=>!/부전공|복수전공|\s[ABCD][+0-]?$/.test(l)).join(' ');
 const matched=majors.filter(m=>normalize(header).includes(normalize(m)));
 if(matched.length!==1||/편입(?:학|생)|복수전공\s*[:：]\s*\S+학과/.test(text))throw Error('한서대 지원 학과의 주전공과 신입학 학번이 표시된 성적표를 확인하세요.');
 if(cohort<2023||cohort>2026||!cohort)throw Error('한서대는 2023~2026학번 신입학 단일전공 이수 기준을 제공합니다.');
 const major=matched[0],pool=sections.filter(r=>(!r.major||r.major===major)&&(!r.target||r.target.includes(major)||/^(전체|전학과|제한없음)$/.test(r.target)));
 const {rows,unclear}=parse(text,pool),initial=rows.slice();
 const pools=recognizedCredits(text);
 const printed=text.match(/(?:총|누적)\s*취득\s*학점\s*[:：]?\s*([\d.]+)/)?.[1];
 if(printed!==undefined&&Number(printed)!==pools.total+rows.filter(r=>!r.pending).reduce((a,r)=>a+r.hours,0))unclear.push('누적학점과 판독된 과목별 학점 합계가 다릅니다.');
 const designated=['English Listening and Speaking I','English Listening and Speaking II','융합적사고와글쓰기','융합적사고와말하기','진로탐색과사회진출전략','지역사회와봉사'];
 if(cohort>=2025)designated.push('대학생활세미나');
 if(cohort>=2026)designated.push('자기이해와진로설계');
 function audit(list){
  const sum=test=>list.reduce((n,r)=>n+(test(r)?r.hours:0),0);
  const check=(name,amount,goal,unit='학점')=>({name,amount,goal,unit,missing:Math.max(0,goal-amount)});
  const gen=cohort>=2025?33:31;
  const elective=list.filter(r=>r.category==='교양선택');
  return [check('총 취득학점',sum(()=>true)+pools.total,130),check('전공',sum(r=>/^전공|^전[필선]$/.test(r.category))+pools.major,65),check('교양 합계',sum(r=>r.category.startsWith('교양'))+pools.general,gen),check('교양선택',sum(r=>r.category==='교양선택'),20),check('교양선택 핵심역량',new Set(elective.map(r=>r.area?.match(/^[123]영역/)?.[0]).filter(Boolean)).size,3,'영역'),...designated.map(title=>check(title,Number(list.some(r=>normalize(r.title)===normalize(title)&&r.category==='교양필수')),1,'과목'))];
 }
 const registered=text.match(/(?:등록|이수)\s*학기(?:수)?\s*[:：]\s*(\d{1,2})/)?.[1];
 const starting=audit(rows),terms=[],seen=new Set(rows.map(r=>normalize(r.title)));
 const deficit=a=>a.reduce((n,r)=>n+r.missing,0);
 for(let i=0;i<13&&deficit(audit(rows));i++){
  const season=i===0?0:1+(i-1)%2,cap=i===0?6:18,used=new Set(),picked=[];
  let load=0;
  while(load<cap){
   const prev=deficit(audit(rows));let best,gain=0;
   for(const r of pool){
    if(r.term!==season||seen.has(normalize(r.title))||r.hours+load>cap||r.slots.some(s=>used.has(s)))continue;
    const score=prev-deficit(audit([...rows,r]));if(score>gain){gain=score;best=r}
   }
   if(!best)break;
   rows.push(best);seen.add(normalize(best.title));best.slots.forEach(s=>used.add(s));load+=best.hours;
   picked.push({...best,displayTitle:best.title,meetings:meetings(best.slots),campus:best.room,method:best.slots.length?'시간 지정':'비동기',prereqs:[],seats:null});
  }
  if(load)terms.push({label:i===0?'2026 동계 계절학기':(2027+Math.floor((i-1)/2))+'년 '+season+'학기',index:i+1,load,future:i>0,rows:picked});
 }
 const missing=audit(rows).filter(r=>r.missing),end=missing.length||unclear.length?null:terms.at(-1)?.index??0;
 const regularCount=end===null?null:Math.max(0,end-1);
 let graduation=end===null?'학점 충족 시점 미확정':(terms.at(-1)?.label??'현재')+' 학점 충족 예상';
 if(end!==null&&registered!==undefined){
  const remaining=Math.max(0,8-Number(registered));
  if(remaining>regularCount)graduation=(2027+Math.floor((remaining-1)/2))+'년 '+(1+(remaining-1)%2)+'학기 · 등록학기 기준 예상';
 }
 const base={track:{route:'hanseo'},starting,pending:initial.filter(r=>r.pending).map(r=>r.title)};
 const ideal={...base,missing,end,terms,graduation};
 return {school:'HANSEO',major,cohort,source:'한서대학교 교무처 공식 분반표',at:'2026-12-01',unclear,checks:[registered===undefined?'등록학기 미표기 · 학점 충족 시점만 표시':'등록 '+registered+'학기 · 정규 8학기 기준','외국어 인증 및 학과 졸업심사 별도','신입학 단일전공 기준 · 학과별 필수 실습·선수조건·졸업작품 및 사회봉사 30시간은 별도 확인','동계 최대 6학점, 정규학기 계획은 18학점 기준','정규학기는 2026년 개설 이력으로 예상'],sources:[['학번별 졸업이수학점','https://www.hanseo.ac.kr/sub/info.do?s=hs&m=040214&page=040214'],['동계 분반',board(130155)],['1학기 분반',board(128236)],['2학기 분반',board(129477)]],paths:{ideal,open:{...base,missing:starting.filter(r=>r.missing),end:null,terms:[],graduation:'좌석 미공개'}},delta:null};
}
