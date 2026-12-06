const asset=async name=>(await fetch(new URL(name,import.meta.url))).json();
let loaded,expires=0;
export function getSnuFeed(){
 if(!loaded||Date.now()>expires){
  expires=Date.now()+5*60*1000;
  loaded=(async()=>{
   const [bundle,areas]=await Promise.all([asset('snu-catalog.json'),asset('snu-ge-areas.json')]);
   let catalog=bundle;
   try{
    const response=await fetch('https://raw.githubusercontent.com/hlee2560626/saisigan-planner/snu-feed/snu-catalog.json',{signal:AbortSignal.timeout(4500),cache:'no-cache'});
    if(response.ok){
     const fresh=await response.json();
     if(fresh.at>bundle.at&&fresh.rows?.length&&fresh.year>=bundle.year)catalog=fresh;
    }
   }catch{/* The verified release copy is available offline. */}
   return {catalog,areas};
  })().catch(e=>{loaded=null;throw e});
 }
 return loaded;
}
