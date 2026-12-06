// A row from a prior institution/major only counts under its destination decision.
export function historyFile(profile, rows){
 const {school,major,year,transfer,changed,level,semesters}=profile;
 if(!school?.trim()||!major?.trim()||!/^\d{4}$/.test(year))throw Error('현재 학교, 전공, 적용 교육과정 연도를 입력하세요.');
 if(transfer&&school.includes('방송')&&semesters==='')throw Error('현재 방송대에서 등록한 학기 수를 입력하세요.');
 if(transfer&&school.includes('방송')&&!['2','3'].includes(level))throw Error('방송대 편입학년을 선택하세요.');
 const gmu=/조지메이슨|George Mason|GMU/i.test(school);
 const lines=[school,'주전공: '+major,'학번: '+year];
 if(gmu)lines.push('Major: '+major,'Catalog Year: '+year);
 if(transfer&&school.includes('방송'))lines.push(level+'학년 편입');
 if(semesters!=='')lines.push('등록학기: '+semesters);
 if(profile.changeYear)lines.push('학적변동연도: '+profile.changeYear);
 if(school.replace(/\s/g,'')==='서울대학교')rows=resolveSnuAttempts(rows);
 const earned=new Map(),decisions=[],groups=new Map();
 let pending=0;
 for(const r of [...rows].sort((a,b)=>Number(a.origin!=='current')-Number(b.origin!=='current'))){
  if(!r.title.trim())throw Error('각 과목의 이름을 입력하세요.');
  if(r.origin==='unconfirmed')throw Error(r.title+'의 수강 당시 소속을 선택하세요.');
  const prior=r.origin!=='current';
  if(prior&&['pending','denied'].includes(r.decision)){
   if(r.decision==='pending')pending++;
   decisions.push(r.title+' · '+(r.decision==='pending'?'인정 심사 중':'불인정')+' · 미산입');continue;
  }
  const source=(r.from?.trim()?r.from.trim()+' · ':'')+r.title;
  const mapped=prior&&r.decision==='equivalent',general=prior&&['credit','area'].includes(r.decision),area=prior&&r.decision==='area';
  if(area&&!['전공','교양'].includes(r.category))throw Error('영역 인정학점의 이수구분을 전공 또는 교양으로 선택하세요.');
  if(area&&(gmu||/KAIST|한국과학기술원|한국기술교육/.test(school)))throw Error('이 학교는 현재 대체과목 인정과 총학점 인정으로 입력할 수 있습니다.');
  if(mapped&&!r.equivalent.trim())throw Error('대체 인정 과목의 현재 학교 과목명을 입력하세요.');
  const title=mapped?r.equivalent.trim():r.title.trim(),code=(mapped?r.equivCode:r.code).trim();
  if((gmu||/KAIST|한국과학기술원|한국기술교육/.test(school))&&!general&&!code)throw Error(title+'의 현재 학교 과목코드를 입력하세요.');
  const h=Number(r.hours);if(!r.hours.trim()||!Number.isFinite(h)||h<0||h>(general?200:9))throw Error(title+'의 학점을 확인하세요.');
  const grade=general?r.grade||'P':r.grade;
  if(!grade)throw Error(title+'의 성적 또는 수강 중 여부를 선택하세요.');
  if(prior&&['IP','F','W','U','NP','NC'].includes(grade))throw Error(title+'의 인정 상태와 성적을 확인하세요.');
  const key=(general?'credit:'+r.origin+':'+(r.from||'')+':'+r.title+':'+(area?r.category:''):(code||title)).replace(/\s/g,'').toUpperCase();
  if(!['IP','F','W','U','NP','NC'].includes(grade)){
   if(earned.has(key)&&prior){decisions.push(r.title+' · 같은 인정 과목 중복 제외');continue}
   earned.set(key,{h,category:general&&!area?'':r.category,general});
  }
  if(prior)decisions.push(source+' → '+(area?r.category+' 영역':general?'총학점만':title)+' · '+h+'학점');
  if(general)continue;
  if(r.term&&(!prior||gmu))lines.push(r.term);
  if(gmu)lines.push(r.origin==='transfer'?'Transfer Credit':'Institution Credit');
  const label=[gmu?'':r.category,code,title].filter(Boolean).join(' ');
  if(!gmu&&school.replace(/\s/g,'')!=='서울대학교'&&['NC','NP','U'].includes(grade))continue;
  lines.push(label+' '+h+' '+(gmu?({'A0':'A','B0':'B','C0':'C','D0':'D','P':'S'}[grade]||grade):grade));
 }
 if(!rows.length)throw Error('이수 과목이나 인정 심사 중인 과목을 한 개 이상 입력하세요.');
 let total=0;
 for(const {h,category} of earned.values()){total+=h;const k=category.startsWith('전공')?'전공':category.startsWith('교양')?'교양':'';groups.set(k,(groups.get(k)||0)+h)}
 lines.push('총 취득학점: '+total);
 if(school.includes('방송')&&[...earned.values()].every(r=>r.category||r.general))for(const k of ['전공','교양'])lines.push(k+'학점: '+(groups.get(k)||0));
 const creditOnly=[...earned.values()].reduce((n,r)=>n+(r.general?r.h:0),0);
 if(creditOnly)lines.push('과목 미지정 인정학점: '+creditOnly);
 for(const category of ['전공','교양']){
  const h=[...earned.values()].reduce((n,r)=>n+(r.general&&r.category===category?r.h:0),0);
  if(h)lines.push('과목 미지정 '+category+' 인정학점: '+h);
 }
 if(gmu)lines.push('Overall Earned Credits: '+total);
 const conditional=pending>0||changed||transfer&&!school.includes('방송');
 return {text:lines.join('\n'),total,pending,decisions,conditional};
}
export function parseHistoryRows(text){
 const rows=[],rest=[];let term='';
 for(const original of text.normalize('NFKC').split(/\r?\n/)){
  let line=original.trim();if(!line)continue;
  const prefix=line.match(/^(20\d{2}\s*(?:학년도|년|[-.])\s*[12](?:\s*학기)?)\s+(.+)/);
  if(prefix){term=prefix[1];line=prefix[2]}
  if(/^(?:20\d\d\s*(?:년|학년도|[-.])\s*[12]\s*학기|(?:Fall|Spring|Summer) 20\d\d)$/i.test(line)){term=line;continue}
  const m=line.match(/^(.+?)\s+(\d(?:\.\d+)?)\s*(?:학점\s*)?([A-D][+0-]?|F|IP|P|S|W|U|NP|NC|수강중)(?:\s+\d\.\d+)?$/i);
  if(!m){rest.push(original);continue}
  const name=m[1].replace(/^(전공필수|전공선택|교양필수|교양선택|전필|전선|교선|교필|전공|교양|일반선택)\s+/,'');
  const code=name.match(/^(?:M?\d{3,4}\.\d{3,6}[A-Z]?|[a-z]{2,6}[ .-]?\d{3,5}[a-z]?|\d{5,7})\b/i)?.[0]||'';
  rows.push({title:name.slice(code.length).trim()||code,code,category:m[1]===name?'':m[1].slice(0,-name.length).trim(),hours:m[2],grade:m[3]==='수강중'?'IP':m[3].toUpperCase(),term});
 }
 return {rows,rest};
}

