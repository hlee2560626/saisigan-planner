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

function allocationTitle(items,year){
 const byLine=new Map();
 for(const item of items.filter(e=>e.str)){
  const y=Math.round(item.transform[5]);
  byLine.set(y,(byLine.get(y)||'')+item.str.replace(/\s/g,''));
 }
 return [...byLine.values()].some(text=>new RegExp('^[■●◆※]?'+year+'학년도졸업학점배정표(?:$|[(（])').test(text));
}

export async function allocationRules(page,items,profile,url,pdf){
 if(!allocationTitle(items,profile.cohort))return [];
 const cells=items.filter(v=>v.str?.trim()).map(v=>({s:v.str.replace(/\s/g,''),x:v.transform[4]+v.width/2,y:v.transform[5]}));
 const major=cells.filter(c=>c.s===profile.major);
 if(major.length!==1)return [];
 const above=cells.filter(c=>c.y>major[0].y);
 const track=above.find(c=>c.s==='심화과정'),other=above.find(c=>c.s==='다전공과정'&&track&&Math.abs(c.y-track.y)<3&&c.x>track.x);
 if(!other)return [];
 const half=(other.x-track.x)/2;
 const headings=above.filter(c=>c.y<track.y&&track.y-c.y<40&&Math.abs(c.x-track.x)<half&&['필수','선택','계'].includes(c.s)).sort((a,b)=>a.x-b.x);
 if(headings.map(c=>c.s).join('/')!=='필수/선택/계')return [];
 const cols=headings.map((c,i)=>({...c,label:['전공필수','전공선택','전공'][i]}));
 for(const [first,last,label] of [['졸업','학점','총학점'],['교양','필수','교양필수'],['교양','선택','교양핵심선택']]){
  const headers=above.filter(c=>c.s===first&&c.x<track.x&&Math.abs(c.y-track.y)<30&&above.some(d=>d.s===last&&Math.abs(d.x-c.x)<2&&d.y<c.y&&c.y-d.y<30));
  if(headers.length===1)cols.push({...headers[0],label});
 }
 const ops=await page.getOperatorList(),lines=[],stack=[];
 let matrix=[1,0,0,1,0,0];
 for(let i=0;i<ops.fnArray.length;i++){
  const op=ops.fnArray[i],args=ops.argsArray[i];
  if(op===pdf.OPS.save)stack.push(matrix);
  else if(op===pdf.OPS.restore)matrix=stack.pop()||[1,0,0,1,0,0];
  else if(op===pdf.OPS.transform)matrix=pdf.Util.transform(matrix,args);
  else if(op===pdf.OPS.constructPath&&args[0].length===2&&args[0][0]===pdf.OPS.moveTo&&args[0][1]===pdf.OPS.lineTo){
   const [x,y,endX,endY]=args[1];
   if(y!==endY||matrix[1]||matrix[2])continue;
   const a=x*matrix[0]+matrix[4],b=endX*matrix[0]+matrix[4];
   lines.push({left:Math.min(a,b),right:Math.max(a,b),y:y*matrix[3]+matrix[5]});
  }
 }
 const result=[];
 for(const col of cols){
  const edges=lines.filter(l=>l.left<col.x&&l.right>col.x).map(l=>l.y);
  const bottom=Math.max(...edges.filter(y=>y<major[0].y)),top=Math.min(...edges.filter(y=>y>major[0].y));
  if(!Number.isFinite(top-bottom))continue;
  const hits=cells.filter(c=>Math.abs(c.x-col.x)<4&&c.y>bottom&&c.y<top&&/^\d{1,3}$/.test(c.s));
  if(hits.length===1&&+hits[0].s>0)result.push({name:col.label,goal:+hits[0].s,unit:'학점',evidence:profile.cohort+'학년도 졸업학점배정표 · '+profile.major+' · 단일전공 · '+col.label+' '+hits[0].s,url});
 }
 return result;
}

