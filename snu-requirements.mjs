// The application semester, not the date of analysis, determines certificate validity.
export function nextRegular(now){
 const month=now.getMonth()+1;
 const second=month>=3&&month<=8;
 const year=now.getFullYear()+Number(month>=9);
 return {year,season:second?'2학기':'1학기',start:year+(second?'-09-01':'-03-01')};
}
const oldAreas=['언어와 문학','문화와 예술','역사와 철학','정치와 경제','인간과 사회','자연과 기술','생명과 환경'];
const newAreas=['문화 해석과 상상','역사적 탐구와 철학적 사유','인간의 이해와 사회 분석','과학적 사고와 응용'];
const allAreas=[...oldAreas,...newAreas,'문학과 예술','사회와 이념','자연의 이해','체육실기','체육','외국어','제2외국어','베리타스 강좌 1','베리타스 강좌 2','베리타스 실천','영어강의'];
const compact=s=>s.replace(/\s/g,'');
export function annotate(rows){
 return rows.map(row=>{
  let title=row.title;
  const areas=[];
  for(const name of allAreas){
   const token=title.match(new RegExp('(?:^|\\s)(?:\\[('+name+')\\]|\\(('+name+')\\)|('+name+')(?=\\s))'));
   if(token){areas.push(name);title=title.replace(token[0],' ').trim()}
  }
  return {...row,title:title||row.title,areas};
 });
}
const dateOk=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const escaped=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
export function completeSnu({year,rows,text,answers,target,changed,add,rules}){
 const questions=[],areaNames=new Set();
 const line=label=>text.match(new RegExp('^'+escaped(label)+'\\s*[:：]\\s*(.+?)\\s*$','mi'))?.[1];
 const read=(key,label)=>line(label)??answers[key];
 function question(key,label,type,options){
  questions.push({key,label,type,options});
 }
 const general=r=>/^(교양|교필|교선)/.test(r.category);
 const inArea=(r,a)=>general(r)&&(a.includes(r.area)||r.areas?.some(x=>a.includes(x)));
 const areaChoices=[...(year>=2025?newAreas:year>=2014?oldAreas:['문학과 예술','역사와 철학','사회와 이념',...(year<=2008?['자연의 이해']:oldAreas.slice(5))]),'외국어','제2외국어','체육실기',...(year>=2025?allAreas.filter(n=>n.startsWith('베리타스')):[]),'기타'];
 const classifiable=rows.filter(r=>general(r)&&!r.areas?.length&&!/^(?:대학국어|대학\s*글쓰기|글쓰기의 기초|경영학을 위한 수학|통계학|컴퓨터의 개념 및 실습)/.test(r.title));
 for(const r of classifiable){
  const key='영역 · '+(r.code||r.title),area=read(key,key);
  if(areaChoices.includes(area))r.areas=[area];
 }
 function areaRule(name,goal,unit,areas,mode='credits'){
  areaNames.add(name);
  const count=list=>{
   const hit=list.filter(r=>inArea(r,areas));
   if(mode==='distinct')return areas.filter(a=>hit.some(r=>inArea(r,[a]))).length;
   return mode==='courses'?hit.length:hit.reduce((n,r)=>n+Number(r.hours),0);
  };
  const recorded=read(name,name);
  const amount=recorded!==undefined&&recorded!==''&&Number.isFinite(+recorded)&&+recorded>=0?+recorded:null;
  const unknown=classifiable.filter(r=>!r.areas?.length);
  if(unknown.length&&count(rows)<goal&&amount===null)for(const r of unknown){
   const key='영역 · '+(r.code||r.title);
   if(!questions.some(q=>q.key===key))question(key,r.title+' · 성적표의 교양영역','select',areaChoices);
  }
  add(name,goal,unit,items=>amount===null?count(items):Math.max(count(rows),amount)+count(items.slice(rows.length)));
 }
 const named=names=>add('교양 지정 · '+names.join(' / '),1,'과목',items=>Number(items.some(r=>general(r)&&names.some(n=>compact(n)===compact(r.title)))));
 if(year<=2018){
  if(year<=2013)named(['대학국어']);
  if(year>=2008&&year<=2013)named(['사회과학글쓰기','말하기']);
  if(year>=2014&&year<=2017)named(['글쓰기의 기초']);
  if(year>=2014)named(year===2018?['글쓰기의 기초','인문학글쓰기','사회과학글쓰기','과학과 기술 글쓰기']:['인문학글쓰기','사회과학글쓰기','과학과 기술 글쓰기','말하기와 토론','창의적 사고와 표현','논리와 비판적 사고']);
  named(['경영학을 위한 수학']);
  if(year<=2007||year===2018)named(['컴퓨터의 개념 및 실습']);
  if(year>=2008){named(['통계학']);named(['통계학실험'])}
 }
 if(year>=2018){
  const broad=year>=2025?'지성의 열쇠':'학문의 세계',areas=year>=2025?newAreas:oldAreas;
  areaRule(broad+' 이수영역',year>=2023&&year<2025?4:3,'영역',areas,'distinct');
  areaRule(broad+' 학점',year>=2025?9:12,'학점',areas);
  if(year>=2025)areaRule('베리타스',3,'학점',allAreas.filter(n=>n.startsWith('베리타스')));
  else areaRule('자연과 기술 또는 생명과 환경',3,'학점',oldAreas.slice(-2));
 }else{
  const groups=year>=2014?[oldAreas.slice(0,2),[oldAreas[2]],oldAreas.slice(3,5),oldAreas.slice(5)]:[['문학과 예술'],['역사와 철학'],['사회와 이념'],year<=2008?['자연의 이해']:oldAreas.slice(5)];
  for(const g of groups)areaRule(g.join(' / '),3,'학점',g);
 }
 areaRule('체육 이수',1,'과목',year>=2014&&year<=2017?['체육','체육실기']:['체육실기'],'courses');
 if(year>=2014){
  areaRule('외국어 교과목',2,'과목',['외국어','제2외국어'],'courses');
  areaRule('외국어 학점',year>=2021?6:4,'학점',['외국어','제2외국어']);
 }else if(year<=2007)areaRule('제2외국어',3,'학점',['제2외국어']);
 function decision(name,label){
  const val=read(name,label);
  if(!['충족','미충족'].includes(val))question(name,label,'select',['충족','미충족']);
  add(name,1,'조건',()=>val==='충족'?1:val==='미충족'?0:null);
 }
 if(year>=2008){
  const stat=items=>items.filter(r=>general(r)&&compact(r.title)==='통계학');
  const lab=items=>items.filter(r=>general(r)&&compact(r.title)==='통계학실험');
  const term=r=>r.year&&r.season?r.year+'-'+r.season[0]:r.term?.match(/(20\d{2})\D+([12])/)?.slice(1).join('-');
  const label='통계학·실험 동시 수강';
  const evaluation=items=>{
   const a=stat(items),b=lab(items);
   if(!a.length||!b.length)return 0;
   if(a.some(x=>term(x)&&b.some(y=>term(y)===term(x))))return 1;
   if(a.every(term)&&b.every(term))return 0;
   const val=read(label,label);
   return val==='충족'?1:val==='미충족'?0:null;
  };
  if(evaluation(rows)===null)question(label,label,'select',['충족','미충족']);
  add(label,1,'조건',evaluation);
 }
 const placement=Number(read('placement','입학 NEW TEPS')??NaN);
 if(year>=2014&&placement>=1&&placement<=600){
  if(placement<=525){
   const titles=placement<=(year>=2024?267:297)?['기초영어','대학영어1']:[placement<=386?'대학영어1':placement<=452?'대학영어2':'고급영어'];
   for(const title of titles)named([title]);
  }
 }else if(year>=2014&&!line('입학 영어 배치요건')&&!answers['입학 영어 배치요건']){
  question('placement','입학 당시 NEW TEPS 점수 (알고 있는 경우)','number');
  questions.at(-1).max=600;
  decision('입학 영어 배치요건','점수를 모르면 학교의 입학 영어 배치요건 판정');
 }else decision('입학 영어 배치요건','입학 영어 배치요건');
 if(year<=2017)decision('졸업논문·보고서 심사','졸업논문·보고서 심사');
 if(changed)decision('학적변동 인정내역 대조','학적변동 인정내역 대조');
 const generalTests={'TOEIC':[year<=2009?840:year<=2012?855:900,990],'NEW TEPS':[year<=2009?369:374,600],'TOEFL iBT (6점)':[5,6]};
 generalTests['TOEFL PBT']=[year<=2009?580:600,677];
 generalTests['TOEFL CBT']=[year<=2009?238:250,300];
 if(year>=2010)generalTests['TOEFL iBT (120점)']=[year<=2012?100:105,120];
 const exams=[['영어시험',generalTests]];
 if(year>=2015)for(const [name,part] of [['말하기','Speaking'],['쓰기','Writing']]){
  const types={['TOEIC '+part]:[160,200],['TEPS '+part]:[67,100],['TOEFL '+part+' (6점)']:[4,6],['TOEFL '+part+' (30점)']:[20,30]};
  if(part==='Speaking')types.OPIc=[5,7];
  exams.push([name,types]);
 }
 for(const [name,types] of exams){
  const records=[];
  for(const [test,[minimum,max]] of Object.entries(types)){
   const variants=[test];
   if(test.startsWith('TOEFL')&&test.endsWith('(6점)'))variants.push(test.replace(' (6점)','')+' 6점척도');
   const re=new RegExp('^\\s*(?:'+variants.map(escaped).join('|')+')'+'\\s*[:：]?\\s*(IM[123]|I[HL]|A[LMH]|[\\d.]+)(?:점)?(?:\\s+유효기간(?:\\s*종료일)?|\\s+만료일)?[ :：]*(\\d{4}[-./]\\d{2}[-./]\\d{2})?\\s*$','gmi');
   for(const match of text.matchAll(re))records.push({test,score:match[1],expiry:match[2]?.replace(/[./]/g,'-')});
  }
  const manual=answers['exam-'+name];
  if(manual&&Object.hasOwn(types,manual.test))records.push(manual);
  const results=records.map(r=>{
   const limits=types[r.test],score=r.test==='OPIc'?(['NL','IL','IM1','IM2','IM3','IH','AL','AM','AH'].indexOf(String(r.score).toUpperCase())>=4?6:0):Number(r.score);
   if(!r.score||!Number.isFinite(score)||score<limits[0]||score>limits[1])return 0;
   return dateOk(r.expiry)?Number(r.expiry>=target.start):null;
  });
  const value=results.includes(1)?1:!results.length||results.includes(null)?null:0;
  if(value!==1){question('exam-'+name,name+' 성적 및 유효기간 종료일','exam',Object.keys(types));questions.at(-1).known=manual??records[0]}
  add('졸업 영어 · '+name,1,'조건',()=>value,name+' 기준일 '+target.start+' 이후까지 유효 · '+Object.entries(types).map(([k,v])=>k+' '+(k==='OPIc'?'IM3':v[0])).join(' / '));
 }
 const waiveable=rules.filter(r=>areaNames.has(r.name)||r.name.startsWith('교양 지정')||r.name.startsWith('졸업 영어 ·')||r.name==='입학 영어 배치요건'||r.name==='통계학·실험 동시 수강'||r.name==='체육 이수'||r.name==='외국어 교과목'||r.name==='외국어 학점');
 for(const rule of waiveable){
  const approved=text.split(/\r?\n/).some(s=>/^면제\s*승인\s*[:：]/.test(s.trim())&&[rule.name,rule.name.replace(/^교양 지정 · /,'')].includes(s.trim().replace(/^면제\s*승인\s*[:：]\s*/,'')))||answers.waivers?.includes(rule.name);
  if(approved){rule.waived=true;rule.count=()=>rule.goal;rule.evidence+=' · 개별 승인 반영 (취득학점 가산 없음)'}
 }
 return {questions:questions.filter(q=>!waiveable.some(r=>r.evidence.includes('개별 승인')&&(r.name===q.key||r.name==='졸업 영어 · '+q.key.slice(5)))),waivable:waiveable.filter(r=>r.count(rows,0)!==r.goal||r.evidence.includes('개별 승인')).map(r=>r.name)};
}
