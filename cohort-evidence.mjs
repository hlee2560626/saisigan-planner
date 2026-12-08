// Rules specific to an admission cohort, with independent sources for graduation and curriculum.
const policies=[{
 domain:'sookmyung.ac.kr',major:'통계학과',year:2022,terms:8,gpa:1.7,scale:4.3,
 foundation:[
  ['영어교양 택1','공학영어','비즈니스영어','글로벌미디어영어','관광문화영어','커뮤니케이션영어','21104195','21104198','21104199','21104200','21104197'],
  ['융합적사고와글쓰기','21002930'],['비판적사고와토론','21002931'],['세계시민교육과리더십','21003464'],
  ['진로탐색과역량개발','21103530'],['논리적사고와소프트웨어','21104205']
 ],
 areas:['자기주도적성장','글로벌시민','창의적문제해결','협력적소통'],coreHours:15,forbidden:['통계학입문'],
 limitedGroups:[['교양볼링','교양스키','교양호신술','교양운동과다이어트','교양캠핑','교양골프','교양수상스포츠','교양재즈댄스','교양요가','내몸에맞는체질운동법','교양필라테스','건강과자전거','교양등산과하이킹','교양스노우보드','웨이트트레이닝','교양풋살'],['영화로이해하는무용예술','무용치료','생활무용','호흡을통한웰빙무용','타악실습기초Ⅰ','타악실습기초Ⅱ','마당극배워보기','발레의이해','영상으로보는발레','움직임에미치는영양학','건강과무용','발레를통한자세교정','무용음악제작','문화예술체험']],
 sources:[['교양교육과정 및 학번별 경과조치','https://www.sookmyung.ac.kr/kr/university-life/curriculum03.do'],['교양 이수과정표 및 이수 제한','https://www.sookmyung.ac.kr/kr/news/important-notice.do?articleNo=77507&attachNo=28431&mode=download#page=19'],['등록학기 및 졸업심사','https://www.sookmyung.ac.kr/kr/university-life/graduate01.do']]
}];
const norm=s=>String(s??'').normalize('NFKC').replace(/[\s·ㆍ]/g,'');
export function cohortEvidence(profile,text,rows,catalog,answers={}){
 const spec=policies.find(p=>p.domain===profile.domain&&p.major===profile.major&&p.year===Number(profile.cohort));
 if(!spec||profile.historyRoute)return null;
 const lines=text.split(/\r?\n/).map(norm),done=rows.filter(r=>!r.pending),items=[];
 const field=(...names)=>names.flatMap(k=>lines.filter(x=>x.startsWith(norm(k)+':')).map(x=>x.slice(norm(k).length+1)))[0];
 const status=(...names)=>{const s=field(...names);return /^(완료|제출완료|합격|인정|이수|충족|등록|면제)$/.test(s)?true:/^(미완료|미제출|불합격|미이수|미충족|미등록)$/.test(s)?false:null};
 function record(label,fact,note){
  const value=fact==null?answers[label]:'';
  const ok=fact===true||value==='yes';
  items.push({label,note,ask:fact==null,ok,value,source:fact!=null?'성적표 · '+(ok?'확인':'미충족'):value?'학교 기록 직접 확인':'확인 필요',type:'status'});
  return ok;
 }
 const end=field('완료 등록학기','완료 정규등록학기');
 const completed=/^\d{1,2}(학기)?$/.test(end)?parseInt(end):null;
 if(completed!=null)items.push({label:'완료 등록학기',ok:true,ask:false,source:'성적표 · '+completed+'학기'});
 const term=catalog.year+'년 '+catalog.season;
 const registered=status(term+' 정규등록',term+' 등록');
 const periods=new Map();
 for(const line of lines){
  const m=line.match(/^(20\d{2})년([12])학기정규등록:(등록|미등록|휴학|등록취소)$/);
  if(m && (Number(m[1])<catalog.year || Number(m[1])===Number(catalog.year)&&m[2]+'학기'<=catalog.season)){
   const key=m[1]+'-'+m[2];
   periods.set(key,periods.has(key)&&periods.get(key)!==m[3]?'기록 불일치':m[3]);
  }
 }
 const active=[...periods.values()].filter(s=>s==='등록').length;
 const evidenced=active>=spec.terms&&!Array.from(periods.values()).includes('기록 불일치');
 if(periods.size)items.push({label:'정규학기별 등록 내역',ok:true,ask:false,source:[...periods].map(([term,state])=>term+' '+state).join(', ')});
 record(term+' 기준 정규등록 '+spec.terms+'학기 이상',evidenced?true:completed==null?null:completed>=spec.terms?true:completed+1<spec.terms?false:registered,'해당 학기 등록 여부를 포함한 학교 기록 기준');
 const avg=field('총 평점평균','누적 평점평균')?.match(/^([0-9.]+)\/([0-9.]+)$/);
 record('평점평균 '+spec.gpa+' 이상',avg&&+avg[2]===spec.scale?+avg[1]>=spec.gpa:null,avg?avg[0]:'누적 평점평균');
 const required=done.filter(r=>r.category==='교양필수');
 const absent=spec.foundation.filter(group=>!required.some(r=>group.some(s=>norm(s)===norm(r.title.split('(')[0])||s===r.code)));
 record('지정 교양필수 이수·면제',absent.length?status('지정 교양필수 이수·면제'):true,absent.length?'과목명 또는 학교 인정 확인 필요 · '+absent.map(g=>g[0]).join(', '):'지정 과목 일치');
 const core=done.filter(r=>r.category==='교양핵심선택'&&!spec.forbidden.includes(norm(r.title)));
 const area=r=>{const s=norm(r.title);return spec.areas.findIndex((name,i)=>s.includes(name)||new RegExp('(?:^|[^0-9])제?'+(i+1)+'영역').test(s))};
 
 const names=r=>norm(r.title).replace(/(?:제?[1-4]영역|자기주도적성장|글로벌시민|창의적문제해결|협력적소통|[()[\]·:：-])/g,'');
 const matched=core.filter(r=>area(r)>=0&&!spec.forbidden.includes(names(r)));
 const hits=spec.areas.filter((_,i)=>matched.some(r=>area(r)===i&&r.hours>=3));
 const hours=matched.reduce((n,r)=>n+r.hours,0);
 const verified=matched.filter(r=>names(r)&&!/이수인정/.test(names(r)));
 const capped=spec.limitedGroups.reduce((n,g)=>n+Math.max(0,verified.filter(r=>g.map(norm).includes(names(r))).reduce((a,r)=>a+r.hours,0)-2),0);
 const identifiedHours=verified.reduce((n,r)=>n+r.hours,0)-capped;
 const requiredAreas=catalog.year>=2026?2:spec.areas.length;
 record('교양핵심 영역별 이수',hits.length>=requiredAreas?true:status('교양핵심 영역별 이수'),hits.join(', ')+' · '+hits.length+'개 영역 확인 / 최소 '+requiredAreas+'개 · 영역별 3학점 과목');
 record('교양핵심 인정 '+spec.coreHours+'학점',identifiedHours>=spec.coreHours?true:status('교양핵심 인정 '+spec.coreHours+'학점'), '공식 영역 표기로 대조된 '+hours+'학점 · 학교 인정학점 및 수강 제한 대조');
 for(const label of ['졸업계획 제출','폭력예방교육 이수'])record(label,status(label),'');
 const approved=status('졸업논문제 합격','졸업논문제');
 const submitted=record('졸업논문제 제출',approved===true?true:status('졸업논문제 제출'),'');
 if(submitted)record('졸업논문제 합격',approved,'학과 심사 결과');
 return {items,verify:items.filter(i=>!i.ok).map(i=>i.label).join(' · '),sources:spec.sources};
}
