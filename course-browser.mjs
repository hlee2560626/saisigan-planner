import {backend} from './backend-client.mjs';const discoverCatalog=(domain,school)=>backend('catalog',{school});
import {publishedSections,mergeSections} from './official-section-sheets.mjs';
import {openings} from './kaist.mjs';
import {collect} from './discovered-plan.mjs';
import {ask} from './transcript.mjs';

const data=async name=>(await fetch(new URL(name+'.json',import.meta.url))).json();
const cache=new Map();
function remember(key,load,ttl=600000){
 const hit=cache.get(key);
 if(hit&&hit.until>Date.now())return hit.value;
 const value=Promise.resolve().then(load).catch(error=>{cache.delete(key);throw error});
 if(cache.size>=180)cache.delete(cache.keys().next().value);
 cache.set(key,{value,until:Date.now()+ttl});return value;
}
const officialBiz='https://biz.cau.ac.kr/2016/';
const otl='https://otl.kaist.ac.kr/api/';
const term=n=>n===1?'2026년 1학기':n===2?'2026년 2학기':'2026년 동계';
const section=(r,fields)=>({title:r.title,code:r.code,section:r.section,instructor:r.instructor,...fields});
const clean=s=>String(s??'').trim();
async function request(url,asText=false){
 const r=await fetch(url,{signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error('출처를 불러오지 못했습니다.');
 return asText?r.text():r.json();
}
export async function courseList({school,korea,refresh},directory,gmu){
 if(typeof school!=='string'||school.length>120)throw Error('학교를 다시 선택하세요.');
 return remember('list:'+school+':'+!!korea+':'+!!refresh,async()=>{
 let rows,scope,at,sources;
 if(school==='KAIST'){
  const snapshot=await openings();at=snapshot.at;scope=snapshot.live?'OTL 공개 분반':'OTL 저장본 · 일부 개설 분반';
  rows=snapshot.rows.map(r=>section(r,{id:r.id,section:r.class_no||r.class_title,major:r.department_name||r.code.split('.')[0],category:r.type,instructor:r.professors.map(p=>p.name).join(', '),seats:r.limit>0&&Number.isFinite(r.num_people)?Math.max(0,r.limit-r.num_people):null,term:r.year+'년 봄',source:'https://otl.kaist.ac.kr/',hasReview:r.review_total_weight>0.01}));
 }else if(school==='GMU'){
  scope=korea?'Mason Korea 및 온라인 분반':'GMU 전체 캠퍼스';at=gmu.asOf;
  rows=gmu.sections.filter(r=>!korea||['Mason Korea','Online'].includes(r.campus)).map(r=>section(r,{category:r.kind,major:r.code.split(' ')[0],seats:r.seats,campus:r.campus,term:'2027년 봄',source:'https://patriotweb.gmu.edu/'}));
 }else if(['CAU','중앙대학교','중앙대학교 · 제2캠퍼스'].includes(school)){
  const [catalog,seasonal,business,tracks]=await Promise.all([data('cau-campus-sections'),data('cau-seasonal'),data('cau-sections'),data('cau-business-tracks')]);
  at=catalog.at;scope='학부 1·2학기 영문 편람 및 하계·동계 공지 · 잔여석 미공개';
  const labels=new Map(),conflicts=new Set();
  for(const r of [...seasonal,...business]){
   if(labels.has(r.code)&&labels.get(r.code)!==r.title)conflicts.add(r.code);
   labels.set(r.code,r.title);
  }
  const categories={'Major':'전공','general education course':'교양','required major course':'전공필수','basic major course':'전공기초','elective course':'선택','elective major course':'전공선택'};
  const biz=new Map(business.filter(r=>r.semester).map(r=>[[term(r.semester),r.code,r.section].join('|'),r]));
  rows=[...seasonal,...catalog.rows.map(r=>{
   const b=r.campus==='서울'&&(r.major==='경영학'||/business administration/i.test(r.major))?biz.get([r.term,r.code||r.title,r.section].join('|')):null;
   const title=b?.title||(!conflicts.has(r.code)&&labels.get(r.code))||r.title;
   return {...r,title,originalTitle:r.title,instructor:b?.instructor||r.instructor,major:b?'경영학부':r.major,track:b?tracks[title]:undefined,category:b?.category||categories[r.category]||r.category,source:catalog.source};
  })];
  const order=['2026년 동계','2026년 2학기','2026년 하계','2026년 1학기'];
  rows.sort((a,b)=>order.indexOf(a.term)-order.indexOf(b.term));
  if(school==='중앙대학교 · 제2캠퍼스')rows=rows.filter(r=>r.campus==='다빈치');
 }else if(school==='KOREATECH'){
  scope='코인 개설 시간표 저장본';at='2026-11-30';
  rows=Object.entries((await data('koreatech-data')).terms).flatMap(([t,list])=>list.map(r=>section(r,{title:r.name,section:r.lecture_class,instructor:r.professor,major:r.department,years:/학년/.test(r.target)?[...r.target.matchAll(/[1-6](?=[,·\s학])/g)].map(m=>+m[0]):[],target:r.target,term:term({winter:0,spring:1,fall:2}[t]),source:'https://koreatech.in/timetable'})));
 }else if(school==='HANSEO'){
  scope='교무처 공개 분반표';at='2026-12-01';
  rows=(await data('hanseo-sections')).map(r=>section(r,{major:r.major,category:r.category,target:r.target,term:term(r.term),source:'https://www.hanseo.ac.kr/boardCnts/view.do?boardID=298&s=hs&boardSeq='+[130155,128236,129477][r.term]}));
 }else if(school==='KNOU'){
  scope='12개 학과 공식 개설 편성표';at='2026-11-30';
  rows=Object.entries(await data('knou-offerings')).flatMap(([major,terms])=>Object.entries(terms).flatMap(([t,list])=>list.map(r=>section(r,{major,category:r.kind,term:term(+t),source:'https://www.knou.ac.kr/bbs/knou/51/'+(+t===1?780002:805711)+'/artclView.do'}))));
 }else{
  const selected=directory.find(r=>r.name===school);
  const campus=selected&&{...selected,domain:selected.domain||selected.website?.match(/^https?:\/\/(?:[a-z0-9-]+\.)*?([a-z0-9-]+\.ac\.kr)(?:[/:]|$)/i)?.[1]};
  if(!campus?.domain)return {scope:'연결된 공식 강좌 자료가 없습니다.',rows:[]};
  const year=new Date().getFullYear();
  const {records}=publishedSections(campus.domain);
  if(records.length&&!refresh&&records.some(r=>r.year>=year)){
   const rows=records.map(r=>section(r,{major:r.department,track:r.track,category:r.category,target:r.target,years:r.years,campus:r.campus,when:r.when,term:r.year+'년 '+r.season,source:r.url,asOf:r.asOf,correction:r.correction}));
   return {scope:'학교 공지 분반표 · 잔여석 미확인',canRefresh:true,rows};
  }
  const domains=await data('course-catalogs/index');
  const saved=domains.includes(campus.domain)?await data('course-catalogs/'+campus.domain):null;
  if(saved&&!refresh)return {rows:saved.rows,at:saved.at,scope:saved.partial?'학교 공개 자료에서 확인한 일부 분반':'공식 개설 편람 저장본 · 공지 당시 기준',canRefresh:true,checkAdditional:true};
  let latest;
  try{latest=await discoverCatalog(campus.domain,campus.base||campus.name)}catch{/* Preserve the last available official publication. */}
  if(saved||latest?.rows.length){
   const known=new Set((saved?.rows||[]).map(r=>r.term));
   const canonical=new Set((saved?.rows||[]).map(r=>r.source));
   const sectionKey=r=>[r.term,r.code||r.title,r.section,r.major,r.instructor,r.when].join('|');
   const listedRows=new Set((saved?.rows||[]).map(sectionKey));
   const additional=(latest?.rows||[]).filter(r=>!known.has(r.term)||(saved?.partial&&!canonical.has(r.source)&&!listedRows.has(sectionKey(r))));
   const refreshed=(latest?.rows||[]).filter(r=>canonical.has(r.source));
   const updatedSources=new Set(refreshed.map(r=>r.source));
   const savedRows=saved?.rows||[];
   const identity=r=>[r.source,r.term,r.code||r.title,r.major,r.section,r.when].join('|');
   const prior=new Map(savedRows.map(r=>[identity(r),r]));
   const notices=new Map(savedRows.map(r=>[r.source,r.notice]));
   const rows=[...additional,...savedRows.filter(r=>!updatedSources.has(r.source))];
   for(const r of refreshed){
    const old=prior.get(identity(r));
    rows.push({...r,notice:notices.get(r.source),campus:old?.campusSource?old.campus:r.campus,campusSource:old?.campusSource});
   }
   const listed=new Set(rows.map(r=>[r.term,r.code||r.title,r.section,r.major,r.campus].join('|')));
   for(const r of records){const term=r.year+'년 '+r.season;if(!listed.has([term,r.code,r.section,r.department,r.campus].join('|')))rows.push(section(r,{major:r.department,campus:r.campus,when:r.when,term,source:r.url}));}
   return {rows,updated:!!(additional.length||refreshed.length),at:refreshed.length?latest.at:saved?.at||latest.at,scope:saved?.partial?'학교 공개 자료에서 확인한 일부 분반':saved?(additional.length?'저장 편람 및 추가 학기 공식 자료':refreshed.length?'학교 공식 편람 재조회 · 공지 당시 기준':'공식 개설 편람 저장본 · 추가 학기 미확인'):'자동 검색한 공식 개설 자료 · 원문 게시 당시 기준',canRefresh:true};
  }
  sources=latest?.sources;
  let searchTerms=[];
  try{
   const suggestion=await ask('한국 대학의 공개 학부 개설 분반표를 찾는 학교별 한국어 검색어를 두 개 제안한다. URL이나 개설 사실을 만들지 않는다.',{school:campus.base||school,year},{type:'object',properties:{terms:{type:'array',items:{type:'string'}}},required:['terms']},3500);
   searchTerms=(Array.isArray(suggestion.terms)?suggestion.terms:[]).filter(s=>typeof s==='string'&&s.length<100).slice(0,2);
  }catch{/* The official timetable search also works without a running model. */}
  let found;
  try{found=await collect({school:campus.base||school,domain:campus.domain,major:'',cohort:year,browse:true,searchTerms})}catch(err){if(!records.length&&!latest)throw err;found={sections:[]}}
  scope=found.sections.length?'학교 공식 공지와 수집한 분반표':records.length?'새 공지 미확인 · 기존 공식 분반표':'공개 분반을 확인하지 못했습니다.';
  const distinct=mergeSections(campus.domain,'',found.sections,found.withdrawn);
  rows=distinct.map(r=>section(r,{major:r.department,category:r.category,target:r.target,seats:r.seats,years:r.years,when:r.when,asOf:r.asOf,track:r.track,campus:r.campus,correction:r.correction,description:r.description,term:r.year+'년 '+r.season,source:r.url}));
 }
 if(!rows.length)cache.delete('list:'+school+':'+!!korea+':'+!!refresh);
 return {scope,at,rows,sources,canRefresh:directory.some(r=>r.name===school)};
 });
}
function plain(s){return clean(s).replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim()}
function bizCourses(){
 const url=officialBiz+'sub02/sub02_02.php';
 return remember(url,async()=>{
  const html=await request(url,true),entries=new Map();
  for(const block of html.split(/<div class="tab_cont"[^>]*>/i).slice(1)){
   const track=plain(block.match(/<h4[^>]*>([\s\S]*?)<\/h4>/i)?.[1]).replace(/ 영역$/,'').replace(/&middot;/g,'·');
   for(const m of block.matchAll(/<dt>\s*<a name="([^"]+)"[^>]*>[\s\S]*?<\/a>\s*<?\/dt>\s*<dd>([\s\S]*?)<\/dd>/gi)){
    entries.set(m[1].replace(/\s/g,''),{track,text:plain(m[2])});
   }
  }
  return entries;
 });
}
async function providerDetail({school,id,instructor,code,title}){
 if(school==='KAIST'&&Number.isSafeInteger(id)&&id>0)return remember('otl:'+id,async()=>{
  const l=await request(otl+'lectures/'+id),url='https://otl.kaist.ac.kr/dictionary?course='+l.course;
  const [course,reviews]=await Promise.allSettled([request(otl+'courses/'+l.course),request(otl+'courses/'+l.course+'/reviews?limit=100')]);
  const ids=l.professors.map(p=>p.professor_id).sort().join(',');
  const list=(reviews.value||[]).filter(r=>!r.is_deleted&&r.course?.id===l.course&&ids&&r.lecture?.professors?.map(p=>p.professor_id).sort().join(',')===ids);
  const sample=list.filter(r=>Number.isInteger(r.speech)&&r.speech>=1&&r.speech<=5);
  const exact=sample.filter(r=>r.lecture.id===l.id);
  const older=sample.filter(r=>r.lecture.id!==l.id);
  const ratings=[];
  for(const [group,label] of [[exact,l.year+'년 해당 학기·분반·담당 교수진 일치'],[older,'동일 과목·교수진의 다른 개설 분반']]){
   if(group.length)ratings.push({name:'OTL 강의 전달력',score:group.reduce((sum,r)=>sum+r.speech,0)/group.length,max:5,count:group.length,exact:group===exact,scope:label+' · 공개 후기 최대 100건 중 일치 표본',url});
  }
  return {description:course.value?.summary,source:url,reviews:ratings,note:reviews.status==='rejected'?'OTL 후기 조회 실패':!sample.length?'조회한 OTL 후기에서 이 과목·교수 조합의 평가를 찾지 못했습니다.':''};
 });
 if(school==='GMU'&&typeof instructor==='string'&&/^[\p{L}][\p{L} .’'-]{1,85}$/u.test(instructor)){
  const url='https://www.coursicle.com/gmu/professors/'+instructor.trim().split(/\s+/).map(encodeURIComponent).join('+')+'/';
  const doc=await remember(url,async()=>{
   const html=await request(url,true);
   for(const match of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
    let d;try{d=JSON.parse(match[1])}catch{continue}
    if(d.creator?.name?.toLowerCase()===instructor.toLowerCase()&&d.creator.affiliation?.name==='George Mason University')return d;
   }
   return {};
  });
  const a=doc.aggregateRating,course=doc.hasPart?.find(r=>r.courseCode===code);
  return {description:course?.description,source:course?.url,reviews:a?.ratingCount>0&&a.bestRating===100&&Number.isFinite(a.ratingValue)?[{name:'Coursicle',score:a.ratingValue,max:100,count:a.ratingCount,scope:'교수 전체 · 교내 상대 지표',url}]:[]};
 }
 if(school==='CAU'){
  const course=(await bizCourses()).get(clean(title).replace(/\s/g,''));
  return {description:course?.text,source:officialBiz+'sub02/sub02_02.php',reviews:[]};
 }
 return {reviews:[]};
}
export async function interestTerms({interest}){
 if(typeof interest!=='string'||!interest.trim()||interest.length>70)throw Error('관심 분야를 70자 이내로 입력하세요.');
 return remember('interest:'+interest,async()=>{
  const result=await ask('입력된 관심 분야에 직접 관련된 한국어와 영어 대학 강좌명 검색어를 8개 이하로 반환한다.',{interest},{type:'object',properties:{words:{type:'array',items:{type:'string'}}},required:['words']},12000);
  return {words:(Array.isArray(result.words)?result.words:[]).filter(w=>typeof w==='string'&&w.trim().length>=2&&w.length<40).slice(0,8)};
 });
}

function reviewSite(input,directory){
 const known={KAIST:['한국과학기술원','kaist.ac.kr'],CAU:['중앙대학교','cau.ac.kr'],HANSEO:['한서대학교','hanseo.ac.kr'],KNOU:['한국방송통신대학교','knou.ac.kr'],KOREATECH:['한국기술교육대학교','koreatech.ac.kr']};
 const row=directory.find(r=>r.name===input.school);
 return Object.hasOwn(known,input.school)?known[input.school]:row&&[row.base||row.name,row.domain];
}
async function readSources(){throw Error('실시간 평가 검색 서버 연결 필요')}
export async function publicLectureList(input,directory){
 const site=reviewSite(input,directory);
 if(!site||input.school==='GMU')return [];
 return remember('public-lectures:'+site[0],()=>readSources([site[0],site[1]||'','','','--school']));
}
async function reviewSearchTerm(site){
 return remember('review-query:'+site[0],async()=>{
  try{
   const answer=await ask('한국 대학의 수강생 평가 결과를 찾을 짧은 한국어 검색어 하나를 제안하세요. 학교명 과목명 URL 점수는 제외하세요.',{school:site[0]},{type:'object',properties:{term:{type:'string'}},required:['term']},5000);
   return typeof answer.term==='string'&&/^[가-힣 ·]{2,35}$/.test(answer.term)?answer.term:'강의평가 결과';
  }catch{return '강의평가 결과'}
 });
}
export async function courseDetail(input,directory=[]){
 const site=reviewSite(input,directory);
 if(!site?.[1]||input.school==='GMU'||typeof input.title!=='string'||!input.title.trim()||input.title.length>160)return providerDetail(input);
 const [provider,external]=await Promise.allSettled([
  providerDetail(input),
  remember(JSON.stringify([site,input.title,input.instructor,input.code,input.term,input.section]),async()=>{
   return readSources([...site,input.title,String(input.instructor||''),await reviewSearchTerm(site),clean(input.code),clean(input.term),clean(input.section)]);
  })
 ]);
 const a=provider.value||{},b=external.value||{};
 return {reviews:[...(a.reviews||[]),...(b.reviews||[])],description:a.description||b.description,source:a.description?a.source:b.source,sources:b.sources||[],note:[a.note,b.failed||provider.status==='rejected'||external.status==='rejected'?'일부 출처 조회 실패':''].filter(Boolean).join(' · ')};
}
