import {latestEditions} from './catalog-editions.mjs';
import {readHandbooks} from './handbook-reader.mjs';
import {backend} from './backend-client.mjs';

export async function collect(profile){
 const file=await fetch(new URL('verified-campuses.json',import.meta.url));
 const saved=(await file.json()).find(v=>!profile.historyRoute&&profile.school===v.school&&profile.cohort===v.year&&profile.major===v.major);
 if(saved)return {handbook:saved.rules,sections:saved.sections,sources:[],rules:[],note:'공식 원문과 대조한 2026년 12월 1일 저장 자료 기준'};
 const input={school:profile.school,major:profile.major,cohort:profile.cohort,route:profile.historyRoute?'changed':'single'};
 const submission=backend('catalog-request',{...input,cohort:profile.historyRoute?undefined:profile.cohort}).catch(()=>({message:'공식 편람 조회 서버 연결 실패'}));
 const [discovery,catalog,reference]=await Promise.allSettled([backend('discovery',input),backend('catalog',input),profile.historyRoute?null:backend('official-sources',input)]);

 let data=discovery.status==='fulfilled'?discovery.value:{rules:[],sections:[],sources:[],note:'졸업요건 검색 서버 응답 미확인'};
 const read=async d=>d.handbook?.length?d.handbook:await readHandbooks(d.documents,profile);
 const indexed=reference.status==='fulfilled'?reference.value:null;
 const recoveredRules=indexed?await read(indexed):[];
 const combineRules=(primary,extra)=>[...primary,...extra.filter(r=>!primary.some(p=>p.name===r.name))];
 let handbook=combineRules(await read(data),recoveredRules);
 if(indexed)data.sections=[...(indexed.sections||[]),...(data.sections||[])];
 const catalogRows=catalog.status==='fulfilled'?catalog.value.rows||[]:[];
 const missingTimetable=!data.browserCatalog&&!data.sections?.length&&!catalogRows.some(r=>(r.department||r.major)===profile.major&&r.section&&r.when);
 const missingHandbook=!profile.historyRoute&&!handbook.length&&(!data.rules?.length||data.documents?.length);
 if(missingTimetable||missingHandbook){
  // A partial discovery response must not discard the separately fetched timetable.
  try{
   const second=await backend('discovery',input);
   handbook=combineRules(await read(second),handbook);
   data={...data,...second,rules:second.rules?.length?second.rules:data.rules,sources:[...(data.sources||[]),...(second.sources||[])],sections:[...(data.sections||[]),...(second.sections||[])],assessment:second.assessment?.length?second.assessment:data.assessment};
  }catch{data.note='일부 공식 자료를 다시 조회하지 못했습니다. 확인한 자료로만 계산합니다.'}
 }
 const request=await submission;
 if(data.browserCatalog||request.supported){
  if(request.message)data.access={...data.access,text:request.message};
  if(request.id){
   const status=document.querySelector('#status');
   if(status)status.textContent='학교 공식 편람에서 개설 분반을 조회하고 있습니다.';
   const deadline=Date.now()+4*60000;
   let result;
   while(Date.now()<deadline){
    result=await backend('catalog-result',{id:request.id}).catch(()=>({state:'pending'}));
    if(result.state!=='pending')break;
    await new Promise(resolve=>setTimeout(resolve,4500));
   }
   if(result?.state==='ready'){data.sections.push(...result.rows);handbook=combineRules(result.handbook||[],handbook);}
   else data.access={...data.access,text:result?.message||'공식 편람의 분반 응답을 받지 못했습니다. 다시 조회해 주세요.'};
  }
 }
 const rows=catalog.status==='fulfilled'?catalog.value.rows||[]:[];
 const sections=new Map();
 const current=latestEditions([...rows,...data.sections]);
 const allowed=new Set(current.map(r=>r.source||r.url));
 for(const r of rows){
  const term=r.term?.match(/^(20\d{2})년 ([12]학기)$/);
  if(!allowed.has(r.source||r.url)||!term||(r.department||r.major)!==profile.major||!r.section||!r.code||!r.when||r.target||r.track)continue;
  sections.set([r.term,r.code,r.section].join('|'),{...r,department:profile.major,year:Number(term[1]),season:term[2],url:r.source});
 }
 for(const r of data.sections)if(allowed.has(r.source||r.url))sections.set([r.year+'년 '+r.season,r.code,r.section].join('|'),r);

 const track=handbook.find(r=>r.majorTracks);
 if(track&&!profile.historyRoute){
  const {deep,primary,secondary}=track.majorTracks;
  const evidence='학과별 기준 · 심화전공 '+deep+'학점, 복수전공자의 주전공 '+primary+'학점, 복수전공으로 이수할 때 '+secondary+'학점';
  handbook.push(profile.majorTrack==='deep'?{name:'전공',goal:deep,unit:'학점',url:track.url,evidence}:{name:'전공 이수경로 확인',goal:1,unit:'조건',url:track.url,evidence});
 }
 return {...data,handbook,sections:[...sections.values()]};
}
