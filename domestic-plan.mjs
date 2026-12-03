import {careerMatch,earlierPlan} from './career-preference.mjs';

const {terms,rules}=await (await fetch(new URL('./koreatech-data.json',import.meta.url))).json();
const categories=['교양','기초수학·과학','직업능력개발 필수','직업능력개발 선택','전공필수','전공선택','총 취득학점'];
const requiredCS='CSE110 CSE111 CSE120 CSE121 CSE122 CSE123 CSE124 CSE130 CSE131 CSE132 CSE133 CSE136 CSE142 CCT015'.split(' ');
const names=['겨울 계절학기','1학기','2학기'];
const grade=/(?:^|[\s|,])([ABCD][+0-]?|F|P|S|U|W|IP|I|PASS|FAIL)(?=$|[\s|,])/gi;
const norm=s=>s.normalize('NFKC').replace(/\s/g,'').toUpperCase();
function meetings(slots){
 const ranges=[];for(const slot of [...new Set(slots)].sort((a,b)=>a-b)){
  const last=ranges.at(-1);if(last&&last[1]===slot&&Math.floor(last[0]/100)===Math.floor(slot/100))last[1]++;else ranges.push([slot,slot+1]);
 }
 const clock=n=>String(9+Math.floor(n%100/2)).padStart(2,'0')+(n%2?'30':'00');
 return ranges.map(([a,b])=>({days:[Math.floor(a/100)],start:clock(a),end:clock(b)}));
}
export function koreaTech(text,cohort,preference){
 if(cohort!==2023)throw Error('한국기술교육대학교는 2023학번 대학요람을 지원합니다. 성적표에서 해당 학번이나 입학연도를 확인할 수 있어야 합니다.');
 const profile=text.split(/\n/).filter(l=>/학부|학과|전공|학적|department|major/i.test(l)&&!/[A-Z]{3}\d{3}/.test(l)).join(' ');
 const majors=Object.keys(rules).filter(k=>norm(profile).includes(k));
 if(majors.length!==1||/(복수전공|부전공)\s*[:：]?\s*(?!없음|미신청|해당없음)([가-힣]{2,}학과)/.test(profile))throw Error('2023학번 컴퓨터공학부 또는 산업경영학부 융합경영·데이터경영 단일전공을 확인해야 합니다.');
 const major=majors[0],cs=major==='컴퓨터공학',catalog=rules[major],goals=cs?[25,28,10,4,42,34,150]:[28,18,10,4,44,27,140];
 const allowedMSC=cs?'수학적사고 미적분학 기초미적분학 물리적사고1 물리적사고2 물리실험 컴퓨팅사고 문제해결과프로그래밍 공학수학1 공학수학2 이산수학':'수학적사고 컴퓨팅사고 문제해결과프로그래밍 경영통계및실습 경영수학 '+(major==='융합경영'?'사회조사분석':'경영데이터베이스및실습');
 const allowed=new Set(allowedMSC.split(' ').map(norm));
 const category=code=>{
  const record=catalog[code];if(!record)return '';
  if(record[2]==='기초수학·과학'&&!allowed.has(norm(record[0]).replace('(PBL)','')))return '';
  if(record[2]==='직업능력개발 필수'&&!['HRD011','HRD020','HRD030','HRD140','HRD150'].includes(code))return '';
  return record[2];
 };
 const eligible=target=>target.trim().split(',').some(t=>/^(전체|[0-9학년 ]*)$/.test(t)||(cs?/컴부|컴공|컴퓨터/:/산경|산업경영|융합경영|데이터경영/).test(t));
 const completed=new Map(),pending=new Map(),unclear=[];
 for(const line of text.normalize('NFKC').split(/\r?\n/)){
  const code=line.match(/\b[A-Z]{2,4}\s?\d{3}\b/i)?.[0].replace(/ /g,'').toUpperCase();
  if(!code)continue;const g=[...line.matchAll(grade)].at(-1)?.[1].toUpperCase();
  if(['F','W','U','FAIL'].includes(g))continue;
  const hours=Number(line.match(/(?:^|[\s|])(\d(?:\.\d+)?)\s*(?:학점\s*)?(?=[ABCD][+0-]?\b|IP\b|[PSI]\b)/i)?.[1]??catalog[code]?.[1]);
  if(!g||!hours){unclear.push(code);continue}
  if(g==='IP'||g==='I')pending.set(code,hours);else completed.set(code,hours);
 }
 for(const code of completed.keys())pending.delete(code);
 if(!completed.size&&!pending.size)throw Error('과목코드·학점·성적이 있는 행을 읽지 못했습니다.');
 const total=text.match(/(?:누적\s*취득\s*학점|총\s*취득\s*학점)\s*[:：]?\s*(\d+(?:\.\d+)?)/);
 const sum=rows=>[...rows.values()].reduce((a,b)=>a+b,0);
 const known=new Map([...completed,...pending]);
 const initial=categories.map((key,i)=>i===6?(total?Number(total[1]):sum(completed))+sum(pending):[...known].reduce((v,[c,h])=>v+(category(c)===key?h:0),0));
 function plan(open,pref){
  const amounts=[...initial],taken=new Set(known.keys()),titles=new Set([...taken].map(c=>catalog[c]?.[0]).filter(Boolean).map(norm)),schedule=[];
  const missing=()=>categories.map((name,i)=>({name,missing:Math.max(0,goals[i]-amounts[i])})).filter(r=>r.missing);
  const required=()=>[...(cs?requiredCS:['IMA212','IMA635','IMA636','IMA637','CCT015']),'HRD011','HRD020','HRD030','HRD140','HRD150'].filter(code=>!taken.has(code));
  for(let i=0;i<13&&(missing().length||required().length);i++){
   const future=i>0,index=i===0?0:i%2===1?1:2;
   const candidates=terms[['winter','spring','fall'][index]].filter(r=>category(r.code)&&eligible(r.target)&&r.class_time.length&&!/외국인|계약학과|재직자/.test(r.target)&&+r.grades>0);
   const used=new Set(),rows=[];let load=0;
   while(!open||future){
    const score=r=>(required().includes(r.code)?10:0)+(amounts[categories.indexOf(catalog[r.code][2])]<goals[categories.indexOf(catalog[r.code][2])]?4:0)+(amounts[6]<goals[6]?1:0);
    const r=candidates.filter(r=>!taken.has(r.code)&&!titles.has(norm(r.name))&&!r.class_time.some(t=>used.has(t))&&load+(+r.grades)<=(future?18:3)&&score(r)>0).sort((a,b)=>score(b)-score(a)||Number(careerMatch(b.name,pref))-Number(careerMatch(a.name,pref))||a.id-b.id)[0];
    if(!r)break;
    taken.add(r.code);titles.add(norm(r.name));r.class_time.forEach(t=>used.add(t));const h=+r.grades;
    amounts[categories.indexOf(catalog[r.code][2])]+=h;amounts[6]+=h;load+=h;
    rows.push({code:r.code,title:r.name,hours:h,section:r.lecture_class+'분반',crn:r.id,instructor:r.professor,campus:'한국기술교육대학교',prereqs:[],seats:null,meetings:meetings(r.class_time)});
   }
   schedule.push({future,label:(2026+Math.ceil(i/2))+'년 '+names[index],load,rows});
   if(i>=2&&!load&&!schedule.at(-2).load)break;
  }
  const remaining=missing(),named=required(),finished=!remaining.length&&!named.length;
  return {track:{route:'koreatech'},end:finished?schedule.length:null,graduation:finished?(schedule.at(-1)?.label??'현재')+' · 학점 기준 예상':'산정 보류',terms:schedule,pending:[...pending.keys()],estimatedTotal:!total,starting:categories.map((name,i)=>({name,goal:goals[i],amount:initial[i],unit:'학점'})),missing:remaining,requiredMissing:named};
 }
 const best=open=>earlierPlan(plan(open,preference),plan(open));
 const ideal=best(false),open=best(true);
 return {major,cohort,paths:{ideal,open},delta:ideal.end!==null&&open.end!==null?open.end-ideal.end:null,unclear,at:'2026-11-30',source:'코인 개설 분반 저장본',checks:['단일전공·직업능력개발 부전공 기준','수강 대상·선수과목·지정 교양 및 졸업작품 등 세부 요건은 학과 확인 필요','미래 학기는 2026년 동학기 개설 이력 사용','분반 정원만 공개되어 겨울 잔여석은 미확인']};
}
