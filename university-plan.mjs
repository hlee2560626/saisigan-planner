import {readTranscriptText} from './transcript.mjs';
import {analyzeKaist} from './kaist.mjs';
import {knouPlan} from './knou-plan.mjs';
import {koreaTech} from './domestic-plan.mjs';
import {cauPlan,cauMajorRoute,nonstandardCauRecord} from './cau-plan.mjs';
import {hanseoPlan} from './hanseo-plan.mjs';
import {discoverPlan,mentionsDifferentCampus,matchesOtherListedMajor} from './discovered-plan.mjs';
const schools={HANSEO:/한서\s*대학교|Hanseo University/i,CAU:/중앙\s*대학교|Chung[ -]?Ang University/i,KNOU:/한국\s*방송\s*통신\s*대|Korea National Open University|\bKNOU\b/i,KAIST:/한국\s*과학\s*기술원|카이스트|\bKAIST\b|Korea Advanced Institute of Science/i,KOREATECH:/한국\s*기술\s*교육\s*대|코리아텍|\bKOREATECH\b|Korea University of Technology and Education/i,GMU:/조지\s*메이슨|George Mason University|\bGMU\b/i};
export async function universityPlan(input,programs){
 let text=(await readTranscriptText(input)).normalize('NFKC');
 if(input.ocrUsed)return {ocrReview:true,text};
 if(!input.reviewedHistory&&/(?:[23]\s*학년\s*편입|편입(?:학년|학|생)|학사편입|일반편입|전과생|(?:입학구분|학적변동)\s*[:：]\s*(?:편입|전과)|전과\s*(?:전공|일자|학과|승인|전\s*학과|후\s*학과)|전적대(?:학)?\s*[:：]|^\s*전과\s*$|^\s*이전\s*(?:전공|학과)\s*[:：])/m.test(text)){
  return {historyReview:true,text};
 }
 const matches=Object.keys(schools).filter(k=>schools[k].test(text));
 const selectedBusiness=input.selectedCampus==='중앙대학교'&&['경영학부','경영학부(경영학전공)'].includes(input.selectedMajor);
 const hint=selectedBusiness?'CAU':schools[input.school]?input.school:null;
 if(!input.reviewedHistory&&matches.length>1)return {historyReview:true,text};
 if(matches.length>1||hint&&matches.length&&hint!==matches[0])throw Error('성적표의 학교와 선택한 학교를 확인해 주세요.');
 const school=matches[0]??hint;
 let cohort=Number(text.match(/(?:학\s*번|입\s*학\s*(?:[연년]도|일자?|년월일)|Student\s*(?:ID|No\.?)|Admission Year|Catalog (?:Year|Term))\s*[:：#]?\s*(?:Fall\s+|Spring\s+)?(20\d{2})/i)?.[1]??text.match(/(20\d{2})\s*학번/)?.[1])||null;
 const route=['편입','전과','편입·전과'].includes(input.historyRoute)?input.historyRoute:null;
 const selected=String(input.selectedCampus||'').trim(),major=String(input.selectedMajor||'').trim();
 if((selected==='중앙대학교'||hint==='CAU')&&major.endsWith('대학'))throw Error('단과대학 아래의 실제 학부·전공을 선택하세요. 경영학전공은 경영학부를 선택하세요.');
 if(selected&&major&&!hint&&input.school!=='auto'){
  if(mentionsDifferentCampus(text,selected)&&!text.replace(/\s/g,'').includes(selected.replace(/\s/g,'')))throw Error('성적표의 학교와 선택한 학교가 다릅니다.');
  const printed=text.match(/^\s*(?:주전공|학과|Major)\s*[:：]\s*(.+)$/im)?.[1]?.trim();
  const normalize=name=>name.replace(/\s/g,'').toLowerCase();
  if(printed&&!(selected==='중앙대학교'&&printed.endsWith('대학'))&&!normalize(printed).includes(normalize(major))&&!normalize(major).includes(normalize(printed)))throw Error('성적표에 표시된 전공과 선택한 전공이 다릅니다. 전공 선택을 확인하세요.');
  if(!cohort&&!input.confirmedYear)return {needsYear:true};
  cohort=cohort||Number(input.confirmedYear);
  text+='\n'+selected+'\n주전공: '+major;
 }
 if(hint==='CAU'&&['경영학부','경영학부(경영학전공)'].includes(input.selectedMajor)&&!route){
  const header=text.match(/^[ \t]*(?:주전공|학과(?:[·/]전공)?|전공)[ \t]*[:：][ \t]*([^\r\n]+)/m)?.[1]?.trim();
  if(header){
   const name=header.replace(/\s/g,'').replace(/^경영경제대학/,'').replace(/^[·/():-]+|[·/():-]+$/g,'');
   if(matchesOtherListedMajor('중앙대학교',header.replace(/경영\s*경제\s*대학/g,'').trim(),['경영학부','경영학부(경영학전공)'])||/글로벌금융전공|지식경영학부/.test(name))throw Error('성적표의 학과·전공이 '+header+'로 표시됩니다. 해당 전공을 선택하거나 판독 내용을 확인하세요.');
   if(name&&!/^(?:경영학부|경영학전공|경영학과|경영학부[(/·-]?경영학전공)$/.test(name)&&input.confirmedMajor!==major)return {needsMajor:true,printedMajor:header,major};
  }
  if(!matches.length&&mentionsDifferentCampus(text,'중앙대학교'))throw Error('성적표에 다른 대학명이 있습니다. 선택한 학교를 확인하세요.');
  text+='\n중앙대학교\n주전공: '+input.selectedMajor;
  if(!cohort&&!input.confirmedYear)return {needsYear:true,minYear:2015,maxYear:2026};
  const year=cohort||Number(input.confirmedYear);
  if(!Number.isInteger(year)||year<2015||year>2026)throw Error('현재 중앙대 경영학부 계산 기준은 2015~2026학번입니다.');
  if(!nonstandardCauRecord(text.replace(/^\s*(?:복수|이중)\s*전공[^\n]*$/gm,''))){
   const cauRoute=cauMajorRoute(text)||input.snuAnswers?.cauRoute;
   if(!['single','double'].includes(cauRoute))return {needsCauRoute:true};
   try{return cauPlan(text,year,{...input.snuAnswers,cauRoute})}catch(error){
    if(error.message.includes('과목명·학점·성적 행'))return {historyReview:true,text:'입학연도: '+year+'\n'+text};
    throw error;
   }
  }
 }
 if(route&&school&&school!=='GMU'&&(school!=='KNOU'||route!=='편입'))return discoverPlan(text,null,cohort,route,input.snuAnswers);
 if(!school||input.school&&input.school!=='auto'&&!schools[input.school])return discoverPlan(text,input.school,cohort,route,input.snuAnswers);
 try{
 if(school==='HANSEO')return hanseoPlan(text,cohort);
 if(school==='CAU')return cauPlan(text,cohort,input.snuAnswers);
 if(school==='KOREATECH'||school==='KNOU'){
  const calculate=school==='KNOU'?knouPlan:koreaTech;
  const report=calculate(text,cohort);
  const variants={reviews:report.paths};
  for(const interest of ['analyst','ml','engineer','science']){
   variants[interest]=calculate(text,cohort,{priority:'career',interest}).paths;
  }
  return {school,...report,variants};
 }
 if(school==='KAIST'){
  if(!/전산학부|School of Computing|Computer Science|바이오\s*및\s*뇌공학|bio\s*(?:and|&)\s*brain/i.test(text)||!cohort)throw Error('한국과학기술원은 바이오및뇌공학과 또는 전산학부와 2023학번 이후 입학 정보가 표시된 성적표를 지원합니다.');
  return {school,...await analyzeKaist(input,text)};
 }
 }catch(error){
  if(!/지원|단일 심화 과정|주전공과 신입학|2023~2026학번|2023학번|2015~2026학번/.test(error.message))throw error;
  return discoverPlan(text,null,cohort,route,input.snuAnswers);
 }
 const lines=text.split(/\r?\n/).filter(l=>/major|program|degree|전공|학과|Computational and Data Sciences/i.test(l)&&!/minor|부전공/i.test(l));
 const candidates=programs.filter(p=>lines.some(l=>l.toLowerCase().includes(p.name.split(',')[0].toLowerCase())));
 const program=candidates.length===1?candidates[0]:candidates.find(p=>lines.some(l=>l.toLowerCase().includes(p.name.toLowerCase())));
 const year=Number(text.match(/(?:catalog\s*(?:term|year)?|적용\s*요람)\s*[:：]?\s*(?:Fall\s*|Spring\s*)?(20\d{2})/i)?.[1])||null;
 if(year&&year!==2023)throw Error('조지메이슨대학교 계획기는 2023–24학년도 요람을 지원합니다. 성적표에 다른 요람 연도가 표시되어 있습니다.');
 return {school,program:program?.id??null,year};
}
