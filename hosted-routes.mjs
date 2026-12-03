const cached=new Map();
function asset(name){
 if(!cached.has(name))cached.set(name,fetch(new URL(name+'.json',import.meta.url)).then(r=>r.json()).catch(e=>{cached.delete(name);throw e}));
 return cached.get(name);
}
export async function handle(route,input){
 if(route==='config')return {model:'기기 내 AI',local:false,mobile:null};
 if(route==='me')return {mailReady:false,user:null};
 if(route==='phone-view')return {view:null};
 if(route==='sections')return asset('degree-data');
 if(route==='school'){
  const domain=String(input.email).toLowerCase().split('@')[1];
  const match=(await asset('universities')).find(([,ds])=>ds.some(d=>domain===d||domain?.endsWith('.'+d)));
  return {school:match?{domain:match[1].find(d=>domain===d||domain.endsWith('.'+d)),name:match[0]}:null};
 }
 if(route==='history-text')return {text:await (await import('./browser-io.mjs')).readTranscriptText(input)};
 if(route==='university-plan')return (await import('./university-plan.mjs')).universityPlan(input,await asset('programs'));
 if(route==='kaist-plan')return (await import('./kaist.mjs')).analyzeKaist(input,await (await import('./browser-io.mjs')).readTranscriptText(input));
 if(route==='transcript')return (await import('./transcript.mjs')).analyzeTranscript(input);
 if(route==='browse-courses')return (await import('./course-browser.mjs')).courseList(input,await asset('korean-campuses'),input.school==='GMU'?await asset('degree-data'):{});
 if(route==='course-detail')return (await import('./course-browser.mjs')).courseDetail(input,await asset('korean-campuses'));
 if(route==='course-interest')return (await import('./course-browser.mjs')).interestTerms(input);
 if(route==='major-analysis'){
  const program=(await asset('programs')).find(p=>p.id===input.major);if(!program)throw Error('전공을 선택하세요.');
  return (await import('./transcript.mjs')).analyzeMajor(program,input);
 }
 if(route==='review-analysis')return (await import('./transcript.mjs')).analyzeReviews(input);
 if(route==='plan-explanation')return (await import('./browser-io.mjs')).ask('두 계획의 조건과 예상 시점을 한국어로 비교하세요.',input,{type:'object',properties:{summary:{type:'string'}},required:['summary']});
 if(route==='public-reviews'||route==='public-lectures')throw Error('공개판에 실시간 강의평 검색 서버가 연결되지 않았습니다.');
 if(route==='registration-image')throw Error('공개판에서는 등록 표의 텍스트 또는 CRN을 붙여넣어 주세요.');
 if(route==='transcript-preview')return (await import('./preview.mjs')).preview(input);
 throw Error('이 기능에는 학교 또는 서버 연결이 필요합니다.');
}
