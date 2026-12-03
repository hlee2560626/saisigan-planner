import {buildPath,routeFrom} from './kaist-path.mjs';



const readData=async name=>(await fetch(new URL(name,import.meta.url))).json();
const catalog=await readData('kaist-courses.json');
const saved=await readData('kaist-spring.json');
const source='https://otl.kaist.ac.kr/api/lectures?year=2027&semester=1';
const normalize=s=>s.normalize('NFKC').toUpperCase().replace(/[.\s]/g,'');
const aliases=new Map();
for(const [code,record] of Object.entries(catalog)){
 for(const alias of [code,record.old_old_code])if(alias)aliases.set(normalize(alias),code);
}
export async function openings(){return {...saved,live:false}}
const codePattern=/\b([A-Z]{2,5})\s*\.?\s*(\d{5}|\d{3})\b/gi;
export function parseKaist(text){
 const rows=text.normalize('NFKC').split(/\r?\n/);
 const eligibleNames=Object.entries(catalog).flatMap(([code,r])=>[r.title,r.title_en].filter(Boolean).map(title=>[code,normalize(title)])).sort((a,b)=>b[1].length-a[1].length);
 const unresolved=[];
 const normalized=rows.map(line=>{
  if(/\b[A-Z]{2,5}\s*\.?\s*(?:\d{3}|\d{5})\b/i.test(line)||!/(?:^|\s)(?:[ABCD][+0-]?|[FSPWU]|IP|PASS|FAIL)\s*$/i.test(line))return line;
  const compact=normalize(line),match=eligibleNames.find(([,title])=>title.length>=4&&compact.includes(title));
  if(match)return match[0]+' '+line;
  unresolved.push(line.trim().slice(0,100));return line;
 }).join('\n'),passed=new Map(),pending=new Set(),unclear=new Set(unresolved),categories=new Map();
 const identity=normalized.match(/(?:입학년도|입학연도|학번|Student\s*(?:ID|No\.?))\s*[:：]?\s*((?:19|20)\d{2})/i);
 if(identity&&+identity[1]<2023)throw Error('현재 연결한 이수요건은 2023학년도 이후 입학생용입니다.');
 const major=normalized.match(/(?:^|\n)\s*(?:주전공|학과|학부|Department|Major)\s*[:：]?\s*([^\n]+)/i)??normalized.match(/(?:^|\n)\s*(전산학부|바이오및뇌공학과)\s*(?:\n|$)/);
 if(!major)throw Error('성적표 머리글에서 주전공 또는 학과를 확인할 수 없습니다.');
 const computing=!!major&&/전산학부|School of Computing|Computer Science/i.test(major[1]);
 if(major&&!computing&&!/바이오\s*및\s*뇌공학|bio\s*(?:and|&)\s*brain/i.test(major[1]))throw Error('한국과학기술원 바이오및뇌공학과와 전산학부를 지원합니다. 성적표의 전공 표기가 다릅니다.');
 const matches=[...normalized.matchAll(codePattern)];
 for(const [i,m] of matches.entries()){
  const code=aliases.get(normalize(m[0]))??(m[1].toUpperCase()+'.'+m[2]);
  const chunk=normalized.slice(m.index+m[0].length,matches[i+1]?.index??normalized.length).split(/\n\s*\n/)[0].slice(0,280);
  const grades=[...chunk.split(/(?:총\s*취득|누적\s*취득|Total Credits)/i)[0].matchAll(/(?:^|[\s|,;])([ABCD][+0-]?|F|W|U|S|P|IP|I|R|PASS|FAIL)(?=$|[\s|,;])/gi)];
  const grade=grades.at(-1)?.[1]?.toUpperCase();
  if(!grade){unclear.add(code);continue}
  if(['I','IP'].includes(grade)){pending.add(code);continue}
  if(['F','W','U','FAIL','R'].includes(grade))continue;
  const hours=chunk.match(/(?:^|\s)(\d(?:\.\d+)?)\s*(?:학점)?\s*(?=[ABCD][+0-]?\b|[PS]\b)/i);
  const type=chunk.match(/기초필수|교양필수|인문사회선택/)?.[0];if(type)categories.set(code,type);
  const units=catalog[code]?.au?0:Number(hours?.[1]??catalog[code]?.credit??0);
  passed.set(code,code==='BIS.93000'?(passed.get(code)??0)+units:units);
  pending.delete(code);unclear.delete(code);
 }
 if(!passed.size&&!pending.size)throw Error('과목번호와 성적을 함께 읽지 못했습니다. 과목별 성적이 보이는 PDF 또는 TXT를 확인하세요.');
 const total=normalized.match(/(?:누적\s*취득\s*학점|총\s*취득\s*학점|Total\s+(?:Earned\s+Credits|Credits\s+Earned))\s*[:：]?\s*(\d+(?:\.\d+)?)/i);
 return {passed,pending,unclear,categories,total:total?Number(total[1]):null,identity:identity?.[1],major:computing?'전산학부':major?'바이오및뇌공학과':null};
}
export async function analyzeKaist(input,extracted){
 const text=extracted;
 const history=parseKaist(text),snapshot=await openings(),track=routeFrom(text,input.track);
 if(history.major==='전산학부'){
  if(track.route!=='advanced')throw Error('전산학부 주전공은 심화전공 이수 경로를 지원합니다.');
  track.route='csAdvanced';
 }
 const gpa=text.match(/(?:누적\s*평점(?:평균)?|총평점평균|Cumulative GPA)\s*[:：]?\s*([0-4]\.\d+)/i);
 const checks=['윤리·안전 및 영어 인증은 학교 확인 대상'];
 if(!gpa)checks.push('누적 평점 미확인 · 2.0 이상 가정');
 else if(Number(gpa[1])<2)checks.push('현재 누적 GPA '+gpa[1]+' · 졸업 전 2.0 이상 도달 조건');
 if(history.unclear.size)checks.push('판독 보류 과목 '+history.unclear.size+'개 · 예상 학기 변동 가능');
 const paths={ideal:buildPath(history,snapshot,true,track),open:buildPath(history,snapshot,false,track)};
 // Every open-seat plan is also feasible when the seat filter is lifted.
 if(paths.open.end!==null&&(paths.ideal.end===null||paths.open.end<paths.ideal.end))paths.ideal=paths.open;
 const delta=paths.ideal.end===null||paths.open.end===null?null:paths.open.end-paths.ideal.end;
 return {scenario:{passed:[...history.passed],pending:[...history.pending],unclear:[...history.unclear],total:history.total,track,checks,rows:snapshot.rows,at:snapshot.at},paths,delta,checks,at:snapshot.at,live:snapshot.live,count:snapshot.rows.length,total:history.total,passed:[...history.passed.keys()],unclear:[...history.unclear],cohort:history.identity??null,major:history.major};
}

