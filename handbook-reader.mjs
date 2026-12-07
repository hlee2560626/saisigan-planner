// Keep only numeric cells that align with an explicitly named column of the same table.
export function cohortRowRules(items,profile,url){
 const rows=[];
 for(const item of items){
  if(!item.str||!item.transform)continue;
  const x=item.transform[4],y=item.transform[5],value=item.str.replace(/\s/g,'');
  if(!value)continue;
  let row=rows.find(r=>Math.abs(r.y-y)<1.8);
  if(!row){row={y,cells:[]};rows.push(row)}
  row.cells.push({value,x:x+item.width/2});
 }
 rows.sort((a,b)=>b.y-a.y);
 const result=[];
 let scope='',headers=[],groupHeader=null;
 const names={'졸업학점':'총학점','졸업요구학점':'총학점','총이수학점':'총학점','전공학점':'전공','전필':'전공필수','전공필수':'전공필수','전선':'전공선택','전공선택':'전공선택'};
 for(const row of rows){
  row.cells.sort((a,b)=>a.x-b.x);
  const line=row.cells.map(c=>c.value).join('');
  if(/20\d{2}학번/.test(line)){
   const match=line.match(/^(?:[가-하]\.|\d+[.)])?(20\d{2})학번(?:교육과정|졸업|이수)/);
   scope=match&&+match[1]===+profile.cohort&&!/[~∼–-]|이후|이전|부터|까지/.test(line)?line:'';
   headers=[];groupHeader=null;continue;
  }
  if(!scope)continue;
  if(/편입|부전공|복수전공/.test(line)){headers=[];scope='';continue}
  const group=row.cells.map(c=>c.value).join('');
  if(group.includes('전공'))groupHeader=row;
  const labels=row.cells.filter(c=>names[c.value]).map(c=>({...c,name:names[c.value]}));
  const detail=row.cells.filter(c=>['기초','전필','전선','심화','계'].includes(c.value));
  if(detail.map(c=>c.value).join('/')==='기초/전필/전선/심화/계'&&groupHeader&&groupHeader.y>row.y&&groupHeader.y-row.y<=18){
   const above=groupHeader.cells.filter(c=>c.x>=detail[0].x&&c.x<=detail.at(-1).x).map(c=>c.value).join('');
   if(above==='전공')labels.push({...detail[3],name:'전공심화'},{...detail[4],name:'전공'});
  }
  if(labels.length>=2){headers=labels;continue}
  if(!headers.length||!row.cells.some(c=>c.value===profile.major))continue;
  for(const header of headers){
   const values=row.cells.filter(c=>/^\d{1,3}$/.test(c.value)&&Math.abs(c.x-header.x)<8);
   if(values.length!==1)continue;
   const goal=Number(values[0].value);
   if(goal>0&&goal<=200)result.push({name:header.name,goal,unit:'학점',evidence:scope+' · '+profile.major+' · '+header.value+' '+goal,url});
  }
 }
 return result;
}

export async function readHandbooks(files,profile){
 if(!files?.length||profile.historyRoute)return [];
 const pdf=await import('./pdf.min.mjs');
 pdf.GlobalWorkerOptions.workerSrc=new URL('./pdf.worker.min.mjs',import.meta.url).href;
 const rules=[];
 for(const f of files){
  let document;
  try{
   const bytes=Uint8Array.from(atob(f.body),c=>c.charCodeAt(0));
   document=await pdf.getDocument({data:bytes,isEvalSupported:false,useSystemFonts:true}).promise;
   for(let i=1;i<=Math.min(document.numPages,90);i++){
    const page=await document.getPage(i),{items}=await page.getTextContent();
    rules.push(...cohortRowRules(items,profile,f.url+'#page='+i));page.cleanup();
   }
  }catch{}finally{if(document)await document.destroy()}
 }
 return rules;
}
