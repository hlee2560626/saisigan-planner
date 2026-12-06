import {parseHistoryRows,recognizedCredits,resolveSnuAttempts} from './academic-history.mjs';

import {annotate,completeSnu,nextRegular} from './snu-requirements.mjs';
const notice='https://cba.snu.ac.kr/newsroom/notice?bbsidx=26178&md=v';
const norm=s=>s.replace(/\s/g,'');
const coreGroups=[
 ['경영학과 나의 미래'],['경영을 위한 경제학','경제원론'],['회계원리','관리회계'],
 ['생산관리','생산서비스운영','경영과학'],['조직행위론','조직행동론','인사관리'],
 ['경영정보론'],['재무관리'],['마케팅관리'],['경영전략'],['졸업 세미나']
];
const isMajor=r=>/^(전공|전필|전선)/.test(r.category);
const required=r=>/^(전공필수|전필)$/.test(r.category);
const elective=r=>/^(전공선택|전선)$/.test(r.category);
const sum=(rows,filter)=>rows.filter(filter).reduce((n,r)=>n+r.hours,0);
export function snuBusiness(profile,text,answers={},now=new Date()){
 const changed=/편입|전과/.test(profile.historyRoute||'');
 const changeYear=Number(text.match(/(?:학적변동|편입|전과)(?:연도|일자)\s*[:：]\s*(20\d{2})/)?.[1]);
 if(changed&&!changeYear&&profile.cohort<=2018)throw Error('적용할 서울대 경영학과 졸업기준을 찾으려면 직접 입력에서 편입·전과한 연도를 입력하세요.');
 if(changeYear&&changeYear<profile.cohort)throw Error('편입·전과 연도가 입학연도보다 빠릅니다. 두 연도를 확인하세요.');
 const year=changed&&changeYear&&changeYear<=2018?changeYear-2:profile.cohort;
 if(year<2006||year>2026)return null;
 const multi=/(?:복수|연계|이중|다)전공\s*[:：]\s*(?!\s*(?:없음|해당\s*없음|미선택|아니오))\s*[가-힣]{2,}/.test(text)||/다전공\s*이수\s*[:：]\s*예/.test(text);
 const {rows:attempts,rest}=parseHistoryRows(text);
 if(!attempts.length&&!recognizedCredits(text).total)throw Error('과목명·학점·성적을 읽지 못했습니다. 직접 입력에서 과목 이력을 확인하세요.');
 const latest=resolveSnuAttempts(annotate(attempts)),pending=latest.filter(r=>r.grade==='IP');
 const rows=latest.filter(r=>!['F','U','NC','NP','IP','W'].includes(r.grade)).map(r=>({...r,hours:Number(r.hours)}));
 const value=re=>{const m=text.match(re);return m?Number(m[1]):null};
 const pools=recognizedCredits(text),rules=[];
 const add=(name,goal,unit,count,detail)=>rules.push({name,goal,unit,count,url:notice,evidence:year+'학번 적용 · '+(detail||name+' '+goal+unit)});
 const req=year>=2024?27:year>=2018||multi?30:36;
 const sel=multi?39-req:year<=2007?12:60-req;
 const modern=year>=2018;
 const groups=coreGroups.map(g=>g.slice());
 if(year<=2023)groups.push(['경영철학과 윤리']);
 const has=(r,names)=>names.some(n=>norm(n)===norm(r.title));
 const inGroup=(items,g)=>items.filter(r=>isMajor(r)&&has(r,g));
 const econPair=items=>['경제원론1','경제원론2'].every(n=>items.some(r=>norm(r.title)===n));
 const groupCredit=(items,g)=>Math.max(0,...inGroup(items,g).map(r=>r.hours));
 const legacyNames=['경영학원론','경영을 위한 경제학','경제원론','회계원리','경영과학','조직행위론','조직행동론','재무관리','인사관리','관리회계','생산관리','생산서비스운영','마케팅관리','경영정보론','경영전략'];
 const legacyRequired=r=>required(r)&&has(r,legacyNames);
 const reqCredits=items=>modern?groups.reduce((n,g)=>n+groupCredit(items,g),0):Math.min(req,sum(items,legacyRequired));
 const extras=items=>modern?groups.reduce((n,g)=>n+sum(inGroup(items,g),()=>true)-groupCredit(items,g),0):Math.max(0,sum(items,legacyRequired)-req);
 add('총학점',130,'학점',items=>sum(items,()=>true)+pools.total);
 add('교양',36,'학점',items=>sum(items,r=>/^(교양|교필|교선)/.test(r.category))+pools.general);
 if(year>2007||multi)add('전공',multi?39:60,'학점',items=>sum(items,isMajor)+pools.major);
 else add('심화전공 합계 원문 확인',1,'조건',()=>null,'2006~2007 기준표에 48학점과 60학점이 함께 기재됨');
 add('전공필수',req,'학점',reqCredits);
 add('전공선택',sel,'학점',items=>sum(items,r=>elective(r)&&(!modern||!groups.some(g=>has(r,g))))+extras(items));
 if(modern)for(const g of groups)add('필수 · '+g.join(' / '),1,'과목',items=>Number(inGroup(items,g).length>0||g===groups[1]&&econPair(items)));
 const semesters=value(/(?:등록학기|등록횟수)\s*[:：]\s*(\d+)/);
 add('등록횟수 6~16회',1,'조건',(_,extra)=>semesters===null?null:Number(semesters+extra>=6&&semesters+extra<=16));
 const reportedTotal=value(/총\s*취득학점\s*[:：]\s*([\d.]+)/);
 function calculatedGpa(majorOnly){
  if(changed||pools.total||reportedTotal!==sum(rows,()=>true)||rest.some(l=>/\s(?:[ABCD][+0-]?|F)(?:\s|$)/.test(l)))return null;
  if(majorOnly&&rows.some(r=>!r.category))return null;
  let credits=0,points=0;
  for(const r of latest){
   if(majorOnly&&!isMajor(r)||!/^([ABCD][+0-]?|F)$/.test(r.grade))continue;
   const base={A:4,B:3,C:2,D:1,F:0}[r.grade[0]],adjust={'+':3,'-':-3}[r.grade[1]]||0;
   credits+=Number(r.hours);points+=(base*10+adjust)*Number(r.hours);
  }
  return credits?Math.floor(points*10/credits)/100:null;
 }
 add('전체 평점평균',2,'점',()=>value(/^(?:(?:누적|전체|총)\s*)?평점평균\s*[:：]\s*([\d.]+)/m)??calculatedGpa(false));
 add('전공 평점평균',2,'점',()=>value(/^전공\s*평점평균\s*[:：]\s*([\d.]+)/m)??calculatedGpa(true));
 add('영어로 이수한 전공 강좌',changed||multi?3:5,'과목',items=>value(/^전공\s*영어강좌\s*(?:이수)?\s*[:：]\s*(\d+)/m)??(items.some(r=>isMajor(r)&&r.areas?.includes('영어강의'))?items.filter(r=>isMajor(r)&&r.areas?.includes('영어강의')).length:null));
 if(year>=2019){
  const general=r=>/^(교양|교필|교선)/.test(r.category);
  for(const names of [['대학 글쓰기 1'],['대학 글쓰기 2: 인문학글쓰기','대학 글쓰기 2: 사회과학글쓰기','대학 글쓰기 2: 과학기술글쓰기'],['경영학을 위한 수학'],['통계학'],['통계학실험'],['컴퓨터의 개념 및 실습']])
   add('교양 지정 · '+names[0]+(names.length>1?' 등 택1':''),1,'과목',items=>Number(items.some(r=>general(r)&&has(r,names))));
 }
 const target=nextRegular(now);
 const supplementary=completeSnu({year,rows:rows.slice(),text,answers,target,changed,add,rules});
 function supply(name,label,max,integer=true){
  const rule=rules.find(r=>r.name===name);
  if(rule.count(rows,0)!==null)return;
  const raw=answers[label],n=Number(raw);
  if(raw!==undefined&&raw!==''&&n>=0&&n<=max&&(!integer||Number.isInteger(n))){
   rule.count=name.startsWith('등록횟수')?(_,extra)=>Number(n+extra>=6&&n+extra<=16):()=>n;
  }else supplementary.questions.push({key:label,label,type:'number',max,step:integer?1:0.01});
 }
 supply('등록횟수 6~16회','등록학기',40);
 supply('전체 평점평균','전체 평점평균',4.3,false);
 supply('전공 평점평균','전공 평점평균',4.3,false);
 supply('영어로 이수한 전공 강좌','영어로 이수한 전공 강좌 수',100);
 const englishRule=rules.find(r=>r.name==='영어로 이수한 전공 강좌');
 const priorEnglish=englishRule.count(rows,0);
 const originalRows=new Set(rows);
 englishRule.count=items=>{
  const additional=items.filter(r=>!originalRows.has(r)&&isMajor(r)&&r.areas?.includes('영어강의')).length;
  return priorEnglish===null?(additional>=englishRule.goal?additional:null):priorEnglish+additional;
 };
 const flags=[];

 if(rest.some(l=>/\s(?:[ABCD][+0-]?|F|IP|U|NP|NC)(?:\s|$)/.test(l)))flags.push('판독되지 않은 성적 행이 있습니다.');
 if(rows.some(r=>!r.category))flags.push('이수구분이 없는 과목은 총학점에만 반영했습니다.');
 if(modern&&econPair(rows)&&!inGroup(rows,groups[1]).length)flags.push('경제원론 1·2로 필수 과목 요건 충족. 전공학점은 학교가 확정한 이수구분으로 대조하세요.');
 if(value(/총\s*취득학점\s*[:：]\s*([\d.]+)/)!==null&&value(/총\s*취득학점\s*[:：]\s*([\d.]+)/)!==sum(rows,()=>true)+pools.total)flags.push('학교 누계와 판독 학점이 달라 확인이 필요합니다.');
 return {rows,pending,flags,rules,year,supplementary,target};
}
