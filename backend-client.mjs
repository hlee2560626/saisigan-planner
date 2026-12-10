const origin='https://saisigan-campus-api.timelysmile3.chatgpt.site';
export async function backend(route,input={}){
 const url=new URL('/api/'+route,origin);
 const auth=['code','verify','me','logout'].includes(route),method=(auth&&route!=='me'||route==='catalog-request')?'POST':'GET';
 const headers={};
 if(auth&&sessionStorage.getItem('campus-session'))headers.Authorization='Bearer '+sessionStorage.getItem('campus-session');
 if(method==='POST')headers['Content-Type']='application/json';
 if(!auth){
  for(const key of ['school','major','cohort','route','title','instructor','code','section','term','id'])if(input[key]!=null)url.searchParams.set(key,input[key]);
  for(const name of input.names??[])url.searchParams.append('name',name);
 }
 const r=await fetch(url,{method,headers,body:method==='POST'?JSON.stringify(input):undefined,signal:AbortSignal.timeout(['catalog','discovery','official-sources'].includes(route)?45000:20000)}),data=await r.json();
 if(!r.ok)throw Error(data.error||'자료 서버 응답 오류');
 if(route==='verify'&&data.token)sessionStorage.setItem('campus-session',data.token);
 if(route==='logout')sessionStorage.removeItem('campus-session');
 return data;
}
