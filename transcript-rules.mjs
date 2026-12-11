// GMU AP.3.1 and AP.3.3, 2023–24 catalog. A course pass and a prerequisite grade are separate decisions.
const grades=/^(?:[ABC][+-]?|D|F|S|NC|XS|XP|XN|IN|AB|IP|W|WE|WM|AW|AU)$/;
const course=/^\s*([A-Z]{2,6})\s*(\d{3}[A-Z]?)\b/;
const campusNames={'mason korea':'Mason Korea','korea':'Mason Korea','fairfax':'Fairfax','arlington':'Arlington','scitech':'SciTech - Prince William','sci-tech':'SciTech - Prince William','online':'Online'};
const named=s=>campusNames[s.trim().toLowerCase()]??null;
export function standing(grade){
 if(/^(?:[ABC][+-]?|D|S|XS|XP)$/.test(grade))return 'passed';
 if(/^(?:F|NC|XN|W|WE|WM|AW|AU)$/.test(grade))return 'unsuccessful';
 if(grade==='IP')return 'in_progress';
 return 'unclear';
}
export function inspectTranscript(text){
 const fields=new Set(),campusRows=[],attempts=new Map();
 let origin='unknown',term='',inProgress=false;
 const lines=text.replace(/\r/g,'').replace(/^([A-Z]{2,6})[ \t]*\n[ \t]*(\d{3}[A-Z]?)\b/gm,'$1 $2').split('\n');
 for(let i=0;i<lines.length;i++){
  const line=lines[i].trim();
  const field=/^(?:(?:current|home|primary|program|student)\s+)?campus\s*[:=-]\s*(Mason Korea|Korea|Fairfax|Arlington|SciTech|Online)(?: campus)?\s*$/i.exec(line);
  if(field)fields.add(named(field[1]));
  const period=/^(?:term\s*:\s*)?(Spring|Summer|Fall)\s+(?:Semester\s+)?(20\d{2})\b/i.exec(line);
  if(period){term=period[2]+' '+period[1].toLowerCase();inProgress=false}
  if(/^(?:courses? in progress|in.progress courses?)\s*:?$/i.test(line))inProgress=true;
  if(/^(institution credit|institutional coursework|transfer credit)/i.test(line)){origin=/transfer/i.test(line)?'transfer':'mason';inProgress=false}
  const m=course.exec(line);if(!m)continue;
  const code=m[1]+' '+m[2];
  let tail=line.slice(m[0].length);
  // Printed transcript columns: credits, grade, quality points, optional repeat marker.
  const printed=tail.match(/\s(\d{1,2}\.\d{2})\s+([A-Z][A-Z+\-]?|IN PROGRESS)(?:\s+(\d+\.\d{2})(?:\s+([EIA]))?)?\s*$/i);
  const inline=printed&&(printed[2]==='IN PROGRESS'||grades.test(printed[2])&&printed[3]);
  for(let j=i+1;!inline&&j<lines.length&&j<=i+12;j++){
   const next=lines[j].trim();
   if(!next||course.test(next)||/^(?:term\b|spring\b|summer\b|fall\b|overall\b|transfer\b|institution\b|courses? in progress|campus\b|subject\b|cumulative\b|transcript totals)/i.test(next))break;
   if(!/^[\w.+/| ,:&()-]{1,100}$/.test(next))break;
   tail+=' '+next;
  }
  const loc=tail.match(/^\s*(Mason Korea|Korea|Fairfax|Arlington|SciTech)\b/i)??tail.match(/\bCampus\s*[:=]\s*(Mason Korea|Korea|Fairfax|Arlington|SciTech)\b/i);
  if(loc&&origin!=='transfer')campusRows.push({campus:named(loc[1]),term});
  const tokens=tail.trim().split(/[\s|,;]+/);
  const marked=tokens.filter((t,k)=>grades.test(t)&&(tokens.length===1||/^(?:\d+(?:\.\d+)?)$/.test(tokens[k+1]??'')||k===tokens.length-1&&/^\d+(?:\.\d+)?$/.test(tokens[k-1]??'')));
  const grade=inline?(printed[2]==='IN PROGRESS'?'':printed[2]):marked.length===1?marked[0]:'';
  const repeated=/\b(?:excluded|repeat excluded)\b/i.test(tail)||/\bE\s*$/.test(tail);
  const col=grade?tokens.indexOf(grade):-1;
  const hours=inline?Number(printed[1]):col===tokens.length-1&&/^\d+(?:\.\d+)?$/.test(tokens[col-1]??'')?Number(tokens[col-1]):col>=0&&/^\d+(?:\.\d+)?$/.test(tokens[col+1]??'')&&/^\d+(?:\.\d+)?$/.test(tokens[col+2]??'')&&Number(tokens[col+1])<=15?Number(tokens[col+1]):null;
  const status=repeated?'excluded_repeat':grade?standing(grade):inProgress||/\bin progress\b/i.test(tail)?'in_progress':'unclear';
  if(!attempts.has(code))attempts.set(code,[]);
  attempts.get(code).push({term,remote:/\b(?:online|distance learning|virtual|asynchronous|study abroad|study elsewhere)\b/i.test(tail),grade,hours,status,origin,campus:loc?named(loc[1]):null});
 }
 const ordered=campusRows.filter(r=>r.term).sort((a,b)=>a.term.slice(0,4)-b.term.slice(0,4)||['spring','summer','fall'].indexOf(a.term.slice(5))-['spring','summer','fall'].indexOf(b.term.slice(5)));
 const latestTerm=ordered.at(-1)?.term;
 const latest=new Set((latestTerm?ordered.filter(r=>r.term===latestTerm):campusRows).map(r=>r.campus));
 const explicit=fields.size===1?[...fields][0]:null;
 const campus=explicit??(!fields.size&&latest.size===1?[...latest][0]:null);
 const rows=[...attempts.values()].flat();
 const regular=rows.filter(r=>/ (spring|fall)$/.test(r.term)&&r.origin!=='transfer');
 const unique=rs=>[...new Set(rs.map(r=>r.term))].sort();
 const finished=r=>['passed','excluded_repeat'].includes(r.status)||r.grade==='F'||r.grade==='NC';
 const fairfax=regular.filter(r=>r.campus==='Fairfax'&&!r.remote);
 const completed=unique(fairfax.filter(r=>r.status==='passed'||r.status==='excluded_repeat'&&standing(r.grade)==='passed'));
 const ongoing=unique(fairfax.filter(r=>r.status==='in_progress')).filter(t=>!completed.includes(t));
 const semesters={completed,ongoing,regular:unique(regular.filter(r=>finished(r)||r.status==='in_progress')),unlocated:unique(regular.filter(r=>!r.campus&&finished(r))).filter(t=>!completed.includes(t))};
 return {semesters,attempts,campus,campusBasis:explicit?'field':campus?'course':null,latestTerm};
}