export function admissionSummary(items,profile,url){
 const cells=items.filter(i=>i.str?.trim()).map(i=>({text:i.str.replace(/\s/g,''),x:i.transform[4]+i.width/2,y:i.transform[5]}));
 const body=cells.map(c=>c.text).join('');
 if(!body.includes(profile.cohort+'학년도교과과정안내')||!body.includes('학부/학과:'+profile.major+'출력구분:주전공'))return [];
 const labels={'졸업학점-신입':'총학점'};
 const rules=[];
 for(const c of cells){
  if(!labels[c.text])continue;
  const values=cells.filter(v=>Math.abs(v.x-c.x)<4&&c.y-v.y>5&&c.y-v.y<26&&/^\d{2,3}$/.test(v.text));
  if(values.length===1)rules.push({name:labels[c.text],goal:Number(values[0].text),unit:'학점',url,evidence:profile.cohort+'학년도 '+profile.major+' 주전공 · '+c.text+' '+values[0].text});
 }
 const foundation=body.match(/\[전공기초\]\[심화전공:\d+영역(\d+)학점\/\(복수\)전공:\d+영역(\d+)학점이수/);
 if(foundation&&foundation[1]===foundation[2])rules.push({name:'전공기초',goal:+foundation[1],unit:'학점',url,evidence:profile.cohort+'학년도 '+profile.major+' · '+foundation[0]});
 return rules;
}

// Shared grid used by undergraduate curricula with a separate basic-major row.
export function areaCreditRules(items,profile,url,cohortTitle){
 if(!cohortTitle)return [];
 const cells=items.filter(i=>i.str?.trim()).map(i=>({s:i.str.replace(/\s/g,''),x:i.transform[4]+i.width/2,y:i.transform[5]}));
 const body=cells.map(c=>c.s).join('');
 const major=profile.major.replace(/(?:전공|과)$/,'');
 if(!major||!body.includes(major+'전공(Department')&&!body.includes(profile.major+'(Department'))return [];
 if(!body.includes('영역별이수학점표'))return [];
 const header=cells.find(c=>c.s==='(합계)'),basic=cells.find(c=>c.s==='기본전공');
 if(!header||!basic||basic.y>=header.y)return [];
 const near=(c,x,delta)=>Math.abs(c.x-x)<delta;
 const above=cells.filter(c=>c.y>=header.y-4&&c.y<header.y+32);
 if(!['졸업','학점'].every(t=>above.some(c=>c.s===t&&near(c,header.x,3))))return [];
 const numbers=cells.filter(c=>/^\d{1,3}$/.test(c.s)&&c.y<header.y-6&&c.y>=basic.y-4);
 const total=numbers.filter(c=>near(c,header.x,13));
 if(total.length!==1)return [];
 const make=(name,c)=>({name,goal:+c.s,unit:'학점',url,evidence:profile.cohort+'학년도 '+profile.major+' 영역별 이수 학점표 · '+name+' '+c.s});
 const result=[make('총학점',total[0])];
 for(const [heading,label] of [['교양','교양'],['전공','전공']]){
  const cap=above.find(c=>c.s==='계'&&above.some(h=>h.s===heading&&near(h,c.x,2)&&h.y>c.y&&h.y-c.y<18));
  if(!cap)continue;
  const values=numbers.filter(c=>near(c,cap.x,13)&&(label==='교양'||Math.abs(c.y-basic.y)<3));
  if(values.length===1&&+values[0].s<=+total[0].s)result.push(make(label,values[0]));
 }
 return result;
}

export function majorAllocation(items,profile,url){
 const cells=items.filter(v=>v.str?.trim()).map(v=>({s:v.str.replace(/\s/g,''),x:v.transform[4]+v.width/2,y:v.transform[5]}));
 const row=cells.filter(v=>v.s===profile.major);
 if(row.length!==1)return [];
 const names=cells.filter(v=>v.s==='전공과목'&&v.y>row[0].y);
 if(names.length!==1)return [];
 const heading=names[0];
 const pageTitle=cells.filter(v=>v.y>heading.y&&v.y-heading.y<70);
 if(!pageTitle.some(v=>v.s===String(profile.cohort)&&pageTitle.some(t=>t.s==='교육과정'&&Math.abs(t.y-v.y)<2)))return [];
 const headers=cells.filter(v=>v.y<heading.y&&heading.y-v.y<35);
 const sub=headers.filter(v=>['필수','선택','소계'].includes(v.s)&&Math.abs(v.x-heading.x)<30).sort((a,b)=>a.x-b.x);
 const total=headers.find(v=>v.s==='졸업최저'&&headers.some(t=>t.s==='이수학점'&&Math.abs(t.x-v.x)<3));
 if(!total||sub.map(v=>v.s).join()!=='필수,선택,소계')return [];
 const values=[...sub,total].map(col=>cells.filter(v=>Math.abs(v.x-col.x)<4&&Math.abs(v.y-row[0].y)<3&&/^\d{1,3}$/.test(v.s)));
 if(values.some(v=>v.length!==1))return [];
 const [required,elective,major,credits]=values.map(v=>Number(v[0].s));
 if(required+elective!==major||major>credits||credits<=0)return [];
 return ['전공필수','전공선택','전공','총학점'].map((name,i)=>({name,goal:Number(values[i][0].s),unit:'학점',url,evidence:profile.cohort+' 교육과정 · '+profile.major+' · '+name+' '+values[i][0].s}));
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
   let cohortTitle=false;
   for(let i=1;i<=Math.min(document.numPages,90);i++){
    const page=await document.getPage(i),{items}=await page.getTextContent();
    const url=f.url+'#page='+i;
    if(i===1)cohortTitle=items.map(c=>c.str.replace(/\s/g,'')).join('').includes(profile.cohort+'학년도학사과정교육과정');
    rules.push(...majorAllocation(items,profile,url),...areaCreditRules(items,profile,url,cohortTitle),...admissionSummary(items,profile,url),...cohortRowRules(items,profile,url),...await allocationRules(page,items,profile,url,pdf));page.cleanup();
   }
  }catch{}finally{if(document)await document.destroy()}
 }
 return rules;
}
