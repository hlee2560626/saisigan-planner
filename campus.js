const el=id=>document.getElementById(id);
function schoolName(school){
 const labels={'cau.ac.kr':'중앙대학교','knou.ac.kr':'한국방송통신대학교','gmu.edu':'조지메이슨대학교','kaist.ac.kr':'한국과학기술원','koreatech.ac.kr':'한국기술교육대학교'};
 return labels[school.domain]??school.name;
}
const schoolDomain=new URLSearchParams(location.search).get('domain');
if(schoolDomain&&/^[a-z0-9.-]+$/.test(schoolDomain)){
 el('schoolContext').hidden=false;el('schoolContext').textContent='선택한 학교 이메일 · @'+schoolDomain;
 el('email').placeholder='name@'+schoolDomain;
}
let challenge=null,mailReady=null;
function showMailState(){
 el('mailState').textContent=mailReady===null?'메일 발송 가능 여부를 확인하고 있습니다.':mailReady?'이 주소로 10분간 유효한 인증 코드를 보냅니다.':'도메인을 확인했습니다. 현재 메일 발송을 이용할 수 없습니다.';
 el('send').disabled=mailReady!==true;
}
async function api(path,data){
 const response=await fetch('/api/'+path,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{cache:'no-store'});
 const result=await response.json();if(!response.ok)throw Error(result.error);return result;
}
function action(id,event,fn){
 el(id).addEventListener(event,async e=>{
  e.preventDefault();el('notice').textContent='';
  const button=e.currentTarget.tagName==='FORM'?e.currentTarget.querySelector('button'):e.currentTarget;
  button.disabled=true;try{await fn()}catch(err){el('notice').textContent=err.message}finally{button.disabled=false}
 });
}
async function refresh(){
 const {user,mailReady:ready}=await api('me');mailReady=!!ready;showMailState();
 el('guest').hidden=!!user;el('home').hidden=!user;
 el('record').replaceChildren();if(!user)return;
 el('identity').textContent=user.email+' · 이메일 인증 완료';el('campus').textContent=schoolName(user.school);
 el('state').textContent=user.profile?'학교에서 이수 정보를 불러왔습니다.':user.connected?'학사 정보 조회에 동의하면 내 이수 과목과 남은 요건이 표시됩니다.':'이 학교는 이메일 인증을 지원합니다. 학사 시스템 연결은 준비 중입니다.';
 el('connect').hidden=!user.connected;
 if(schoolDomain&&user.school.domain!==schoolDomain){
  el('state').textContent='현재 로그인한 학교가 선택한 학교와 다릅니다. 로그아웃 후 @'+schoolDomain+' 계정으로 인증하세요.';
  el('connect').hidden=true;return;
 }
 if(user.profile){
  const p=user.profile;
  for(const [title,rows] of [[p.major+' · '+p.catalogYear,[]],['이수 과목',p.courses],['남은 요건',p.remaining]]){
   const h=document.createElement('h2');h.textContent=title;el('record').append(h);
   const ul=document.createElement('ul');for(const text of rows){const li=document.createElement('li');li.textContent=text;ul.append(li)}el('record').append(ul);
  }
 }
}
el('email').oninput=()=>{challenge=null;el('verify').hidden=true;el('found').hidden=true;el('notice').textContent=''};
action('login','submit',async()=>{
 const email=el('email').value, {school}=await api('school',{email});if(email!==el('email').value)return;
 if(schoolDomain&&school?.domain!==schoolDomain){el('found').hidden=true;throw Error('선택한 대학의 @'+schoolDomain+' 이메일을 입력하세요.')}
 el('found').hidden=!school;
 if(!school)throw Error('등록된 대학 도메인을 찾지 못했습니다. 학교가 발급한 주소를 확인하세요.');
 el('schoolName').textContent=schoolName(school);
 showMailState();
});
el('login').querySelector('button').disabled=false;
action('send','click',async()=>{
 const email=el('email').value;const data=await api('code',{email});if(email!==el('email').value)return;
 challenge=data.challenge;el('verify').hidden=false;el('notice').textContent='코드를 보냈습니다.';el('code').focus();
});
action('verify','submit',async()=>{await api('verify',{challenge,code:el('code').value});el('code').value='';await refresh()});
action('connect','click',async()=>{const {location:url}=await api('connect',{});location.assign(url)});
action('exit','click',async()=>{await api('logout',{});el('login').reset();el('found').hidden=el('verify').hidden=true;await refresh()});
if(location.protocol==='file:'){el('login').hidden=true;el('notice').textContent='학교 인증은 실행 중인 앱에서 이용하세요.';const a=document.createElement('a');a.href='http://localhost:4186';a.textContent='학교 인증 화면 열기';el('guest').append(a)}else refresh().catch(()=>{mailReady=false;showMailState();el('notice').textContent='인증 서버에 연결할 수 없습니다.'});

