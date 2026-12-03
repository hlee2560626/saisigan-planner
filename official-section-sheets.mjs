const sheets=await (await fetch(new URL('official-section-sheets.json',import.meta.url))).json();
const key=r=>[r.year,({'겨울':'동계','여름':'하계','하기':'하계','동기':'동계'}[r.season]||r.season),r.code,r.section].join('|');

export function publishedSections(domain,major=''){
 const records=[],excluded=new Set();
 for(const sheet of sheets[domain]||[]){
  const first=sheet.rows[0];
  for(const id of sheet.excluded||[])excluded.add([first.year,first.season,...id.split(':')].join('|'));
  for(const r of sheet.rows){
   if(major&&(r.department!==major||r.target||r.track||!r.when))continue;
   records.push({...r,url:sheet.source,asOf:sheet.asOf,correction:sheet.correction,sourceWhen:r.when});
  }
 }
 return {records,excluded};
}
export function mergeSections(domain,major,discovered,withdrawn=[]){
 const {records,excluded}=publishedSections(domain,major);
 for(const [year,season,code,section] of withdrawn)excluded.add(key({year,season,code,section}));
 const distinct=new Map();
 for(const r of [...records,...discovered])if(!excluded.has(key(r)))distinct.set(key(r),r);
 return [...distinct.values()];
}
