// Regions describe the campus where the student attends classes.
const business=['마케팅','재무·회계','경영전략','데이터 분석'], computing=['인공지능','소프트웨어 개발','데이터 분석'], bio=['바이오 연구','인공지능','데이터 분석'];
const locations=[
 ['한국 대학','충남','한서대학교','HANSEO','hanseo.ac.kr',Object.fromEntries('항공관광학과 항공외국어학과 호텔카지노관광학과 항공기계공학과 항공전자공학과 항공AI소프트웨어학과 AI로보틱스학과 AI모빌리티학과 미디어문예창작학과 영화영상학과 영상애니메이션학과 공간디자인학과 시각디자인학과 문화유산보존학과 항공정비학과'.split(' ').map(n=>[n,focusChoices(n)])),'https://portal.hanseo.ac.kr/'],
 ['한국 대학','서울','중앙대학교','CAU','cau.ac.kr',{'경영학부':business},'https://mportal.cau.ac.kr/'],
 ...[['서울대학교','snu.ac.kr'],['연세대학교','yonsei.ac.kr'],['고려대학교','korea.ac.kr'],['세종대학교','sejong.ac.kr']].map(([n,d])=>['한국 대학','서울',n,n,d,{},'https://www.'+d+'/']),
 ['한국 대학','대전','한국과학기술원 (KAIST)','KAIST','kaist.ac.kr',{'바이오및뇌공학과':bio,'전산학부':computing},'https://portal.kaist.ac.kr/'],
 ['한국 대학','충남 · 천안','한국기술교육대학교','KOREATECH','koreatech.ac.kr',{'컴퓨터공학':computing,'융합경영':business,'데이터경영':business},'https://www.koreatech.ac.kr/'],
 ['한국 대학','전국 · 원격','한국방송통신대학교','KNOU','knou.ac.kr',Object.fromEntries('국어국문 일본 중어중문 영어영문 법 행정 경제 경영 무역 컴퓨터과학 통계·데이터과학 교육'.split(' ').map(n=>[n+'학과',n==='경영'?business:n==='컴퓨터과학'?computing:['연구','데이터 분석']])),'https://www.knou.ac.kr/'],
 ...[['해외 대학','미국 · 버지니아','조지메이슨대학교'],['한국 대학','인천 · 송도','조지메이슨대학교 한국캠퍼스']].map(([zone,region,name])=>[zone,region,name,'GMU','gmu.edu',{},'https://patriotweb.gmu.edu/'])
];
const koreaCampusMajors=['computational-data-sciences-bs','computer-game-design-bfa','conflict-analysis-resolution-ba','conflict-analysis-resolution-bs','economics-ba','economics-bs','global-affairs-ba','business-bs'];
const undecided='아직 정하지 않음',otherMajor='학과 직접 입력';
const treeInputs=[...document.querySelectorAll('#schoolTree select')];
let branch=null,programsReady=false;
const programsByName=new Map();
const supportedMajors=new Map(locations.filter(r=>supported.includes(r[3])).map(r=>[r[3],new Set(Object.keys(r[5]))]));
const campusInfo=new Map();
function focusChoices(major){
 if(/경영|마케팅|회계|Business|Marketing|Accounting/i.test(major))return business;
 if(/컴퓨터|소프트웨어|정보|Computer|Engineering|Information|Software/i.test(major))return computing;
 if(/바이오|생명|Biotech|Environmental|Food Tech/i.test(major))return bio;
 return ['연구','데이터 분석'];
}
function majorChoice(school,name){
 return school==='중앙대학교'&&name?.replace(/\s/g,'')==='경영학부(경영학전공)'?'경영학부':name;
}
async function loadDirectory(){
 const load=async url=>{const r=await fetch(url);if(!r.ok)throw Error();return r.json()};
 const [directory,programs]=await Promise.allSettled([load('./korean-campuses.json'),load('./programs.json')]);
 if(directory.status==='fulfilled')for(const item of directory.value){
  const row=locations.find(r=>r[1]===item.region&&(r[2]===item.name||r[2]===item.name+' (KAIST)'));
  const entry=row??['한국 대학',item.region,item.name,item.name,item.domain,{},item.website];
  for(const name of item.majors.map(n=>majorChoice(item.name,n)))if(!(entry[3]==='CAU'&&name.endsWith('대학'))&&!Object.hasOwn(entry[5],name))entry[5][name]=focusChoices(name);
  if(!row)locations.push(entry);campusInfo.set(entry,item);
 }
 if(programs.status==='fulfilled')for(const school of locations.filter(r=>r[3]==='GMU')){
  for(const p of programs.value){
   if(school[0]==='한국 대학'&&!koreaCampusMajors.includes(p.id))continue;
   const name=school[0]==='한국 대학'?p.name:(p.nameKo||p.name);
   school[5][name]=focusChoices(name);programsByName.set(name,p.id);
  }
 }
 if(directory.status==='rejected'||programs.status==='rejected')el('directoryStatus').hidden=false;
 programsReady=true;restoreTree();window.dispatchEvent(new Event("school-directory-ready"));
}
loadDirectory();
function schoolKind(row){return campusInfo.get(row)?.kind??(row[1]==='인천 · 송도'?'IGC':'학사')}
function activePath(){return treeInputs.map(s=>s.value)}
function fillLevel(i,list,value=''){
 const s=treeInputs[i];s.replaceChildren(new Option('선택하세요',''));
 for(const v of new Set(list))s.add(new Option(v,v));s.value=list.includes(value)?value:'';
 s.disabled=!list.length;s.closest('label').hidden=i>0&&!list.length;
}
function drawTree(values){
 const [zone,region,school,savedMajor,focus]=values;
 const major=majorChoice(school,savedMajor);
 fillLevel(0,['한국 대학','해외 대학'],zone);
 el('schoolKinds').hidden=zone!=='한국 대학';
 const kind=el('schoolKinds').querySelector(':checked')?.value??'all';
 const inZone=locations.filter(r=>r[0]===zone&&(zone!=='한국 대학'||kind==='all'||schoolKind(r)===kind));
 fillLevel(1,inZone.map(r=>r[1]).sort((a,b)=>a.localeCompare(b,'ko')),region);
 const inRegion=inZone.filter(r=>r[1]===region);
 fillLevel(2,inRegion.map(r=>r[2]).sort((a,b)=>a.localeCompare(b,'ko')),school);
 const selected=inRegion.find(r=>r[2]===school);
 fillLevel(3,selected?[...Object.keys(selected[5]),otherMajor]:[],major);

 const typed=el('typedMajor').value.trim();
 el('typedMajor').closest('label').hidden=treeInputs[3].value!==otherMajor;
 const collegeOnly=selected?.[3]==='CAU'&&(major===otherMajor?typed:major||'').endsWith('대학');
 const name=collegeOnly?'':major===otherMajor?majorChoice(school,typed):treeInputs[3].value;
 fillLevel(4,selected&&treeInputs[3].value&&name?[...(selected[5][major]??['연구','데이터 분석']),undecided]:[],focus);
 branch=selected&&treeInputs[3].value&&name?{school:selected,major:name,focus:focus||undecided,program:programsByName.get(name)}:null;
 window.dispatchEvent(new CustomEvent("browse-school",{detail:selected?{id:selected[3],name:selected[2],major:name||"",domain:selected[4],domestic:selected[0]==="한국 대학",korea:selected[3]==="GMU"&&selected[0]==="한국 대학"}:null}));
 const path=activePath().filter(Boolean).map(v=>v===otherMajor?(typed||v):v);
 el('treePath').textContent=path.join(' › ')+(collegeOnly?' · 단과대학 아래의 학부·전공을 선택하세요.':'');
 el('treeNext').hidden=!branch;
 const info=campusInfo.get(selected);
 const trackMajors=supportedMajors.get(selected?.[3]);
 if(branch&&info&&trackMajors&&!trackMajors.has(name))branch.school=[...selected.slice(0,3),info.name,...selected.slice(4)];
 const value=branch?.school[3]??'auto';
 const discover=!!branch&&selected[0]==='한국 대학'&&!supported.includes(value);
 if(![...el('school').options].some(o=>o.value===value))el('school').add(new Option(value,value));
 if(currentSchool!==value||el('school').value!==value){el('school').value=value;el('school').dispatchEvent(new Event('change'))}
 configureCau(value==='CAU');
 el('uploadHint').textContent=branch?branch.school[2]+' · '+branch.major+' 기준으로 성적표를 확인합니다.':'성적표에서 학교·전공·학번을 읽어 수강 계획을 계산합니다.';
 el('kaistWorkspace').hidden=!branch||(!supported.includes(value)&&!discover);
 el('generalWorkspace').hidden=!branch||supported.includes(value)||discover;
 el('genericImport').hidden=!branch||supported.includes(value)||discover;
 if(branch){
  el('treeAccount').hidden=!selected[4];el('treePortal').hidden=!selected[6];
  el('treeAccount').href='./account.html?domain='+encodeURIComponent(selected[4]);
  el('treePortal').href=info?.scheduleGuide||selected[6];
  el('treePortal').textContent=info?.scheduleGuide?'공식 수강편람 안내 ↗':'학교 사이트 열기 ↗';
  const source=info?.source??(selected[1]==='인천 · 송도'&&selected[3]==='GMU'?'https://masonkorea.gmu.edu/degrees':null);
  el('campusSource').hidden=!source;if(source)el('campusSource').href=source;
  const track={'마케팅':value==='CAU'?'marketing':null,'인공지능':'ml','소프트웨어 개발':'engineer','데이터 분석':'analyst','연구':'science','바이오 연구':'science'}[focus];
  if(track&&options.value&&(value!=='CAU'||track==='marketing')){options.value={...options.value,priority:'career',interest:track}}
 }
}
function restoreTree(){
 if(!programsReady)return;
 let saved;
 try{saved=JSON.parse(sessionStorage.getItem('school-tree')||'null')}catch{}
 if(saved){const filter=[...el('schoolKinds').querySelectorAll('input')].find(r=>r.value===saved.kind);if(filter)filter.checked=true;el('typedMajor').value=saved.typed??'';drawTree(saved.path??[])}else drawTree(activePath());
}
function changeTree(i){
 const values=activePath().slice(0,i+1);
 if(i<3)el('typedMajor').value='';
 if(i!==4){
 window.historyDraft=null;
 el('scenarioHost').planSubscription?.abort();el('scenarioHost').replaceChildren();el('kaistFile').value='';el('genericFile').value='';el('genericRows').replaceChildren();el('report').hidden=true;report=null;version++;
 el('status').textContent='';el('gmuFrame').replaceChildren();el('fileName').hidden=true;el('fileName').textContent='선택한 파일 없음';options.hidden=false;
 }
 drawTree(values);
 if(i===4&&(window.historyDraft||el("kaistFile").files.length))calculate();
 try{sessionStorage.setItem('school-tree',JSON.stringify({path:activePath(),typed:el('typedMajor').value,kind:el('schoolKinds').querySelector(':checked').value}))}catch{}
}
el('schoolKinds').onchange=()=>changeTree(0);
treeInputs.forEach((s,i)=>s.onchange=()=>changeTree(i));
el('typedMajor').oninput=()=>changeTree(3);

