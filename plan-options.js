class PlanOptions extends HTMLElement {
 connectedCallback(){
  if(this.childElementCount)return;
  this.innerHTML=`<fieldset><legend>시간표 짜는 방식</legend><div class="plan-switch">
   <label><input type="radio" name="availability" value="open" checked>지금 수강신청</label>
   <label><input type="radio" name="availability" value="ideal">다음 학기 미리 짜기</label></div></fieldset>
   <p data-note></p><fieldset><legend>졸업요건을 맞춘 뒤 우선할 기준</legend><div class="plan-switch">
   <label><input type="radio" name="priority" value="reviews" checked>교수평가·난이도</label>
   <label><input type="radio" name="priority" value="career">진로 방향</label></div></fieldset>
   <label data-career>관심 진로<select name="interest"><option value="analyst">데이터 분석·통계</option><option value="ml">인공지능·머신러닝</option><option value="engineer">소프트웨어·데이터 엔지니어링</option><option value="science">과학·바이오 연구</option></select></label>`;
  this.addEventListener('change',()=>{this.sync();this.dispatchEvent(new Event('planchange',{bubbles:true}))});this.sync();
 }
 get value(){return {seat:this.querySelector('[name=availability]:checked').value,priority:this.querySelector('[name=priority]:checked').value,interest:this.querySelector('select').value}}
 set value(v){for(const [name,key] of [['availability','seat'],['priority','priority']])for(const r of this.querySelectorAll('[name='+name+']'))r.checked=r.value===v[key];this.querySelector('select').value=v.interest;this.sync()}
 sync(){const v=this.value;this.querySelector('[data-career]').hidden=v.priority!=='career';this.querySelector('[data-note]').textContent=v.seat==='open'?'조회 시점에 잔여석이 확인된 분반으로 추천합니다.':'마감·좌석 미확인 분반까지 후보에 넣어 다음 학기를 설계합니다.'}
}
customElements.define('plan-options',PlanOptions);
