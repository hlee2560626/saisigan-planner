const fileInput=document.querySelector('#file'),status=document.querySelector('#status'),results=document.querySelector('#results'),host=document.querySelector('#scenario'),sources=document.querySelector('#sources'),options=document.querySelector('plan-options');
let revision=0,domestic=null;
async function transcript(file){
 if(file.size>8*1024*1024)throw Error('8 MB 이하 파일을 선택해 주세요.');
 if(/\.txt$/i.test(file.name))return file.text();
 if(!/\.pdf$/i.test(file.name))throw Error('PDF 또는 TXT 파일을 선택해 주세요.');
 const pdf=await import('./pdf.min.mjs');pdf.GlobalWorkerOptions.workerSrc=new URL('./pdf.worker.min.mjs',import.meta.url).href;
 const doc=await pdf.getDocument({data:await file.arrayBuffer(),isEvalSupported:false,useSystemFonts:true}).promise;
 try{const pages=[];for(let i=1;i<=doc.numPages;i++){const page=await doc.getPage(i),content=await page.getTextContent();pages.push(content.items.map(item=>(item.str??'')+(item.hasEOL?'\n':' ')).join(''))}return pages.join('\n')}finally{await doc.destroy()}
}
const schools=[
 [/한국과학기술원|KAIST|카이스트/i,'KAIST','kaist.mjs','analyzeKaist'],
 [/중앙대학교|Chung.Ang University/i,'중앙대학교','cau-plan.mjs','cauPlan'],
 [/한서대학교|Hanseo University/i,'한서대학교','hanseo-plan.mjs','hanseoPlan'],
 [/한국방송통신대|KNOU/i,'한국방송통신대학교','knou-plan.mjs','knouPlan'],
 [/한국기술교육대|KOREATECH/i,'한국기술교육대학교','domestic-plan.mjs','koreaTech']
];
function domesticView(){
 if(!domestic)return;
 const {calc,text,year}=domestic,pref=options.value,report=calc(text,year,pref),path=(report.variants?.[pref.priority==='career'?'marketing':'reviews']??report.paths)[pref.seat];
 host.replaceChildren();add(host,'h2','예상 졸업 · '+path.graduation);
 for(const rule of path.starting??[])add(host,'p',rule.name+' · '+rule.amount+' / '+rule.goal+(rule.unit??'학점'));
 for(const term of path.terms){add(host,'h3',term.label+' · '+term.load+'학점');for(const row of term.rows)add(host,'p',row.title+' · '+(row.section??row.code??''));if(term.rows.every(r=>Array.isArray(r.meetings)))renderTimetable(add(host,'div',''),term.rows,term.label)}
 for(const line of report.checks??[])add(host,'small',line);
 sources.textContent=report.source+' · 자료 기준 '+report.at;
}
options.addEventListener('planchange',domesticView);
fileInput.addEventListener('change',async()=>{
 const id=++revision,file=fileInput.files[0];host.planSubscription?.abort();results.hidden=true;host.replaceChildren();sources.replaceChildren();domestic=null;if(!file)return;
 status.textContent='성적표를 읽고 있습니다…';
 try{
 const text=(await transcript(file)).normalize('NFKC'),year=Number(text.match(/(?:학\s*번|입학\s*[연년]도|Student\s*(?:ID|No\.?))\s*[:：#]?\s*(20\d{2})/i)?.[1]??text.match(/(20\d{2})\s*학번/)?.[1]);
 const matches=schools.filter(([pattern])=>pattern.test(text));if(matches.length!==1)throw Error('학교 한 곳을 식별할 수 없습니다. 계산 범위와 성적표의 학교명을 확인해 주세요.');
 if(!year)throw Error('성적표에서 입학연도를 확인할 수 없습니다.');
 const [,name,module,fn]=matches[0],calc=(await import('./'+module))[fn];if(id!==revision)return;
 if(name==='KAIST'){const report=await calc({},text),{mountScenario}=await import('./scenario-ui.js');if(id!==revision)return;
 mountScenario(host,report.scenario);sources.textContent='분반·좌석 자료 기준 '+report.at+' · ';const link=add(sources,'a','KAIST OTL 원문');link.href='https://otl.kaist.ac.kr/';}
 else{domestic={text,year,calc};options.value={...options.value,seat:'ideal'};domesticView()}
 status.textContent=name+' · '+year+'학번';results.hidden=false;
 }catch(error){if(id===revision){domestic=null;status.textContent=error.message}}
});
