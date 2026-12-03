const topics={
 analyst:/데이터|통계|분석|계량|회귀|확률|data|statistic|analy/i,
 ml:/인공지능|기계학습|딥러닝|머신러닝|신경망|패턴인식|machine learning|artificial intelligence|neural network/i,
 engineer:/프로그래밍|소프트웨어|데이터베이스|컴퓨터|알고리즘|운영체제|네트워크|software|programming|database|algorithm/i,
 science:/과학|생명|바이오|물리|화학|신경|연구|실험|biology|science|research|physics|laboratory/i
};
export function careerMatch(title,preference){
 return preference?.priority==='career'&&Object.hasOwn(topics,preference.interest)&&topics[preference.interest].test(title);
}
export function earlierPlan(preferred,baseline){
 if(baseline.end!==null&&(preferred.end===null||baseline.end<preferred.end))return baseline;
 return preferred;
}