export function recognizedCredits(text){
 const read=label=>Number(text.match(new RegExp('^과목 미지정 '+label+'인정학점: (\\d+(?:\\.\\d+)?)$','m'))?.[1]||0);
 return {total:read(''),major:read('전공 '),general:read('교양 ')};
}

// Seoul National University retains the final graded attempt, including a failing one.
export function resolveSnuAttempts(rows){
 const groups=new Map(),others=[];
 const equivalents=new Map([
  ['251.320','M1338.003000'],['251.209','M1338.004000'],['251.103','M2171.001900']
 ]);
 for(const row of rows){
  if((row.origin && row.origin!=='current')||row.grade==='W'){others.push(row);continue}
  const id=(equivalents.get(row.code)||row.code||row.title).replace(/\s/g,'').toUpperCase();
  if(!groups.has(id))groups.set(id,[]);
  groups.get(id).push(row);
 }
 const rank=r=>{const m=r.term?.match(/(20\d{2})\D+([12])/);return m?Number(m[1])*10+Number(m[2]):null};
 for(const attempts of groups.values()){
  const graded=attempts.filter(r=>r.grade!=='IP');
  if(graded.length>1&&(graded.some(r=>rank(r)===null)||new Set(graded.map(rank)).size!==graded.length))
   throw Error(attempts[0].title+'의 재수강 순서를 확인할 수 없습니다. 직접 입력에서 각 수강 학기를 확인하세요.');
  graded.sort((a,b)=>rank(b)-rank(a));
  if(graded.slice(1).some(r=>rank(r)>=20061&&/^(?:A|B|S$|P$)/.test(r.grade)))
   throw Error(attempts[0].title+'의 종전 성적이 서울대 재수강 기준(C+ 이하 또는 U)에 해당하지 않습니다. 동일·대체 과목 여부와 학교의 최종 성적 기록을 확인하세요.');
  if(graded.length)others.push(graded[0]);
  if(attempts.some(r=>r.grade==='IP'))others.push(attempts.find(r=>r.grade==='IP'));
 }
 return others;
}
