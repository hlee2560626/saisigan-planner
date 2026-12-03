// Keep the original screens and request contracts. File parsing runs on the device.
(()=>{
 const nativeFetch=window.fetch.bind(window);
 window.fetch=async(resource,init)=>{
  if(typeof resource!=='string'||!resource.startsWith('/api/'))return nativeFetch(resource,init);
  try{
   const {handle}=await import('./hosted-routes.mjs');
   const result=await handle(resource.slice(5),JSON.parse(init?.body||'{}'));
   return Response.json(result);
  }catch(error){return Response.json({error:error.message},{status:422})}
 };
})();
