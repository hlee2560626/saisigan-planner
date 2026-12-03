import {backend} from './backend-client.mjs';
export async function collect(profile){
 const file=await fetch(new URL('verified-campuses.json',import.meta.url));
 const saved=(await file.json()).find(v=>!profile.historyRoute&&profile.school===v.school&&profile.cohort===v.year&&profile.major===v.major);
 if(!saved)return backend('discovery',{school:profile.school,major:profile.major,cohort:profile.cohort,route:profile.historyRoute?'changed':'single'});
 return {handbook:saved.rules,sections:saved.sections,sources:[],rules:[],note:'공식 원문과 대조한 2026년 12월 1일 저장 자료 기준'};
}
