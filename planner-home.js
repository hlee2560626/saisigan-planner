(()=>{
 const by=id=>document.getElementById(id);
 const input=by('schoolQuery'),choices=by('schoolChoices'),feedback=by('schoolFeedback');
 const nav=document.querySelector('.home-nav'),links=[...nav.querySelectorAll('a')];
 const defaults=['중앙대학교','서울대학교','부산대학교','경북대학교'];
 let picked='';
 function show(focus=false){
  const browsing=location.hash==='#courses';
  by('planPage').hidden=browsing;by('coursesPage').hidden=!browsing;
  for(const a of links){if(a.hash===(browsing?'#courses':'#plan'))a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')}
  by('homeHeading').textContent=browsing?'강좌 둘러보기':'수강 계획 짜기';
  by('homeLead').textContent=browsing?'학교를 고르면 개설 강좌와 공개된 수강평을 볼 수 있어요.':'성적표를 올리거나 들은 과목을 직접 입력하면 남은 졸업요건과 시간표를 확인할 수 있어요.';
  if(focus)by('homeHeading').focus({preventScroll:true});
 }
 function choose(row){
  picked=row[2];input.value=picked;render();
  feedback.textContent=picked+' 선택됨';
  window.dispatchEvent(new CustomEvent('explore-school',{detail:{id:row[3],name:row[2],domain:row[4],domestic:row[0]==='한국 대학',korea:row[3]==='GMU'&&row[0]==='한국 대학'}}));
 }
 function render(){
  const q=input.value.trim().toLowerCase().replace(/\s/g,'');
  const matches=q?locations.filter(r=>r[2].toLowerCase().replace(/\s/g,'').includes(q)||r[3].toLowerCase()===q):defaults.map(n=>locations.find(r=>r[2]===n)).filter(Boolean);
  choices.replaceChildren();
  if(picked&&input.value===picked)return;
  for(const row of matches.slice(0,8)){
   const b=document.createElement('button');b.type='button';b.textContent=row[2];
   b.onclick=()=>choose(row);choices.append(b);
  }
  feedback.textContent=q?(matches.length?'검색 결과 '+matches.length+'곳':'일치하는 학교가 없습니다. 학교 이름의 일부만 입력해 보세요.'):'';
 }
 input.oninput=()=>{
  if(picked)window.dispatchEvent(new CustomEvent('explore-school',{detail:null}));
  picked='';render();
 };
 input.onkeydown=e=>{if(e.isComposing)return;if(e.key==='ArrowDown')choices.querySelector('button')?.focus();if(e.key==='Enter')choices.querySelector('button')?.click()};
 window.addEventListener('school-directory-ready',render);
 window.addEventListener('hashchange',()=>show(['#plan','#courses',''].includes(location.hash)));
 window.addEventListener('show-course-page',e=>{location.hash='courses';picked=input.value=e.detail;render();feedback.textContent=picked+' 선택됨';show()});
 by('autoSchool').addEventListener('click',()=>{by('schoolSetup').open=false});
 if(treeInputs[0].value)by('schoolSetup').open=true;
 // The directory loads asynchronously and can restore a partly selected school.
 window.addEventListener('school-directory-ready',()=>{if(treeInputs[0].value)by('schoolSetup').open=true});
 const dialog=by('accountDialog'),accountFrame=dialog.querySelector('iframe');
 function syncAccount(){
  const address=history.state?.accountPath;
  if(address){
   const url=new URL(address,location.href);
   if(url.origin!==location.origin)return;
   if(accountFrame.getAttribute('src')!==url.href)accountFrame.src=url.href;
   if(!dialog.open)dialog.showModal();
  }else if(dialog.open)dialog.close();
 }
 for(const link of document.querySelectorAll('[data-account]'))link.addEventListener('click',event=>{
  if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  event.preventDefault();
  history.pushState({...history.state,accountPath:link.href},'');
  syncAccount();
 });
 by('closeAccount').onclick=()=>history.back();
 dialog.addEventListener('cancel',event=>{event.preventDefault();history.back()});
 window.addEventListener('popstate',syncAccount);
 syncAccount();
 render();show();
})();
