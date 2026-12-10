// Compare dated revisions only when the publisher, directory and document title agree.
export function latestEditions(rows){
 const dates=new Map(),sources=new Map();
 for(const r of rows){
  const source=r.source||r.url;
  if(!source||sources.has(source))continue;
  let url;try{url=new URL(source)}catch{continue}
  const name=url.searchParams.get('fn')||url.searchParams.get('filename')||decodeURI(url.pathname.split('/').pop());
  const match=name.match(/\(\s*['’]?(20\d{2}|\d{2})[.\-/]\s*(\d{1,2})[.\-/]\s*(\d{1,2})\.?\s*\)/);
  if(!match||!(/시간표|편람/.test(name)))continue;
  const [,y,m,d]=match,date=(y.length===2?'20'+y:y)+m.padStart(2,'0')+d.padStart(2,'0');
  const title=name.replace(match[0],'').replace(/[\s_]/g,'');
  const parent=url.searchParams.get('path')||url.pathname.replace(/[^/]+$/,'');
  const key=[url.origin,parent,title].join('|');
  sources.set(source,{key,date});
  if(!dates.has(key)||dates.get(key)<date)dates.set(key,date);
 }
 return rows.filter(r=>{const v=sources.get(r.source||r.url);return !v||dates.get(v.key)===v.date});
}