el('treeUpload').onclick=()=>{
 if(el('kaistWorkspace').hidden){el('genericFile').click();return}
 document.querySelector('[name=historyMode][value=file]').click();
 el('kaistFile').click();
};
el('genericFile').onchange=async()=>{
 const file=el('genericFile').files[0],serial=++version,b=branch,out=el('genericRows');out.replaceChildren();
 if(!file||!b)return;
 try{
  if(file.size>8*1024*1024)throw Error('8 MB 이하 파일을 선택하세요.');
  const content=await new Promise((ok,fail)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result.split(',')[1]);reader.onerror=fail;reader.readAsDataURL(file)});
  out.textContent='성적표의 과목 행을 읽고 있습니다…';
  const result=await post('transcript-preview',{content,kind:/\.txt$/i.test(file.name)?'text':'pdf',school:b.school[3]});
  if(serial!==version)return;out.replaceChildren();
  add(out,'h3',b.major+' · '+b.focus);
  add(out,'p','성적표에서 과목·학점·성적 '+result.rows.length+'행을 읽었습니다. 과목별 판독 결과를 원본과 대조하세요.');
  for(const row of result.rows)add(out,'p',row.title+' · '+row.hours+'학점 · '+row.grade);
 }catch(e){if(serial===version)out.textContent=e.message}
};
drawTree([]);

el('manualSchool').onclick=()=>{
 treeInputs[0].value='';changeTree(0);el('school').value='other';el('school').dispatchEvent(new Event('change'));el('otherSchoolName').focus();
};
