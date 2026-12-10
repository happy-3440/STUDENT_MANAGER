import {workspace} from './workspace.mjs';
export function serve(asset) {
  return {async fetch(request,env) {
    const path=new URL(request.url).pathname;
    // These are the account endpoints used by the original email-login UI.
    if (['/api/v1/auth/register','/api/v1/auth/login','/api/v1/auth/logout','/api/v1/auth/refresh'].includes(path)) {
      if(request.method!=='POST')return new Response(null,{status:405});
      if(request.headers.get('Origin')!==new URL(request.url).origin)return new Response(null,{status:403});
      const headers=new Headers({'Content-Type':'application/json'});
      if(request.headers.has('Authorization'))headers.set('Authorization',request.headers.get('Authorization'));
      try{
        const upstream=await fetch('https://student-manager-nink.onrender.com'+path,{method:'POST',headers,body:request.body,redirect:'error',signal:AbortSignal.timeout(20000)});
        return new Response(upstream.body,{status:upstream.status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
      }catch{return Response.json({message:'The email account service is unavailable. Try again later.'},{status:503});}
    }
    if (path==='/api/workspace') {
      try { return await workspace(request,env); }
      catch { return Response.json({error:'Cloud storage is temporarily unavailable.'},{status:503}); }
    }
    if (request.method!=='GET' && request.method!=='HEAD') return new Response(null,{status:405});
    if (path==='/api/services') return Response.json({cloud:true,ai:false,github:false},{headers:{'Cache-Control':'no-store'}});
    if (path==='/health') return Response.json({service:'student-manager',status:'ok'});
    const result=asset(path==='/'?'/index.html':path,request.method);
    if(request.method==='GET' && result.headers.get('Content-Type')?.startsWith('text/html') && request.headers.has('oai-authenticated-user-id')){
      let state;
      try { state=await (await workspace(request,env)).json(); }
      catch { return new Response('Your workspace could not load. Please reload to try again.',{status:503}); }
      // Escaping < keeps user notes inside the JSON script element.
      const boot='<script id="cloud-session" type="application/json">'+JSON.stringify(state).replaceAll('<','\\u003c')+'</script>';
      const page=(await result.text()).replace('<script src="/cloud.js">',()=>boot+'<script src="/cloud.js">');
      return new Response(page,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
    }
    return result;
  }};
}
