(()=>{
 const panel=document.createElement('section');
 panel.id='courseBrowser';panel.hidden=true;
 panel.innerHTML=`<h2>강좌 찾기</h2><p class="catalog-status" role="status"></p>
 <div class="catalog-search" hidden><label>과목·교수 검색<input data-key="query" type="search" maxlength="70" placeholder="과목명, 교수 이름 또는 관심 분야"></label><div class="catalog-actions"><button type="button" data-action="expand">관심 분야로 넓혀 찾기</button></div></div>
 <details class="filter-drawer" hidden><summary>검색 조건</summary><div class="catalog-controls" hidden>
 <label>전공 계열<select data-key="field"></select></label><label>학과·세부전공<select data-key="major"></select></label>
 <label hidden>세부전공 분야<select data-key="track"></select></label><label hidden>캠퍼스<select data-key="campus"></select></label><label>개설 학기<select data-key="term"></select></label><label>수강 학년<select data-key="year"></select></label>
 <label>이수·수업 구분<select data-key="category"></select></label><label>평가<select data-key="rating"><option value="">전체 강좌</option><option value="rated">평가 지표 있음</option><option value="high">5점 평가 중 4점 이상</option></select></label>
 <div class="catalog-actions"><button type="button" data-action="clear">필터 초기화</button></div></div></details>
 <p class="catalog-words" role="status"></p><p class="catalog-count" aria-live="polite"></p><div class="catalog-cards"></div><button data-action="scan" hidden>다음 강좌 평가 확인</button><button data-action="more" hidden>더 보기</button><button data-action="retry" hidden>학교 강좌 다시 찾기</button><details class="public-courses" hidden><summary>이 학교의 KOCW 공개강의</summary><div></div></details>`;
 document.querySelector('#browseHost').append(panel);
 const find=s=>panel.querySelector(s), controls=find('.catalog-controls'),list=find('.catalog-cards'),status=find('.catalog-status'),message=find('.catalog-words'),count=find('.catalog-count');
 const f=Object.fromEntries([...panel.querySelectorAll('[data-key]')].map(n=>[n.dataset.key,n]));
 const btn=k=>find('[data-action="'+k+'"]');
 const node=(parent,tag,text)=>{const n=document.createElement(tag);n.textContent=text;parent.append(n);return n};
 function link(parent,label,url){try{if(!['http:','https:'].includes(new URL(url).protocol))return}catch{return}const a=node(parent,'a',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer'}
 const google=query=>'https://www.google.com/search?q='+encodeURIComponent(query);
 async function api(path,input){
  const r=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});
  const j=await r.json();if(!r.ok)throw Error(j.error||'조회에 실패했습니다.');return j;
 }
 const fold=s=>String(s??'').normalize('NFKC').replace(/\s+/g,'').toLowerCase();
 function field(r){
  const s=r.major||'';
  for(const [name,pattern] of [['공학·컴퓨터',/engineering|software|computer/i],['경영·경제',/business|economics|finance|trade/i],['인문·사회',/humanities|language|literature|sociology|psychology|education/i],['예술·체육',/arts|music|dance|sport|design/i],['보건·의료',/nursing|medicine|pharmacy/i],['자연·수리',/mathematics|physics|chemistry|biology|statistics/i]])if(pattern.test(s))return name;
  for(const [name,pattern] of [['경영·경제',/경영|경상|무역|경제|재무|회계|^(ACCT|BUS|MGMT|MKTG|ECON|MSB|FIN)$/i],['공학·컴퓨터',/공학|전산|컴퓨터|소프트웨어|기계|전자|산업기술|^(CS|ECE|ME|CSE|EE|CBE|CEIE|CYSE)$/i],['자연·수리',/과학|물리|생명|수학|화학|통계|^(PHYS|MATH|MAS|STAT|BIOL|CHEM|CDS)$/i],['보건·의료',/의학|간호|보건|건강|치위생/],['인문·사회',/인문|사회|어문|문학|영어|철학|역사|교육|법학|심리|^(HSS|PSYC|ENGH|HIST)$/i],['예술·체육',/예술|디자인|음악|미술|체육|스포츠/]])if(pattern.test(s))return name;
  return '기타·계열 미확인';
 }
 let school=null,rows=[],epoch=0,limit=12,words=[],ratings=new Map(),details=new Map(),searchVersion=0;
 function options(key,values){
  const old=f[key].value;f[key].replaceChildren(new Option('전체',''));
  for(const s of [...new Set(values.filter(Boolean))].sort((a,b)=>String(a).localeCompare(String(b),'ko')))f[key].add(new Option(key==='year'?s+'학년':s,s));
  f[key].value=[...f[key].options].some(o=>o.value===old)?old:'';
 }
 function populate(){
  options('campus',rows.map(r=>r.campus));f.campus.closest('label').hidden=f.campus.options.length<=1;
  const campusPool=rows.filter(r=>!f.campus.value||r.campus===f.campus.value);
  options('field',campusPool.map(field));const available=campusPool.filter(r=>!f.field.value||field(r)===f.field.value);
  options('major',available.map(r=>r.major));const pool=available.filter(r=>!f.major.value||r.major===f.major.value);
  options('track',pool.map(r=>r.track));f.track.closest('label').hidden=f.track.options.length<=1;
  options('term',pool.map(r=>r.term));options('category',pool.map(r=>r.category));options('year',pool.flatMap(r=>r.years||[]));
 }
 const ratingKey=r=>JSON.stringify([r.id,r.campus,r.code||r.title,r.instructor,r.title,r.term,r.section]);
 function filtered(){
  const terms=[f.query.value.trim(),...words].filter(Boolean).map(fold);
  return rows.filter(r=>(!f.campus.value||r.campus===f.campus.value)&&(!f.field.value||field(r)===f.field.value)&&(!f.major.value||r.major===f.major.value)&&(!f.track.value||r.track===f.track.value)&&(!f.term.value||r.term===f.term.value)&&(!f.category.value||r.category===f.category.value)&&(!f.year.value||r.years?.map(String).includes(f.year.value))&&(!terms.length||terms.some(w=>fold([r.code,r.title,r.originalTitle,r.campus,r.major,r.instructor,r.target,r.category,r.track].join(' ')).includes(w))));
 }
 async function loadDetail(r){
  const key=ratingKey(r);if(details.has(key))return details.get(key);
  const sc=school,registry=details,scores=ratings;
  const pending=(async()=>{
   const calls=[api('course-detail',{school:sc.id,id:r.id,code:r.code,instructor:r.instructor,title:r.title,term:r.term,section:r.section})];
   if(sc.id==='GMU'&&r.instructor&&r.instructor!=='담당 미정')calls.push(api('public-reviews',{names:[r.instructor]}));
   const [first,second]=await Promise.allSettled(calls);
   const info=first.value||{},profiles=[...(info.reviews||[])],p=second?.value?.profiles?.[0];
   if(p?.state==='found'&&p.count>0)profiles.push({name:'Rate My Professors',score:p.score,max:5,count:p.count,scope:'교수 전체 · 학기·분반 미구분 · 난이도 '+p.difficulty+'/5',url:'https://www.ratemyprofessors.com/professor/'+p.id});
   for(let i=0;i<profiles.length;i++){
    const p=profiles[i];if(!p.term||p.name!=='KOCW 공개강의')continue;
    const termKey=s=>String(s).replace(/학년도|년도|년|\s/g,'').replace(/봄/g,'1학기').replace(/가을/g,'2학기');
    profiles[i]={...p,scope:p.scope+' · '+(termKey(p.term)===termKey(r.term)?'개설 학기 일치':'다른 학기 또는 학기 표기 미확인')};
   }
   scores.set(key,profiles);
   const failed=first.status==='rejected'||second?.status==='rejected'||p?.state==='unavailable'||info.note?.includes('실패');
   if(failed)registry.delete(key);
   return {...info,profiles,note:[info.note,failed?'일부 출처 조회 실패 · 다시 열어 재시도하세요.':''].filter(Boolean).join(' ')};
  })();
  registry.set(key,pending);return pending;
 }
 function lookupLinks(box,r){
  const title=school.name+' '+r.title+' '+(r.instructor||'');
  if(school.domain)link(box,'학교 강의계획서 검색',google('site:'+school.domain+' '+r.title+' 강의계획서'));
  if(school.id!=='GMU'){
   link(box,'에브리타임 강의평 · 학교 인증','https://everytime.kr/lecture');
   if(school.domain==='snu.ac.kr')link(box,'서울대 SNUTT','https://snutt.wafflestudio.com/');
   if(school.domain==='pusan.ac.kr')link(box,'부산대 마이피누 강의후기', 'https://mypnu.net/lecture');
   if(school.domain==='knu.ac.kr')link(box,'경북대 강의평가 공개 안내','https://knupia2.knu.ac.kr/guidebook/files/basic-html/page30.html');
   link(box,'교내 강의평가 검색',google('site:'+school.domain+' '+r.title+' 강의평가 결과'));
   link(box,'다른 학생 후기 검색',google(title+' 강의평 후기'));
  }
 }
 // Only schedule the current result page. In-flight responses belong to the
 // school that started them and cannot update a replacement card.
 let queue=[],active=0;
 function pump(){
  while(active<2&&queue.length){
   const {r,badge}=queue.shift();if(!badge.isConnected)continue;
   active++;
   loadDetail(r).then(info=>{
    if(!badge.isConnected)return;
    badge.textContent=info.profiles.length?info.profiles.map(p=>p.name+' '+Number(p.score.toFixed(1))+'/'+p.max+' ('+p.count+'건) · '+p.scope).join(' · '):info.note?.includes('실패')?'평가 출처 응답 실패':'공개 평점 미확인';
   }).catch(()=>{if(badge.isConnected)badge.textContent='평가 출처 응답 실패'}).finally(()=>{active--;pump()});
  }
 }
 function card(r){
  const box=node(list,'details',''),top=node(box,'summary','');
  node(top,'strong',r.title);node(top,'span',[r.code!==r.title?r.code:'',r.section&&r.section+'분반',r.instructor||'담당 미공개'].filter(Boolean).join(' · '));
  node(top,'small',[r.term,r.campus,r.when?.replace(/\n/g,' / '),Number.isFinite(r.seats)?'조회 당시 잔여 '+r.seats+'석':'잔여석 미공개'].filter(Boolean).join(' · '));
  const badge=node(top,'small','공개 평가 조회 중…');queue.push({r,badge});
  const body=node(box,'div','');let busy=false,done=false;
  box.ontoggle=async()=>{
   if(!box.open||done||busy)return;busy=true;body.replaceChildren();
   node(body,'p',[r.major,r.track,r.category,r.hours!=null?r.hours+'학점':'',r.years?.length?r.years.join('·')+'학년':'',r.target].filter(Boolean).join(' · '));
   link(body,'공식 개설 자료'+(r.asOf?' · '+r.asOf:''),r.source);if(r.campusSource)link(body,'캠퍼스 건물번호 확인',r.campusSource);if(r.notice)link(body,'학교 게시 공지',r.notice);if(r.correction)link(body,'폐강 정정 공지',r.correction);lookupLinks(body,r);
   const loading=node(body,'p','강의 내용과 공개 평가 확인 중…');
   try{
    const v=await loadDetail(r);if(!body.isConnected)return;loading.remove();
    node(body,'h4','배우는 내용');node(body,'p',v.description||r.description||'공개 교과목 설명을 확인하지 못했습니다. 학교 강의계획서에서 확인하세요.');
    if(v.description||r.description)link(body,'과목 설명 출처',v.description?v.source:r.source);
    node(body,'h4','교수·강의 평가');
    if(v.profiles.length&&!v.profiles.some(p=>p.exact))node(body,'p','이 학기·분반에 한정된 평가는 확인되지 않았습니다.');
    for(const s of v.sources||[])link(body,s.label,s.url);
    if(v.profiles.length>1){
     node(body,'p',v.profiles.length+'개 공개 지표를 확인했습니다. 강의·교수 평가 범위와 원점수 척도를 함께 비교하세요.');
    }
    for(const p of v.profiles){
     node(body,'strong',p.name+' '+Number(p.score.toFixed(1))+'/'+p.max+' · '+p.count+'건');node(body,'p',p.scope);link(body,'평가 출처',p.url);
    }
    if(!v.profiles.length)node(body,'p','확인된 공개 평점이 없습니다.');
    if(v.note)node(body,'small',v.note);
    done=!v.note?.includes('실패');
   }catch{loading.textContent='상세 정보를 가져오지 못했습니다. 다시 열어 재시도하세요.'}finally{busy=false}
  };
 }
 let scanVersion=0;
 function candidates(pool){
  const distinct=new Map();
  for(const r of pool){const key=ratingKey(r);if(!ratings.has(key)&&!distinct.has(key))distinct.set(key,r)}
  return [...distinct.values()].sort((a,b)=>Number(!!b.hasReview)-Number(!!a.hasReview));
 }
 async function scan(){
  const version=++scanVersion,pool=candidates(filtered()).slice(0,4);
  if(!pool.length)return;btn('scan').disabled=true;message.textContent='강좌 '+pool.length+'개의 공개 평가를 확인하고 있어요…';
  await Promise.allSettled(pool.map(loadDetail));
  if(version!==scanVersion)return;btn('scan').disabled=false;message.textContent='공개 평가 확인을 마쳤습니다.';render();
 }
 btn('scan').onclick=scan;
 function render(){
  populate();const pool=filtered();
  const view=pool.filter(r=>{const a=ratings.get(ratingKey(r))||[];
   return !f.rating.value||(f.rating.value==='rated'?(r.hasReview||a.length):a.some(s=>s.max===5&&s.score>=4));
  });
  btn('scan').hidden=!f.rating.value||!candidates(pool).length;
  const applied=['campus','field','major','track','term','year','category','rating'].filter(k=>f[k].value).length;find('.filter-drawer summary').textContent='검색 조건'+(applied?' · '+applied+'개 적용':'');
  count.textContent='검색 결과 '+view.length.toLocaleString()+'개'+(f.rating.value?' · 공개 지표 또는 자동 조회된 평가 기준':'');
  queue=[];list.replaceChildren();view.slice(0,limit).forEach(card);pump();btn('more').hidden=view.length<=limit;
  if(!view.length&&rows.length)node(list,'p',f.rating.value?'조건에 맞는 확인된 평가가 없습니다. 다음 강좌 평가를 확인하거나 다른 조건을 선택하세요.':'검색어를 줄이거나 필터를 초기화해 보세요.');
 }
 function reset(){scanVersion++;btn('scan').hidden=true;btn('scan').disabled=false;searchVersion++;words=[];limit=12;message.textContent='';for(const control of Object.values(f))control.value='';btn('expand').disabled=false}
 async function select(next,force=false){
  if(!force&&school?.id===next?.id&&school?.name===next?.name)return;
  if(force&&rows.length){
   const n=++epoch;btn('retry').disabled=true;
   status.textContent=school.name+' 최신 분반을 확인하고 있어요…';
   try{
    const latest=await api('browse-courses',{school:school.id,korea:school.korea,refresh:true});
    if(n!==epoch)return;
    if(latest.rows?.length){rows=latest.rows;render();status.textContent=[school.name,latest.scope,latest.at].filter(Boolean).join(' · ')}
    else status.textContent='최신 분반을 확인하지 못해 기존 조회 결과를 표시합니다.';
   }catch{if(n===epoch)status.textContent='갱신에 실패했습니다. 기존 조회 결과에서 계속 검색할 수 있습니다.'}
   finally{if(n===epoch)btn('retry').disabled=false}
   return;
  }
  school=next;const n=++epoch;btn('retry').disabled=false;reset();rows=[];ratings=new Map();details=new Map();panel.hidden=!school;controls.hidden=true;find('.filter-drawer').hidden=true;find('.filter-drawer').open=false;find('.catalog-search').hidden=true;list.replaceChildren();count.textContent='';btn('retry').hidden=btn('more').hidden=true;

  if(!school)return;
  const publicCourses=find('.public-courses'),publicBody=publicCourses.querySelector('div');
  publicBody.replaceChildren();publicCourses.open=false;publicCourses.hidden=next.id==='GMU';
  let publicLoaded=false,publicLoading=false;
  publicCourses.ontoggle=async()=>{
   if(!publicCourses.open||publicLoaded||publicLoading)return;
   publicLoading=true;publicBody.replaceChildren();
   node(publicBody,'p','KOCW에서 강의를 확인하고 있어요…');
   try{
    const items=await api('public-lectures',{school:next.id});
    if(school!==next)return;publicLoaded=true;publicBody.replaceChildren();
    node(publicBody,'p',items.length?'공개강의 이용자의 평가입니다. 해당 학기 개설 분반과 평가 대상이 다를 수 있습니다.':'이 학교 이름으로 확인된 공개강의가 없습니다.');
    for(const item of items){
     const line=node(publicBody,'p','');link(line,item.title,item.url);
     const rating=item.reviews?.[0];line.append(' · '+item.instructor+(item.term?' · '+item.term:'')+(rating?' · '+rating.score+'/'+rating.max+' ('+rating.count+'건)':' · 평점 미공개'));
    }
   }catch{if(school===next)publicBody.textContent='KOCW 조회 실패 · 닫았다 다시 열어 주세요.'}finally{publicLoading=false}
  };
  status.textContent=school.name+' 개설 자료를 찾고 있어요…';
  try{const result=await api('browse-courses',{school:school.id,korea:school.korea,refresh:force});
   if(n!==epoch)return;rows=result.rows;status.textContent=[school.name,result.scope,result.at&&'자료 확인 '+result.at.slice(0,10)].filter(Boolean).join(' · ');
   btn('retry').hidden=!result.canRefresh;btn('retry').textContent='최신 공식 분반 다시 찾기';controls.hidden=!rows.length;find('.filter-drawer').hidden=!rows.length;find('.catalog-search').hidden=!rows.length;render();
   if(result.checkAdditional&&!force){
    status.append(' · 추가 학기 검색 중');
    api('browse-courses',{school:next.id,korea:next.korea,refresh:true}).then(updated=>{
     if(n!==epoch)return;
     status.textContent=[next.name,updated.scope].filter(Boolean).join(' · ');
     if(updated.updated){rows=updated.rows;render()}
    }).catch(()=>{if(n===epoch)status.textContent=next.name+' · 저장된 공식 편람 표시 중 · 추가 자료 검색 실패'});
   }
   if(!rows.length){for(const s of result.sources||[])link(list,s.label,s.url);node(list,'p','공개 자료에서 확인할 수 있는 강좌가 없습니다.');if(school.domain)link(list,'학교 공식 개설 강좌 검색',google('site:'+school.domain+' 개설 분반 시간표'));btn('retry').hidden=false;
    const form=node(list,'form',''),label=node(form,'label','찾으려는 과목명'),input=node(label,'input','');input.required=true;input.maxLength=100;
    const lookup=node(form,'button','강의 내용·평가 찾기'),lookupResult=node(list,'div','');
    form.onsubmit=async(event)=>{
     event.preventDefault();const title=input.value.trim();if(!title)return;
     const picked=school;lookup.disabled=true;lookupResult.replaceChildren();node(lookupResult,'p','과목명으로 공개 자료를 확인하고 있어요…');
     try{const info=await api('course-detail',{school:picked.id,title});if(school!==picked)return;
      lookupResult.replaceChildren();node(lookupResult,'strong',title);node(lookupResult,'p',info.description||'확인한 교과목 설명이 없습니다.');
      if(info.description)link(lookupResult,'교과목 설명 출처',info.source);
      for(const v of info.reviews)link(lookupResult,v.name+' '+v.score+'/'+v.max+' · '+v.count+'건',v.url);
      if(!info.reviews.length)node(lookupResult,'p','확인된 공개 평점이 없습니다.');
      for(const v of info.sources||[])link(lookupResult,v.label,v.url);
      lookupLinks(lookupResult,{title});node(lookupResult,'small','과목명 검색 결과이며, 이번 학기 분반 개설 여부는 미확인입니다.');
     }catch{lookupResult.textContent='공개 자료를 확인하지 못했습니다. 다시 시도해 주세요.'}
     finally{lookup.disabled=false}
    };
   }
  }catch(e){if(n!==epoch)return;status.textContent=e.message;btn('retry').hidden=false}
 }
 for(const control of Object.values(f))control.addEventListener(control===f.query?'input':'change',()=>{
  scanVersion++;btn('scan').disabled=false;limit=12;if(control===f.query){searchVersion++;words=[];message.textContent='';btn('expand').disabled=false}render();if(f.rating.value)scan();
 });
 btn('clear').onclick=()=>{reset();render()};btn('more').onclick=()=>{limit+=24;render()};btn('retry').onclick=()=>select(school,true);
 btn('expand').onclick=async()=>{
  const interest=f.query.value.trim();if(!interest){f.query.focus();return}
  const v=++searchVersion;btn('expand').disabled=true;message.textContent='로컬 AI가 관련 검색어를 찾고 있어요…';
  try{const result=await api('course-interest',{interest});if(v!==searchVersion)return;words=[...new Set([...result.words,...result.words.flatMap(w=>w.split(/\s+/)).filter(w=>w.length>=2&&!['관련','기반','개론','입문','이해','연구','및'].includes(w))])];message.textContent='관련 검색어 · '+words.join(', ');render()}
  catch{if(v===searchVersion)message.textContent='로컬 AI를 사용할 수 없어 입력한 검색어로 찾았습니다.'}
  finally{if(v===searchVersion)btn('expand').disabled=false}
 };
 window.addEventListener('browse-planned-course',async({detail})=>{
  const id=detail.school==='DISCOVERY'?detail.schoolName:detail.school;
  let target=locations.find(s=>s[3]===id||s[2]===id||campusInfo.get(s)?.base===id);
  if(!target)return;
  window.dispatchEvent(new CustomEvent('show-course-page',{detail:target[2]}));
  await select({id:target[3],name:target[2],domain:target[4],domestic:target[0]==='한국 대학',korea:target[3]==='GMU'&&target[0]==='한국 대학'});
  if(school?.name!==target[2]||document.getElementById('coursesPage').hidden)return;
  reset();f.query.value=detail.title;render();panel.scrollIntoView({block:'start'});
 });
 window.addEventListener('explore-school',e=>select(e.detail));
})();
