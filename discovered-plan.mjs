import {cohortEvidence} from './cohort-evidence.mjs';
import {planSnuSemester} from './snu-semester.mjs';
import {catalogFor,documentedRules,catalogComparison,creditRules,detailedAudit,profileAudit} from './semester-catalog.mjs';
import {getSnuFeed} from './snu-feed.mjs';
import {strategySections} from './snu-strategy-sections.mjs';
import {mergeSections,publishedSections} from './official-section-sheets.mjs';
import {snuBusiness} from './snu-business.mjs';
import {recognizedCredits} from './academic-history.mjs';
import {ask} from './transcript.mjs';

const directory=await (await fetch(new URL('korean-campuses.json',import.meta.url))).json();
const compact=s=>s.normalize('NFKC').replace(/\s+/g,'').toUpperCase();
const cache=new Map();
export function matchesOtherListedMajor(school,printed,aliases){
 const entries=directory.filter(row=>row.name===school);
 return entries.some(row=>row.majors.some(name=>!name.endsWith('대학')&&!aliases.includes(name)&&compact(printed)===compact(name)));
}
export function mentionsDifferentCampus(text,school){
 const body=compact(text);
 return directory.some(row=>row.base!==school&&row.name!==school&&body.includes(compact(row.base||row.name)));
}
export function identifyCampus(text,selected,cohort){
 const body=compact(text);
 const words=text.normalize('NFKC').toLowerCase().split(/[^a-z0-9가-힣]+/).join(' ');
 const hasName=name=>(' '+words+' ').includes(' '+name.toLowerCase()+' ');
 const present=directory.filter(r=>body.includes(compact(r.base||r.name))||
   ((r.parentNames?.some(hasName)||(r.name===selected&&!directory.some(other=>other!==r&&other.website===r.website&&other.parentNames?.some(hasName))))&&r.campusNames?.some(n=>body.includes(compact(n)))||r.name===selected&&r.parentNames?.some(hasName)));
 const candidates=present.filter(r=>!present.some(other=>other.base!==r.base&&other.base?.includes(r.base)));
 const schools=new Set(candidates.map(r=>r.base||r.name));
 if(!schools.size&&directory.some(r=>r.parentNames?.some(hasName)||r.campusNames?.some(n=>body.includes(compact(n)))))throw Error('성적표만으로 캠퍼스나 소속 대학을 구분하기 어렵습니다. 학교·전공 직접 선택에서 재학 중인 캠퍼스를 선택하세요. SUNY Korea는 Stony Brook과 FIT를 구분합니다.');
 if(schools.size!==1)throw Error('성적표 상단의 학교명을 하나로 확인할 수 없습니다. 학교·주전공·입학연도가 표시된 성적표를 사용하세요.');
 const preferred=candidates.find(r=>r.name===selected);
 if(selected&&selected!=='auto'&&!preferred)throw Error('선택한 대학과 성적표의 학교명이 다릅니다.');
 const variants=preferred?[preferred]:candidates;
 const majors=[...new Set(variants.flatMap(r=>r.majors))];
 const header=text.split('\n').filter(l=>/학과|학부|전공|^\s*(?:major|program(?: of study)?)\s*[:：]/i.test(l)&&!/복수전공|부전공|전공선택|전공필수|\bminor\b/i.test(l)).join(' ');
 const inHeader=majors.filter(n=>!(variants.some(r=>r.domain==='cau.ac.kr')&&n.endsWith('대학'))&&compact(header).includes(compact(n.replace(/\s*\(AAS\)$/,''))));
 const hits=inHeader.filter(n=>!inHeader.some(o=>o!==n&&compact(o).includes(compact(n))));
 if(!hits.length){
  const explicit=text.match(/(?:^|\n)\s*(?:주전공|소속학과|학과명?|전공명?)\s*[:：]\s*([가-힣A-Za-z·ㆍ]{2,35}(?:학과|학부|전공))\s*(?=\n|$)/u);
  if(explicit)hits.push(explicit[1]);
 }
 if(hits.length!==1||!cohort)throw Error('공식 기준을 찾으려면 성적표에 주전공과 입학연도 또는 학번이 표시되어야 합니다.');
 const withProgram=variants.filter(r=>r.majors.includes(hits[0]));
 const relevant=withProgram.length?withProgram:variants;
 const school=preferred??relevant[0];
 const domains=[...new Set(relevant.map(r=>r.domain||(r.website?new URL(r.website).hostname.replace(/^www\./,''):'')).filter(Boolean))];
 if(domains.length!==1||domains[0].split('.').length<2||['ac.kr','edu','or.kr','co.kr'].includes(domains[0]))throw Error('이 캠퍼스의 공식 홈페이지 주소를 하나로 확인하지 못했습니다.');
 const college=text.match(/(?:단과대학|소속학부|학부)\s*[:：]\s*([가-힣A-Za-z·]{2,25}(?:대학|학부))/)?.[1]??header.match(/(?:^|\s)([가-힣A-Za-z·]{2,20}(?:대학|학부))\s+[가-힣A-Za-z·]{2,30}(?:학과|전공)(?:\s|$)/)?.[1]??null;
 return {school:school.base||school.name,domain:domains[0],major:hits[0],cohort,college};
}
import {collect} from './saved-materials.mjs';export {collect};
const ruleSchema={type:'object',properties:{rules:{type:'array',items:{type:'object',properties:{source:{type:'integer'},group:{enum:['총학점','전공','교양','전공필수','교양필수']},credits:{type:'integer'},evidence:{type:'string'},scope:{type:'string'}},required:['source','group','credits','evidence','scope']}}},required:['rules']};
function appliesToYear(scope,cohort){
 const years=[...scope.matchAll(/(20\d{2})\s*(?:학년도|학번|년)?\s*(?:[~∼–-]\s*(20\d{2})|\s*(이후|부터|이전|까지))?/g)];
 return years.some(([,a,b,range])=>b?+a<=cohort&&cohort<=+b:range==='이후'||range==='부터'?cohort>=+a:range==='이전'||range==='까지'?cohort<=+a:+a===cohort);
}
export function tableRules(docs,p){
 const found=[];
 for(const d of docs){
  // A publication date or a graduation date alone does not establish the admission cohort.
  const scope=d.context.match(/(?:20\d{2}\s*(?:[~∼–-]\s*20\d{2})?\s*(?:학년도|학번|년)\s*(?:이후|이전|부터|까지)?\s*(?:신입학자|신입생|입학생|입학자|학번)|20\d{2}\s*학번)/)?.[0];
  if(!scope||!appliesToYear(scope,p.cohort)||/편입생 전용|대학원생/.test(d.context.slice(0,100)))continue;
  for(const table of d.tables??[]){
   const first=table.findIndex(row=>row.some(v=>/졸업학점|총이수학점|졸업소요학점/.test(compact(v))));
   if(first<0)continue;
   const labels=[];
   for(const row of table.slice(first,first+3)){
    if(row.some(v=>/^\s*\d+\s*(?:학점|이상|$)/.test(v)))break;
    row.forEach((v,i)=>{if(v.trim())labels[i]=compact(v)});
   }
   let applicable=false;
   for(const row of table.slice(first+1)){
    const member=compact(row[0]??'');
    if(!member||!(member.includes(compact(p.major))||p.college&&member.includes(compact(p.college))||/^(전학과|전체학과|공통|전체학부)$/.test(member)))continue;
    if(/편입|복수전공|부전공/.test(member))continue;
    applicable=true;
    const groupMap={'교양선택':'교양선택','전공선택':'전공선택','전공':'전공','전공학점':'전공','전공필수':'전공필수','교양필수':'교양필수','졸업학점':'총학점','총이수학점':'총학점','졸업소요학점':'총학점','교양학점':'교양'};
    for(let i=1;i<row.length;i++){
     const value=compact(row[i]);
     const n=value.match(/^(\d{1,3})(?:학점)?(?:이상)?$/)??value.match(/영역에서(\d{1,3})학점이상$/);
     const name=labels[i]==='소계'&&labels.slice(0,i).some(x=>x==='교양필수')?'교양':groupMap[labels[i]];
     if(!n||!name||+n[1]===0||+n[1]>220)continue;
     const evidence=scope+' · '+row[0]+' · '+labels[i]+' '+row[i];
     found.push({name,goal:+n[1],url:d.url,evidence});
     const areas=value.match(/^(\d+)개(?:핵심역량)?영역/);
     if(areas&&name==='교양선택')found.push({name:'교양선택 영역 수',goal:+areas[1],unit:'영역',url:d.url,evidence});
    }
   }
   if(applicable){
    const block=d.excerpt.match(/(?:※\s*)?(교양필수|전공필수)\s*과목\s*\(학점\)\s*[:：]?\s*[-•]?\s*([^※]{1,900})/);
    if(block){
     const list=block[2].split(/\n(?:학번|학부|구분)|대체과목|비고/)[0];
     for(const part of list.split(',')){
      const m=part.trim().match(/^[-•]?\s*([가-힣A-Za-zⅠⅡⅢⅣ0-9ㆍ·․\s]{2,65})\s*\((\d+)\)/);
      if(!m)continue;
      const names=m[1].trim().normalize('NFKC');
      const pair=names.match(/^(.*?)(I)\s*[·ㆍ.]+\s*(II)$/);
      for(const title of pair?[pair[1]+'I',pair[1]+'II']:[names]){
       found.push({name:block[1]+' · '+title,title,unit:'과목',goal:1,evidence:scope+' · '+block[1]+' · '+m[0],url:d.url});
      }
     }
    }
   }
  }
 }
 return unambiguous(found);
}
function unambiguous(rules){
 const map=new Map(),conflicts=new Set();
 for(const r of rules){if(map.has(r.name)&&map.get(r.name).goal!==r.goal)conflicts.add(r.name);map.set(r.name,r)}
 return [...map.values()].filter(r=>!conflicts.has(r.name));
}

