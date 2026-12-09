const weekdays=['월','화','수','목','금','토','일'];
function renderTimetable(host,rows,title){
 host.replaceChildren();
 if(!rows.length)return;
 const entries=[],unscheduled=new Set(),colors=new Map();
 const periodGrid=rows.some(r=>r.slots?.some(s=>s[1]==='period'))&&rows.every(r=>!r.meetings?.length);
 const minutes=value=>Number(value.slice(0,2))*60+Number(value.slice(2));
 for(const row of rows){
  if(!colors.has(row.code))colors.set(row.code,colors.size%8);
  if(periodGrid&&row.slots?.length){
   for(const [day,unit,start,end] of row.slots){
    if(unit==='period')entries.push({row,day,start:start*60,end:end*60,meeting:{period:start,lastPeriod:end}});
   }
   continue;
  }
  for(const meeting of row.meetings.length?row.meetings:[{}]){
   if(!meeting.days?.length||!meeting.start||!meeting.end){
    unscheduled.add(row.code+' '+row.section+' · '+(/async/i.test(row.method)?'비동기':'시간 미정'));continue;
   }
   for(const day of meeting.days)entries.push({row,day,meeting,start:minutes(meeting.start),end:minutes(meeting.end)});
  }
 }
 add(host,'h3',title,'week-title');
 if(entries.length){
  const first=Math.min(...entries.map(e=>Math.floor(e.start/60))),last=Math.max(...entries.map(e=>Math.ceil(e.end/60)));
  const days=Math.max(5,...entries.map(e=>e.day+1));
  const grid=add(host,'div','','week-grid');
  grid.style.setProperty('--days',days);grid.style.setProperty('--hours',last-first);
  add(grid,'span','','week-head');
  for(const day of weekdays.slice(0,days))add(grid,'b',day,'week-head');
  const axis=add(grid,'div','','week-axis');
  for(let hour=first;hour<last;hour++)add(axis,'span',periodGrid?hour+'교시':String(hour).padStart(2,'0'));
  const detail=add(host,'p','','week-detail');detail.setAttribute('aria-live','polite');detail.hidden=true;
  for(let day=0;day<days;day++){
   const column=add(grid,'div','','week-column');
   const events=entries.filter(e=>e.day===day).sort((a,b)=>a.start-b.start||b.end-a.end);
   let cluster=[],ends=[];
   function paint(){
    for(const {row,meeting,start,end,lane} of cluster){
     const b=add(column,'button','','week-block');b.type='button';
     const range=periodGrid?meeting.period+'교시':clock(meeting.start)+'–'+clock(meeting.end);
     const info=row.manual?row.code+' · '+weekdays[day]+' '+range+' · '+row.campus:row.code+' · '+row.title+' · '+weekdays[day]+' '+range+' · '+row.campus+' · '+row.section+(row.instructor?' · '+row.instructor:'')+(row.crn?' · 분반 ID '+row.crn:'')+(meeting.first?' · '+meeting.first+' ~ '+meeting.last:'');
     b.title=info;b.setAttribute('aria-label',info);
     b.style.setProperty('--color','var(--course-'+colors.get(row.code)+')');
     b.style.top=((start-first*60)/(last-first)/60*100)+'%';
     b.style.height=((end-start)/(last-first)/60*100)+'%';
     b.style.left=(lane/ends.length*100)+'%';b.style.width='calc('+100/ends.length+'% - 2px)';
     add(b,'strong',row.displayTitle??row.code);add(b,'span',range);b.onclick=()=>{detail.hidden=false;detail.textContent=info};
    }
   }
   for(const event of events){
    if(cluster.length&&event.start>=Math.max(...ends)){paint();cluster=[];ends=[]}
    let lane=ends.findIndex(end=>end<=event.start);if(lane<0)lane=ends.length;
    ends[lane]=event.end;cluster.push({...event,lane});
   }
   paint();
  }
 }
 if(unscheduled.size)add(host,'small',[...unscheduled].join(' / '),'week-unscheduled');
}
