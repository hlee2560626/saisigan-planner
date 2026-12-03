export async function collect(profile){
 const file=await fetch(new URL('verified-campuses.json',import.meta.url));
 const saved=(await file.json()).find(v=>!profile.historyRoute&&profile.school===v.school&&profile.cohort===v.year&&profile.major===v.major);
 if(!saved)throw Error('공개판에 이 대학·학과·학번의 공식 자료가 없습니다. 실시간 자료 검색 서버 연결이 필요합니다.');
 return {handbook:saved.rules,sections:saved.sections,sources:[],rules:[],note:'공식 원문과 대조한 2026년 12월 1일 저장 자료 기준'};
}
