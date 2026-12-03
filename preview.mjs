import {readTranscriptText} from './browser-io.mjs';
const campuses=await (await fetch(new URL('korean-campuses.json',import.meta.url))).json();const previewSchools=new Map(campuses.map(r=>[r.name,r.base]));
export async function preview(input){
  const text=(await readTranscriptText(input)).normalize('NFKC');
  const selected=previewSchools.get(input.school);
  if(!selected)throw Error('선택한 대학을 확인하세요.');
  const compact=text.replace(/\s/g,'');
  const identified=[...new Set(previewSchools.values())].filter(name=>compact.includes(name.replace(/\s/g,'')));
  if(identified.length&&!identified.includes(selected))throw Error('성적표의 학교명과 선택한 학교가 다릅니다.');
  const rows=[];
  const lines=text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  for(let i=0;i<lines.length;i++){
   let line=lines[i];
   if(i+2<lines.length&&/^\d(?:\.\d{1,2})?(?:학점)?$/.test(lines[i+1])&&/^(?:[A-D][+0-]?|F|P|S|U|W|IP|PASS|FAIL)$/i.test(lines[i+2])){
    line+=' '+lines[i+1]+' '+lines[i+2];i+=2;
   }
   const match=line.trim().match(/^(.{2,160}?)\s+(\d(?:\.\d{1,2})?)\s*(?:학점)?\s+([A-D][+0-]?|F|P|S|U|W|IP|PASS|FAIL)(?:\s*$)/i);
   if(match)rows.push({title:match[1],hours:Number(match[2]),grade:match[3].toUpperCase()});
  }
  if(!rows.length)throw Error('과목명·학점·성적이 한 줄에 있는 표를 찾지 못했습니다. 텍스트를 선택할 수 있는 PDF 또는 TXT를 사용하세요.');
  return {rows};}