async function verifiedRules(docs,p){
 const exact=p.historyRoute?[]:tableRules(docs,p);if(exact.some(r=>r.name==='총학점')&&exact.some(r=>r.name==='전공'))return exact;
 const selected=docs.filter(d=>appliesToYear(d.excerpt,p.cohort)||appliesToYear(d.context,p.cohort)).sort((a,b)=>Number(b.excerpt.includes(p.major))-Number(a.excerpt.includes(p.major))).slice(0,4);
 if(!selected.length)return exact;
 const sections=selected.map((d,i)=>({i,context:d.context,text:d.excerpt.slice(0,4300)}));
 const task=p.historyRoute?'입력한 학적변경('+p.historyRoute+') 학생에게 명시적으로 적용되는 현 전공 최소학점만 추출한다. scope에는 적용 연도와 해당 학적변경을 함께 입증하는 정확한 원문을 복사한다. 일반 신입생 기준은 제외한다. evidence는 해당 수치와 영역이 묶인 원문이다.':'학교 공식 문서에서 입력한 전공과 입학연도의 신입학 단일 주전공에 명시적으로 적용되는 최소 학점을 추출한다. 다른 학번, 편입, 부전공, 타 학과, 수강상한, 예시는 제외. evidence는 영역과 그 영역의 수치가 직접 연결된 원문 그대로, scope는 적용학번과 전공 또는 공통 적용을 입증하는 원문 그대로. 표의 연결이나 적용범위가 불분명하면 제외. 원문에 없는 수치 금지.';
 const answer=await ask(task,{major:p.major,cohort:p.cohort,documents:sections},ruleSchema,55000).catch(()=>({rules:[]}));
 const accepted=new Map(),conflicts=new Set();
 for(const r of answer.rules??[]){
  const doc=selected[r.source];if(!doc||!ruleSchema.properties.rules.items.properties.group.enum.includes(r.group)||!Number.isInteger(r.credits)||r.credits<=0||r.credits>220||!r.scope||!r.evidence)continue;
  const src=compact(doc.context+doc.excerpt),q=compact(r.evidence),scope=compact(r.scope);
  if(!src.includes(q)||!src.includes(scope)||q.length>380||!new RegExp('(?<![0-9])'+r.credits+'(?![0-9])').test(q))continue;
  if(!q.includes(r.group==='총학점'?'졸업':r.group)&&!(r.group==='총학점'&&/총.*학점/.test(q)))continue;
  if(p.historyRoute&&!p.historyRoute.split('·').every(k=>scope.includes(k)))continue;
  if(!appliesToYear(r.scope,p.cohort)||(!src.includes(compact(p.major))&&!/전학과|전체학과|모든학과/.test(scope)))continue;
  if(accepted.has(r.group)&&accepted.get(r.group).goal!==r.credits)conflicts.add(r.group);
  accepted.set(r.group,{name:r.group,goal:r.credits,evidence:r.evidence,url:doc.url});
 }
 return unambiguous([...exact,...accepted.values()].filter(r=>!conflicts.has(r.name)));
}
async function lookup(profile,uploadId){
 const id=JSON.stringify([profile,uploadId]),entry=cache.get(id);
 if(entry&&Date.now()<entry.until)return entry.promise;
 const promise=(async()=>{
  let data;
  try{data=await collect(profile)}catch(err){
   if(!publishedSections(profile.domain,profile.major).records.length)throw err;
   data={sections:[],sources:[],rules:[],note:'공식 졸업요건 검색 응답을 받지 못했습니다.'};
  }
  data.sections=mergeSections(profile.domain,profile.major,data.sections,data.withdrawn);
  let rules=[],note=data.note||'';
  try{rules=!profile.historyRoute&&data.handbook?.length?unambiguous(data.handbook):await verifiedRules(data.rules,profile)}catch{note='로컬 AI가 학번별 규정을 판독하지 못했습니다.'}
  return {...data,rules,note};
 })();
 if(cache.size>=50)cache.delete(cache.keys().next().value);
 cache.set(id,{until:Date.now()+15*60_000,promise});
 try{const data=await promise;if(!data.sections.length||!data.rules.length)cache.delete(id);return data}catch(e){cache.delete(id);throw e}
}
const courseKey=s=>compact(s).replace(/\((전공필수|전공선택|교양필수|교양선택|[123]영역)\)$/,'');
const category=s=>({'전기':'전공기초','전핵':'전공핵심','전심':'전공심화','교일':'일반교양','교공':'공통기초교양','교핵':'핵심교양','전선':'전공선택','전필':'전공필수','교선':'교양선택','교필':'교양필수'}[s]??s);
function countsToward(raw,name){
 const type=category(raw)||'';
 return type.startsWith(name)||(name==='전공'&&['핵심전공','심화전공'].includes(type));
}
function history(text){
 const rows=new Map(),flags=[];
 for(const line of text.split('\n')){
  const m=line.trim().match(/^(.*?)\s+([0-9](?:\.\d+)?)\s*(?:학점\s*)?([A-D][+0-]?|P|PASS|S|F|U|W|NP|IP|수강중)$/i);
  if(!m){if(/\s[ABCD][+0-](?:\s|$)/.test(line))flags.push('형식 미확인 과목 행');continue}
  if(/^(F|U|W|NP)$/i.test(m[3]))continue;
  const label=m[1].replace(/^(20\d\d[-.년 ]+[12](학기)?\s+)/,'');
  const kind=label.match(/^(핵심전공|심화전공|핵심교양[-·](?:도전|융합|소통|신뢰|창의)|교양핵심선택|공통교양|선택교양|전기|전핵|전심|교공|교핵|교일|일반교양|핵심교양|공통기초교양|전공핵심|전공심화|전공기초|효원핵심교양|효원균형교양|효원창의교양|일반선택|전공필수|전공선택|교양필수|교양선택|교양|전공|전필|전선|교필|교선|일선|자유선택)\s+/)?.[1]??'';
  const body=label.slice(kind.length).trim();
  const code=body.match(/^(?:\d{4}-\d{4}|[A-Z]*\d+\.[A-Z0-9]+|[A-Z]{0,6}\d{4,})(?=\s)/i)?.[0];
  const title=body.slice(code?.length||0).trim();
  const row={title,code,hours:+m[2],grade:m[3].toUpperCase(),category:category(kind),pending:/^(IP|수강중)$/i.test(m[3])};
  if(!rows.has(compact(title))||!row.pending)rows.set(compact(title),row);
 }
 const total=text.match(/(?:총|누적)\s*취득\s*학점\s*[:：]?\s*([0-9.]+)/)?.[1];
 if(total&&Number(total)!==recognizedCredits(text).total+[...rows.values()].filter(r=>!r.pending).reduce((a,r)=>a+r.hours,0))flags.push('누적 취득학점과 판독한 과목별 합계가 다릅니다.');
 if(/(?:복수|연계|이중)전공\s*[:：]\s*[가-힣]+(?:학과|학부)|편입(?:학|생)/.test(text))flags.push('편입 또는 다전공 인정 기준 별도 확인');
 if(!rows.size&&!recognizedCredits(text).total)throw Error('성적표에서 과목명·학점·성적을 확인하지 못했습니다. 텍스트를 선택할 수 있는 PDF 또는 TXT를 올려 주세요.');
 return {rows:[...rows.values()],flags};
}
export function times(raw){
 const s=raw.replace(/,\s*(?=[월화수목금토일])/g,'/').replace(/월\s*[~∼-]\s*금/g,'월화수목금').replace(/교시/g,'').replace(/\s/g,'');
 if(/^(비동기|cyber|asynchronous)$/i.test(s))return {meetings:[],slots:[]};
 const halfGroups=[...s.matchAll(/([월화수목금토일])([0-9]{1,2}[AB](?:,[0-9]{1,2}[AB])*)/g)];
 if(halfGroups.length&&halfGroups.map(m=>m[0]).join('')===s){
  const slots=[];
  for(const [,day,codes] of halfGroups)for(const part of codes.split(',')){
   const start=Number(part.slice(0,-1))+(part.endsWith('B')?0.5:0);
   slots.push(['월화수목금토일'.indexOf(day),'period',start,start+0.5]);
  }
  return {slots,meetings:[]};
 }
 const parts=[...s.matchAll(/([월화수목금토일]+)[:(]?([0-2]?\d:[0-5]\d)[~∼–-]([0-2]?\d:[0-5]\d)\)?|([월화수목금토일]+)[:(]?([0-9]+(?:[,~∼–-][0-9]+)*)\)?/g)];
 if(!parts.length||parts.map(m=>m[0]).join('')!==s.replace(/[;/]/g,''))return null;
 const slots=[],meetings=[];
 for(const [,days,start,end,pdays,periods] of parts){
  for(const char of days??pdays){
   const d='월화수목금토일'.indexOf(char);
   if(days){const a=start.replace(':','').padStart(4,'0'),b=end.replace(':','').padStart(4,'0');if(a>=b||b>'2400')return null;meetings.push({days:[d],start:a,end:b});slots.push([d,'clock',+a,+b])}
   else for(const pair of periods.split(',')){const [a,b=a]=pair.split(/[~∼–-]/).map(Number);if(a>b||b>30)return null;slots.push([d,'period',a,b+1])}
  }
 }
 return {meetings,slots};
}
export function makeDiscoveryPlan(profile,data,transcript,now=new Date(),answers={}){
 const snu=profile.domain==='snu.ac.kr'&&profile.major==='경영학과'?snuBusiness(profile,transcript,answers,now):null;
 if(snu)data={...data,rules:snu.rules,note:snu.year+'학번 졸업기준 · 서울대 경영대학 공식 학번별 표 적용'};
 const {rows,flags}=snu??history(transcript),initial=rows.slice(),terms=[],seen=new Set(rows.map(r=>courseKey(r.title)));
 for(const r of snu?.pending??[])seen.add(courseKey(r.title));
 const breadth=r=>r.area||r.title.match(/[1-9]영역/)?.[0];
 const areaCount=items=>new Set(items.filter(r=>category(r.category)==='교양선택').map(breadth).filter(Boolean)).size;
 const recorded=pattern=>{
  const value=transcript.match(pattern)?.[1];
  return value===undefined?null:Number(value);
 };
 const pools=recognizedCredits(transcript);
 const enrolled=recorded(/(?:등록학기|등록횟수)\s*[:：]?\s*(\d+)/);
 const gpa=recorded(/(?:누적|전체|총)?평점평균\s*[:：]?\s*([\d.]+)/);
 const chapel=recorded(/경건회\s*(?:이수|출석)\s*[:：]?\s*(\d+)/);
 const balance=recorded(/균형교양\s*이수영역\s*[:：]?\s*(\d+)/);
 const chapelTerms=new Set();
 for(const line of transcript.split('\n')){
  const m=line.match(/(20\d{2})[.년\s-]+([12])(?:학기)?\s+.*경건회\s+0(?:\.0+)?\s*(?:P|PASS|S)\s*$/i);
  if(m)chapelTerms.add(m[1]+'-'+m[2]);
 }
 let projectedSemesters=0;
 function progress(rule){
  if(rule.count)return rule.count(rows,projectedSemesters);
  if(rule.title)return Number(rows.some(r=>courseKey(r.title)===courseKey(rule.title)));
  if(rule.unit==='조건')return null;
  if(rule.unit==='학기')return enrolled===null?null:enrolled+projectedSemesters;
  if(rule.unit==='점')return gpa;
  if(rule.name==='경건회')return chapel??(chapelTerms.size||null);
  if(rule.name==='균형교양 영역 수')return balance;
  if(rule.unit==='영역')return areaCount(rows);
  return rows.reduce((n,r)=>n+(rule.name==='총학점'||countsToward(r.category,rule.name)?r.hours:0),rule.name==='총학점'?pools.total:rule.name==='전공'?pools.major:rule.name==='교양'?pools.general:0);
 }
 const audit=()=>data.rules.map(rule=>{
  const amount=progress(rule);
  const {count,...fields}=rule;
  return {...fields,unit:rule.unit??'학점',amount,missing:Math.max(0,rule.goal-(amount??0))};
 });
 const starting=audit(),month=now.getMonth()+1;
 const year=now.getFullYear(),first=month<=2?1:month<=6?2:month<=8?3:4;
 const termRank=(y,k)=>y*4+k;
 const seasonKey={'1학기':1,'하계':2,'여름':2,'2학기':3,'동계':4,'겨울':4,'동기':4,'하기':2};
 const unique=new Map(data.sections.map(r=>[[r.year,r.season,r.code,r.section,r.when].join('|'),r]));
 const candidates=[...unique.values()].map(r=>({...r,...(times(r.when)??{}),seasonKey:seasonKey[r.season]})).filter(r=>r.slots&&r.seasonKey);
 for(let i=0;i<32;i++){
  const rank=termRank(year,first)+i,season=(rank-1)%4+1,y=Math.floor((rank-1)/4);
  const actual=candidates.filter(r=>r.year===y&&r.seasonKey===season);
  const prior=candidates.filter(r=>r.seasonKey===season&&r.year<y&&r.year>=year-1);
  const last=Math.max(...prior.map(r=>r.year));
  if(!actual.length&&season%2===0&&!candidates.some(r=>r.seasonKey%2===1&&r.year>=year-1))continue;
  if(!actual.length&&data.handbook?.length&&!data.rules.some(r=>r.name==='전공'||r.name.startsWith('전공필수')))continue;
  const pool=actual.length?actual:prior.filter(r=>r.year===last);
  if(!pool.length)continue;
  const selected=[],slots=[];let load=0;
  const cap=season%2===0?6:18;
  const req=data.rules.find(r=>r.unit==='학기')?.goal;
  const limits=data.termLimits?.[0];
  const untilFinal=req-enrolled-projectedSemesters;
  const minimum=season%2===1&&enrolled&&limits?(untilFinal===1?limits.final:untilFinal===2?limits.previous:0):0;
  while(load<cap){
   const remaining=audit().filter(r=>r.missing);if(!remaining.length&&load>=minimum)break;
   let best,score=0;
   for(const r of pool){
    if(seen.has(courseKey(r.title))||load+r.hours>cap||r.slots.some(([d,k,a,b])=>slots.some(([od,ok,oa,ob])=>d===od&&(k!==ok||a<ob&&oa<b))))continue;
    const gain=snu?remaining.reduce((v,x)=>{const rule=data.rules.find(a=>a.name===x.name);const after=rule.count([...rows,r],projectedSemesters);return v+Math.min(x.missing,Math.max(0,after-(x.amount??0)))},0):remaining.reduce((v,x)=>v+(x.title?Number(courseKey(r.title)===courseKey(x.title)):x.unit==='영역'?Number(x.name!=='균형교양 영역 수'&&areaCount([...rows,r])>areaCount(rows)):x.name==='총학점'||countsToward(r.category,x.name)?Math.min(x.missing,r.hours):0),0);
    const value=gain+(r.hours>0&&load<minimum?0.01:0);
    if(value>score){score=value;best=r}
   }
   if(!best)break;
   rows.push(best);seen.add(courseKey(best.title));slots.push(...best.slots);load+=best.hours;
   selected.push({...best,seats:null,prereqs:[],displayTitle:best.title,method:best.when});
  }
  if(selected.length&&season%2===1){
   if(load>=minimum)projectedSemesters++;
   else flags.push(y+'년 정규학기 최소 신청학점 '+minimum+'학점 미충족');
  }
  if(selected.length)terms.push({label:y+'년 '+['','1학기','여름 계절학기','2학기','겨울 계절학기'][season],rows:selected,load,future:!actual.length});
  if(starting.length&&audit().every(r=>!r.missing))break;
 }
 let nextPlan;
 if(snu){
  const {target}=snu,label=target.year+'년 '+target.season;
  const sectionSet=candidates.filter(r=>r.year===target.year&&r.season===target.season);
  const confirmed=[],projected=initial.slice(),occupied=[];
  const key=r=>r.code||courseKey(r.title);
  for(const pending of snu.pending){
   if(!projected.some(r=>key(r)===key(pending)))projected.push({...pending,hours:Number(pending.hours)});
  }
  const beforeNext=projected.slice();
  const taken=new Set(projected.map(r=>courseKey(r.title)));
  let credits=0;
  const deficit=items=>data.rules.reduce((total,r)=>{const n=r.count(items,1);return total+(n===null?0:Math.max(0,r.goal-n))},0);
  while(credits<18){
   let pick,best=0;
   const before=deficit(projected);
   for(const r of sectionSet){
    if(taken.has(courseKey(r.title))||!r.hours||credits+r.hours>18||r.slots.some(([d,k,a,b])=>occupied.some(([day,kind,start,end])=>day===d&&(kind!==k||a<end&&start<b))))continue;
    const gain=before-deficit([...projected,r]);
    if(gain>best){pick=r;best=gain}
   }
   if(!pick)break;
   confirmed.push(pick);projected.push(pick);taken.add(courseKey(pick.title));credits+=pick.hours;occupied.push(...pick.slots);
  }
  const unmet=data.rules.map(r=>({name:r.name,amount:r.count(projected,1),goal:r.goal,unit:r.unit})).filter(r=>r.amount===null||r.amount<r.goal);
  nextPlan={...target,label,confirmed,unmet,pending:snu.pending.map(r=>r.title),available:sectionSet.length,eligible:!unmet.length&&!flags.length};
  if(data.snuFeed){
   const catalog=data.snuFeed.catalog;
   const blocked=Array.isArray(answers.closedSections)&&answers.closedTerm===catalog.year+catalog.season?answers.closedSections:[];
   const spec={...data.snuFeed,cohort:snu.year,history:beforeNext,rules:data.rules,flags,times,allowClosed:answers.seatMode==='ideal'};
   const basePlan=planSnuSemester(spec);
   const revised=blocked.length?planSnuSemester({...spec,blocked,preferred:basePlan.selected.map(r=>r.key)}):basePlan;
   const current=target.year===catalog.year&&target.season===catalog.season;
   nextPlan.catalogPlan={...revised,current,blocked,baseline:basePlan.selected,baselineEligible:basePlan.eligible};
   if(current){nextPlan.available=catalog.rows.length;nextPlan.confirmed=revised.selected;nextPlan.eligible=revised.eligible;nextPlan.unmet=revised.unmet.map(u=>{const rule=data.rules.find(r=>r.name===u.name);return {...u,amount:u.missing===null?null:rule.goal-u.missing,goal:rule.goal}})}
  }else if(!beforeNext.some(r=>r.code==='251.424'||courseKey(r.title)===courseKey('경영전략'))&&!sectionSet.some(r=>r.code==='251.424')){
   const other=confirmed.filter(r=>r.code!=='251.424'&&r.title!=='경영전략');
   const check=items=>data.rules.filter(r=>{const amount=r.count(items,1);return amount===null||amount<r.goal}).map(r=>r.name);
   const common=[...beforeNext,...other];
   nextPlan.strategyComparison={
    without:check(common),
    rows:strategySections.map(r=>{
     const conflict=times(r.when).slots.some(([d,k,a,b])=>other.some(o=>o.slots.some(([day,kind,start,end])=>day===d&&(kind!==k||a<end&&start<b))));
     const missing=check([...common,r]);
     return {...r,conflict,missing,eligible:!conflict&&!missing.length&&!flags.length&&other.reduce((n,c)=>n+c.hours,0)+r.hours<=18};
    })
   };
  }
 }
 const offerings=new Map();
 for(const r of candidates){
  const label=r.year+'년 '+r.season;
  offerings.set(label,(offerings.get(label)??0)+1);
 }
 const missing=audit().filter(r=>r.missing);
 const note=!starting.length?'학번에 맞는 졸업 기준 미확인':!candidates.length?'시간·학점·분반이 확인된 개설표 미확인':missing.length?'공개 자료로 배치하지 못한 학점 있음':'공개 자료에서 확인한 학점 기준만 충족';
 const base={track:{route:'discovery'},starting,confirmedOnly:Boolean(snu),pending:(snu?.pending??initial.filter(r=>r.pending)).map(r=>r.title)};
 const cited=[...(data.termLimits??[]).map(r=>['학기별 최소 신청학점',r.url]),...data.rules.map(r=>['학번별 이수 근거',r.url]),...terms.flatMap(t=>t.rows.map(r=>['분반 공지',r.url])),...data.sources.map(([kind,url])=>[kind==='rule'?'조회한 공식 학사자료':'조회한 공식 수업자료',url])];
 const urls=new Set(),sources=cited.filter(([,url])=>!urls.has(url)&&urls.add(url)).slice(0,10);
 return {snuDetails:snu?{...snu.supplementary,nextPlan}:undefined,school:'DISCOVERY',schoolName:profile.school,major:profile.major,cohort:profile.cohort,source:'학교 공식 홈페이지 자동 조회',at:now.toISOString(),checks:[note,data.note,...(data.termLimits??[]).map(r=>'최종학기 최소 '+r.final+'학점 · 직전학기 최소 '+r.previous+'학점'),'학기당 계획 상한 정규 18학점·계절 6학점','필수과목·선수과목·인증·등록학기 등 전체 규정 확인 전에는 졸업일 미확정'],unclear:[...new Set(flags)],sources,discovery:{ruleCount:starting.length,sectionCount:candidates.length,offerings:Object.fromEntries(offerings),notices:data.notices??[],creditSharing:data.creditSharing??[],samples:[...candidates].sort((a,b)=>b.year-a.year||b.seasonKey-a.seasonKey).slice(0,20),proof:starting.map(r=>r.evidence),note},paths:{ideal:{...base,terms,missing,end:null,graduation:snu?(nextPlan.eligible?nextPlan.label+' · 등록·통과 시 졸업요건 충족 예상':'졸업 시점 미확정'):starting.some(r=>r.name==='총학점')&&starting.some(r=>r.name==='전공'||r.name.startsWith('전공필수'))&&!missing.length&&!flags.length?(terms.at(-1)?.label??'현재')+' · 확인 요건 충족 예상':'졸업 시점 미확정'},open:{...base,terms:[],missing:starting.filter(r=>r.missing),end:null,graduation:nextPlan?.catalogPlan?.current&&!nextPlan.catalogPlan.allowClosed?(nextPlan.eligible?nextPlan.label+' · 등록·통과 시 졸업요건 충족 예상':'한 학기 충족 미확인'):'잔여석 미확인'}},delta:null};
}
export async function discoverPlan(text,selected,cohort,historyRoute,answers={}){
 const profile=identifyCampus(text,selected,cohort);const declared=text.match(/^\s*(?:전공이수구분|이수과정|이수경로)\s*[:：]\s*(심화전공|단일전공)\s*$/m);
 if(declared)profile.majorTrack='deep';if(historyRoute)profile.historyRoute=historyRoute;else if(/(?:복수|부|다중|교직)전공\s*[:：]\s*(?!없음|해당없음|미선택)[가-힣]{2,}/.test(text))profile.historyRoute='다전공';
 if(profile.domain==='snu.ac.kr'&&profile.major==='경영학과'&&snuBusiness(profile,text)){
  const data={sections:publishedSections(profile.domain,profile.major).records,sources:[],rules:[],snuFeed:await getSnuFeed()};
  return makeDiscoveryPlan(profile,data,text,new Date(),answers);
 }
 const parsed=history(text),known=documentedRules(profile);
 let catalog=await catalogFor(profile).catch(()=>null);
 const savedRules=known?{rules:known.rules,sections:[],sources:[['rule',known.rules[0].url]],note:known.verify}:null;
 const live=(!known||!catalog||catalog.refreshOnUpload)?await lookup(profile,answers?.uploadId).catch(()=>null):null;
 const data=savedRules?{...savedRules,sections:live?.sections||[],sources:[...savedRules.sources,...(live?.sources||[])]}:live||{rules:[],sections:[],sources:[],note:'학번별 공식 요건 조회 응답 미확인'};
 const latest=data.sections.filter(r=>/^[12]학기$/.test(r.season)&&r.when&&r.section&&r.code&&r.url).sort((a,b)=>b.year-a.year||b.season.localeCompare(a.season))[0];
 if(latest){
  const newer=!catalog||latest.year>catalog.year||latest.year===catalog.year&&latest.season>catalog.season;
  const queried=data.sections.filter(r=>r.departmentQuery&&r.year===latest.year&&r.season===latest.season);
  if(newer||catalog?.refreshOnUpload&&queried.length){
   const rows=queried.length?queried:data.sections.filter(r=>r.year===latest.year&&r.season===latest.season&&r.code&&r.section&&r.when&&r.url);
   catalog={year:latest.year,season:latest.season,source:rows[0].url,at:rows[0].asOf||'',rows,majorCount:rows.length,feedStatus:queried.length?'학교 편람에서 학과 조회':null};
  }
 }
 if(!catalog?.rows?.length&&profile.domain==='cau.ac.kr'&&['경영학부','경영학부(경영학전공)'].includes(profile.major)){
  const {cauBusinessCatalog}=await import('./cau-plan.mjs');
  catalog=cauBusinessCatalog();
 }
 if(catalog?.refreshOnUpload)catalog.feedStatus='공식 사이트에서 확보한 편람 · '+catalog.at+' 조회';

 const normalized=creditRules(data.rules);
 const res=makeDiscoveryPlan(profile,{...data,rules:data.rules.map(r=>normalized.find(v=>v.name===r.name)||r)},text);
 res.discovery.catalogCount=catalog?.rows.length||0;
 if(!catalog&&live?.access)res.discovery.access=live.access;
 res.discovery.majorCount=catalog?.majorCount;
 res.discovery.catalogTerm=catalog?catalog.year+'년 '+catalog.season:'';
 if(catalog){
  const rules=creditRules(data.rules);
  if(rules.length){
   const personal=cohortEvidence(profile,text,parsed.rows,catalog,answers.evidence);
   const evidence=known?.audit?profileAudit(known.audit,text,parsed.rows,catalog,rules,answers.evidence):personal;
   const detail=known?.details?await detailedAudit(known.details,text,parsed.rows,catalog):null;
   if(detail)rules.push(...detail.rules);
   const completed=new Set(parsed.rows.filter(r=>!r.pending).map(r=>courseKey(r.title)));
   catalog={...catalog,rows:catalog.rows.map(r=>{
    const prerequisite=(r.note||'').match(/선수과목\s*[:：]\s*(.+)$/);
    if(!prerequisite)return r;
    const titles=prerequisite[1].trim().split(/\s*[,·]\s*/);
    return titles.every(t=>completed.has(courseKey(t)))?r:{...r,permitted:false};
   })};
   res.catalogPlan=catalogComparison({catalog,history:parsed.rows,rules,flags:parsed.flags,answers,times,verify:evidence?.verify??detail?.verify??known?.verify??'공개 요건의 적용 범위·개인별 졸업인증'});
   const plan=res.catalogPlan;
   const assessment=(live?.assessment||[]).find(a=>!profile.historyRoute&&a.year===catalog.year&&a.season===catalog.season&&a.major===profile.major);
   if(assessment){
    const pass=parsed.rows.find(r=>!r.pending&&r.category.startsWith('전공')&&['A','A0','A+'].includes(r.grade)&&assessment.titles.includes(compact(r.title)));
    if(!personal&&pass&&!plan.unmet.length&&!parsed.flags.length)plan.conditionalGraduation=catalog.year+'년 '+catalog.season+' · 계획 과목 통과, 졸업논문제 합격 및 개인별 졸업심사 충족 시 졸업 가능';
    plan.thesisEvidence=pass?pass.title+' '+pass.grade+' · 성적증명서 제출 대상 성적 충족. 졸업논문제 합격은 학교 심사 후 확정됩니다.':'지정 과목의 A 성적 증빙 미확인. 학과 공지에서 다른 인정 경로와 제출 여부를 확인하세요.';
    res.sources.push(['학과 졸업논문제 증빙 안내',assessment.url]);
   }
   res.discovery.sectionCount=catalog.rows.length;
   res.discovery.offerings={[catalog.year+'년 '+catalog.season]:catalog.rows.length};
   res.paths.ideal.graduation='졸업 시점 미확정 · 최근 편람 대조';
   res.paths.open.graduation=plan.hasSeats?'최근 편람 여석 확인 · 다음 학기 미확정':'여석 미확인';
   res.sources.push(['공식 개설 분반',catalog.source]);
   if(evidence){
    plan.evidence=evidence.items.map(item=>item.plannedRule&&!item.ok&&!plan.unmet.some(r=>r.name===item.label)?{...item,ok:true,ask:false,source:'계획 과목 통과 조건'}:item);
    parsed.rows.filter(r=>r.pending).forEach(r=>res.checks.push(r.title+' 통과 가정'));
    const starting=rules.map(({name,goal,unit,count,url})=>({name,goal,unit,url,evidence:name+' '+goal+unit,amount:count(parsed.rows),missing:Math.max(0,goal-count(parsed.rows))}));
    for(const path of Object.values(res.paths)){path.starting=starting;path.missing=starting.filter(r=>r.missing);path.graduation='다음 학기 편람 공개 후 확정';}
    res.sources.push(...(personal?.sources??known.audit.sources));
    if(personal){
     const when=plan.eligible?catalog.year+"년 "+catalog.season+" 등록·통과 시 졸업 예상":"졸업 시점 미확정";
     plan.conditionalGraduation=when;
     if(plan.blocked.length)plan.conditionalGraduation="마감 전 "+(plan.baselineEligible?catalog.year+"년 "+catalog.season+" 졸업 예상":"졸업 시점 미확정")+" → 변경 후 "+when;
     res.paths[plan.allowClosed?"ideal":"open"].graduation=when;
    }
    res.checks=res.checks.filter(x=>x&&!/개설표 미확인|전체 규정 확인 전/.test(x));
   }
  }else{
   res.discovery.samples=catalog.rows.map(r=>({...r,year:catalog.year,season:catalog.season,when:r.when||'시간 미공개'}));
   res.sources.push(['공식 개설 분반',catalog.source]);
   res.checks.push('학번·전공에 적용되는 공식 졸업요건을 확인하지 못해 한 학기 계획 산정을 보류했습니다.');
  }
 }
 const offerings=catalog?.rows||data.sections;
 res.courseMatches=parsed.rows.map(row=>{
  const codes=new Set(offerings.filter(r=>r.title&&courseKey(r.title)===courseKey(row.title)&&(!row.code||row.code===r.code)).map(r=>r.code).filter(Boolean));
  return {title:row.title,hours:row.hours,grade:row.grade,code:codes.size===1?[...codes][0]:null};
 });
 const campus=directory.find(r=>r.name===profile.school&&r.scheduleGuide);
 if(campus)res.sources.push(['캠퍼스 공식 수강편람 안내',campus.scheduleGuide]);
 return res;
}
