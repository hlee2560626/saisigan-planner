import {catalogComparison} from './semester-catalog.mjs';
import {times} from './discovered-plan.mjs';
import {recognizedCredits} from './academic-history.mjs';

const sections=await (await fetch(new URL('./cau-sections.json',import.meta.url))).json();
const normalize=s=>s.normalize('NFKC').toUpperCase().replace(/[\s()·-]/g,'').replace(/컴퓨팅(?:적)?사고와(?:문제해결|인공지능리터러시)/,'컴퓨팅기초').replace(/중급재무회계I$/,'중급재무회계1').replace(/^경영전략캡스톤디자인$/,'경영전략');
const keys=new Map(sections.map(r=>[r.title,normalize(r.title)]));
function key(s){return keys.get(s)??normalize(s)}
const basic=['경영학원론','경제학원론','회계학원론','경영통계학','DEBATE IN BUSINESS'];
const required=['재무관리','조직행동론','마케팅','경영과학','경영정보시스템','중급재무회계(1)','경영전략','관리회계'];
const areas=['도전','융합','소통','신뢰','창의'];
const majorAreas={
 "재무관리": [
  "국제재무관리",
  "금융기관론",
  "기업재무론",
  "벤처투자론",
  "선물옵션시장론",
  "외환론",
  "재무관리",
  "증권시장론",
  "투자론"
 ],
 "인사·조직": [
  "경영조직론",
  "노사관계론",
  "인사관리",
  "임금관리",
  "조직행동론"
 ],
 "마케팅": [
  "국제마케팅관리",
  "마케팅",
  "마케팅전략",
  "마케팅조사론",
  "소비자행동론",
  "유통채널관리",
  "제품관리",
  "촉진관리"
 ],
 "경영과학·운영관리": [
  "경영과학",
  "공급사슬관리",
  "운영관리"
 ],
 "경영정보시스템": [
  "System분석및설계",
  "e-비지니스",
  "경영사례분석",
  "경영정보시스템",
  "스마트경영",
  "통합데이터관리"
 ],
 "전략·국제경영": [
  "경영전략",
  "국제경영전략",
  "국제경영학"
 ],
 "국제상거래": [
  "국제상사중재론",
  "국제상학",
  "국제운송론",
  "국제통상론",
  "무역결제론",
  "무역계약및관습론",
  "무역관계법",
  "무역학개론",
  "사이버무역론",
  "해상보험론"
 ],
 "회계(재무)": [
  "고급재무회계",
  "기업법",
  "세무회계",
  "세법개론",
  "소득세법",
  "어음수표법",
  "재무회계연습(1)",
  "재무회계연습(2)",
  "중급재무회계I",
  "중급재무회계II",
  "회계감사II",
  "회계정보론"
 ],
 "회계(관리)": [
  "고급관리회계",
  "관리회계",
  "원가회계"
 ]
};
const common=['글쓰기','한국사','창의와소통','ACT','Communication in English','컴퓨팅적사고와 인공지능리터러시'];
const marketing=/마케팅|제품관리|유통채널|소비자행동|광고|브랜드/;
const titles=new Map(sections.map(r=>[key(r.title),r]));
const codes=new Map(sections.map(r=>[r.code,r]));
const categories=/^(전공기초|전기|전공필수|전필|전공선택|전선|자유선택|일선|교양|공통교양|핵심교양|선택교양|전공)\s+/;
function records(text){
 const rows=new Map(),unclear=[];
 for(const line of text.split(/\r?\n/)){
  const m=line.trim().match(/^(.+?)\s+([0-9](?:\.\d+)?)\s*(?:학점\s*)?(A[+0-]?|B[+0-]?|C[+0-]?|D[+0-]?|F|P|S|U|NP|IP|W|수강중)(?:\s+[0-4]\.\d+)?$/i);
  if(!m){if(/\s(?:[ABCD][+0-]|F|IP)\s/.test(line))unclear.push(line.trim().slice(0,90));continue}
  let title=m[1].replace(/^(?:20\d{2}[-./년 ]+[12](?:학기)?\s+)/,'').trim();
  const core=title.match(/^핵심(?:교양)?\s*[-(·:]?\s*(도전|융합|소통융합|소통|신뢰|창의|토대기반|존재구축|실천)\)?\s+/);
  if(core)title=title.slice(core[0].length);
  const category=core?'핵심교양':title.match(categories)?.[1]??'';
  title=title.replace(categories,'');
  const code=title.match(/^([0-9]{5})(?:-\d+)?\s+/);
  if(code)title=title.slice(code[0].length);
  const known=(code&&codes.get(code[1]))||titles.get(key(title));
  if(code&&codes.has(code[1])&&key(known.title)!==key(title)){unclear.push(title+' (학수번호와 과목명 불일치)');continue}
  const grade=m[3].toUpperCase(),pending=['IP','수강중'].includes(grade);
  if(['F','W','U','NP'].includes(grade))continue;
  const row={grade,matchedCode:known?.code,title:known?.title??title,hours:Number(m[2]),category:category||known?.category||'',area:core?'핵심-'+core[1]:known?.area||category,pending};
  if(row.hours>0&&(!rows.has(key(row.title))||!pending))rows.set(key(row.title),row);
 }
 return {rows:[...rows.values()],unclear};
}
const has=(rows,name)=>rows.some(r=>key(r.title)===key(name));
const sum=(rows,test)=>rows.filter(test).reduce((n,r)=>n+r.hours,0);
const general=r=>/교양/.test(r.category)||common.some(n=>key(n)===key(r.title));
const base=r=>!/자유|일선/.test(r.category)&&basic.some(n=>key(n)===key(r.title));
const req=r=>!/자유|일선/.test(r.category)&&required.some(n=>key(n)===key(r.title));
function audit(rows,offset,cohort,doubleMajor=false){
 const result=[];
 const add=(name,amount,goal,unit='학점')=>result.push({name,amount,goal,unit,missing:Math.max(0,goal-amount)});
 add('전공기초',sum(rows,base),14);add('지정 전공필수',sum(rows,req),24);
 add('전공기초 지정 5과목',basic.filter(n=>rows.some(r=>base(r)&&key(r.title)===key(n))).length,5,'과목');
 add('전공필수 지정 8과목',required.filter(n=>rows.some(r=>req(r)&&key(r.title)===key(n))).length,8,'과목');
 add('전공 이수 합계 (전공필수 포함)',sum(rows,r=>req(r)||(!base(r)&&/^(전공|전선|전필)/.test(r.category))),doubleMajor?45:66);
 const designated=cohort===2015?common.filter(n=>!n.startsWith('컴퓨팅')):common;
 add('총 취득학점 (교양 최대 45)',offset+sum(rows,r=>!general(r))+Math.min(45,sum(rows,general)),132);
 for(const name of designated)add('공통교양 · '+(cohort<2022&&name.startsWith('컴퓨팅')?'컴퓨팅적사고와문제해결':name),Number(has(rows,name)),1,'과목');
 const core=rows.filter(r=>r.area?.includes('핵심'));
 if(cohort===2015){
  const fields=['토대기반','존재구축','소통융합','실천',...areas];
  add('핵심교양 서로 다른 영역',new Set(core.map(r=>fields.find(n=>r.area.endsWith(n))).filter(Boolean)).size,4,'영역');
 }else{
  for(const area of areas)add('핵심교양 · '+area,core.filter(r=>r.area.endsWith(area)).length,1,'과목');
 }
 add('핵심교양 합계',sum(core,()=>true),cohort===2015?12:15);
 if(cohort>=2016)add('CAU세미나',sum(rows,r=>key(r.title).includes('CAU세미나')),1);
 if(cohort>=2024)add('선택교양',rows.filter(r=>r.area?.includes('선택')&&general(r)).length,1,'과목');
 return result;
}
function prerequisites(row){
 const name=key(row.title);
 if(marketing.test(name)&&name!=='마케팅')return ['마케팅'];
 if([...majorAreas['재무관리'],...majorAreas['경영과학·운영관리']].some(n=>key(n)===name))return name==='투자론'?['경영통계학','재무관리']:['경영통계학'];
 if(!base(row)&&/회계/.test(name))return ['회계학원론'];
 
 return [];
}
const clashes=(a,b)=>a.meetings.some(x=>b.meetings.some(y=>x.start<y.end&&y.start<x.end&&x.days.some(d=>y.days.includes(d))));
function schedule(initial,offset,cohort,career,uncertain,doubleMajor){
 const rows=[...initial],starting=audit(rows,offset,cohort,doubleMajor),terms=[];
 const deficit=checks=>checks.reduce((n,r)=>n+r.missing,0);
 const commonPath={starting,track:{route:'cau'},pending:initial.filter(r=>r.pending).map(r=>r.title)};
 function finish(open){
  const checks=open?starting:audit(rows,offset,cohort,doubleMajor),missing=checks.filter(r=>r.missing),done=!open&&!missing.length&&!uncertain;
  return {...commonPath,missing,terms:open?[]:terms,end:done?terms.length:null,graduation:open?'좌석 미공개':done?(terms.at(-1)?.label??'현재')+' 학점 충족 예상':'졸업 시점 미확정',requiredMissing:required.filter(n=>!(open?initial:rows).some(r=>req(r)&&key(r.title)===key(n)))};
 }
 for(let i=1;i<9;i++){
  const semester=i===0?0:1+(i-1)%2,limit=i===0?6:19;
  const before=rows.slice(),selected=[];
  let load=0;
  const pool=sections.filter(r=>!(/2학년 이상/.test(r.remark)&&cohort===2026)&&r.semester===semester&&r.meetings.length&&r.hours>0&&prerequisites(r).every(n=>has(before,n)));
  while(load<limit){
   const current=deficit(audit(rows,offset,cohort,doubleMajor));if(!current)break;
   let best=null,bestScore=0;
   for(const r of pool){
    if(has(rows,r.title)||load+r.hours>limit||selected.some(s=>clashes(s,r)))continue;
    if(key(r.title)==='DEBATEINBUSINESS'&&cohort!==2026)continue;
    const gain=current-deficit(audit([...rows,r],offset,cohort,doubleMajor));if(gain<=0)continue;
    const score=gain+(career&&marketing.test(r.title)?8:0)+(base(r)?1:0);
    if(score>bestScore){best=r;bestScore=score}
   }
   if(!best)break;
   selected.push({...best,prereqs:prerequisites(best),seats:null,campus:'서울',displayTitle:best.title,crn:best.code+'-'+best.section});rows.push(best);load+=best.hours;
  }
  if(selected.length)terms.push({label:i===0?'2026 동계 계절학기':(2027+Math.floor((i-1)/2))+'년 '+semester+'학기',future:i>0,rows:selected,load});
  if(!deficit(audit(rows,offset,cohort,doubleMajor)))break;
 }
 return {ideal:finish(false),open:finish(true)};
}
export function cauBusinessCatalog(){
 const source='https://biz.cau.ac.kr/2016/sub06/sub06_01_view.php?bbsIdx=7534';
 const clock=value=>value.slice(0,2)+':'+value.slice(2);
 const rows=sections.filter(r=>r.semester===2).map(r=>({...r,year:2026,season:'2학기',url:source,when:r.meetings.map(m=>m.days.map(d=>'월화수목금토일'[d]).join('')+clock(m.start)+'-'+clock(m.end)).join('/'),seats:null}));
 return {year:2026,season:'2학기',at:'2026-12-01',source,rows,majorCount:rows.length};
}
export function nonstandardCauRecord(text){
 // Course titles can mention another track without declaring that track.
 return /^(?!.*\s[0-9](?:\.\d+)?\s*(?:학점\s*)?(?:[A-F][+0-]?|P|S|W|IP)(?:\s|$)).*(?:글로벌\s*금융전공|지식경영학부|편입학|복수전공\s*[:：]\s*[가-힣]+학)/m.test(text);
}
export function cauMajorRoute(text){
 const field=text.match(/^[ \t]*(?:복수\s*전공|이중\s*전공)(?:\s*여부)?[ \t]*[:：]?[ \t]*([^\r\n]*)/m);
 if(field){
  const value=field[1].trim();
  if(/^(없음|해당\s*없음|아니오|미이수|미신청|N)$/i.test(value))return 'single';
  if(/^(예|이수중|Y)$/i.test(value)||/[가-힣]+(?:학과|학부|전공)$/.test(value))return 'double';
 }
 if(/단일\s*(?:전공|심화)|전공심화\s*(?:과정|이수)/.test(text))return 'single';
 return null;
}
export function cauPlan(text,cohort,answers={}){
 const doubleMajor=answers.cauRoute==='double';

 if(!/(?:^|[^가-힣])경영\s*학부|경영학전공|Business Administration/i.test(text)||nonstandardCauRecord(text.replace(/^\s*(?:복수|이중)\s*전공[^\n]*$/gm,'')))throw Error('서울 경영학부 경영학전공 단일 심화 과정이 표시된 성적표를 선택하세요.');
 if(!cohort||cohort<2015||cohort>2026)throw Error('입학 연도 또는 학번을 확인할 수 있는 2015~2026학번 성적표를 선택하세요.');
 const {rows,unclear}=records(text);if(!rows.length&&!recognizedCredits(text).total)throw Error('과목명·학점·성적 행을 확인하지 못했습니다. 문자 선택이 가능한 성적증명서 PDF 또는 같은 내용의 TXT를 사용하세요.');
 const earned=Number(text.match(/(?:총\s*취득\s*학점|누적\s*취득\s*학점)\s*[:：]?\s*(\d+(?:\.\d+)?)/)?.[1]);
 const pools=recognizedCredits(text);
 for(const [category,hours] of [['전공',pools.major],['교양',pools.general]]){
  if(hours)rows.push({title:category+' 영역 인정학점',category,hours,pending:false});
 }
 const diff=Number.isFinite(earned)?earned-sum(rows,r=>!r.pending):0;
 if(diff)unclear.push('성적표 총계와 과목별 취득학점 차이 '+diff+'학점 (영역 미확인)');
 if(doubleMajor){
  unclear.push('제2전공의 학과별 요건 별도 확인');
  for(const r of rows)if(!r.matchedCode&&/^(전공|전선|전필)/.test(r.category)&&!basic.includes(r.title)&&!required.includes(r.title))r.category='소속 미확인';
 }
 const partial=unclear.length>0;
 const reviews=schedule(rows,Math.max(0,diff),cohort,false,partial,doubleMajor),marketingPlan=schedule(rows,Math.max(0,diff),cohort,true,partial,doubleMajor);
 const catalog={year:2026,season:'1학기',at:'2026-12-01',source:'https://biz.cau.ac.kr/2016/sub06/sub06_01_view.php?bbsIdx=7415',
  rows:sections.filter(r=>r.semester===1).map(r=>({...r,permitted:prerequisites(r).every(n=>has(rows,n))}))};
 const audits=new WeakMap();
 function amounts(items){if(!audits.has(items))audits.set(items,audit(items,Math.max(0,diff),cohort,doubleMajor));return audits.get(items)}
 const rules=reviews.ideal.starting.map((r,i)=>({...r,count:items=>amounts(items)[i].amount}));
 const catalogPlan=catalogComparison({catalog,rules,history:rows,flags:unclear,answers,times,creditLimit:19,verify:'졸업시험·영어 인증·평점·수강 자격'});
 catalogPlan.nextLabel='2027년 1학기 예상 시간표';
 catalogPlan.reasons=catalogPlan.selected.map(r=>{
  const before=amounts(rows),after=amounts([...rows,r]);
  const gains=after.filter((item,i)=>before[i].missing>item.missing);
  return {title:r.title,section:r.section,hours:r.hours,reason:(gains.find(item=>item.name==='전공기초'||item.name==='지정 전공필수')||gains.find(item=>!item.name.startsWith('총 취득학점'))||gains[0])?.name||'남은 학점'};
 });
 const courseMatches=rows.filter(r=>r.grade).map(r=>({title:r.title,hours:r.hours,grade:r.grade,code:r.matchedCode}));
 return {catalogPlan,courseMatches,school:'CAU',doubleMajor,major:'경영학부',cohort,unclear,at:'2026-12-01',checks:[cohort+'학번 · '+(doubleMajor?'경영학 주전공 및 타과 복수전공':'경영학 단일 심화')+' · 입학연도별 교양 이수기준 적용', '졸업시험·영어 인증·평점 2.0·대체인정은 학교 졸업사정에서 확인','정규학기는 2026년 동일 학기 분반을 이용한 예상 배치'],source:'경영학부 공식 수업시간표 · 잔여석 미공개',paths:reviews,variants:{reviews,marketing:marketingPlan},delta:null};
}
