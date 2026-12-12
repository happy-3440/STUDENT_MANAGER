import {randomBytes} from 'node:crypto';

const lifetime = 30 * 86400;
export function createStudentSessions({sessions,project,key,secure,fetchImpl=fetch}) {
  const refreshing = new Map();
  function setCookies(res,values) {
    const prior=res.getHeader('Set-Cookie') || [];
    res.setHeader('Set-Cookie',[...(Array.isArray(prior)?prior:[prior]),...values]);
  }
  function cookie(name,value,age) {
    return name+'='+value+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+age+(secure?'; Secure':'');
  }
  function issue(res,id,session) {
    setCookies(res,[cookie('sm_student',id,lifetime),cookie('sm_student_refresh',session.refreshToken,lifetime)]);
  }
  function create(data,res,id=randomBytes(32).toString('base64url')) {
    if(!data.user?.id || !data.access_token || !data.refresh_token)throw Error('Incomplete sign-in response');
    const user={id:data.user.id,email:data.user.email,name:data.user.user_metadata?.full_name || data.user.user_metadata?.name || data.user.email};
    const session={user,accessToken:data.access_token,refreshToken:data.refresh_token,
      accessUntil:Date.now()+Math.max(0,Number(data.expires_in || 3600)-60)*1000,
      until:Date.now()+lifetime*1000};
    sessions.set(id,session);
    if(res)issue(res,id,session);
    return {id,session};
  }
  async function resolve(req,res,cookies) {
    const id=cookies.sm_student, cached=sessions.get(id);
    if(cached && cached.until>Date.now() && cached.accessUntil>Date.now())return cached;
    const token=cached?.refreshToken || cookies.sm_student_refresh;
    if(!token)return null;
    let pending=refreshing.get(token);
    if(!pending){
      pending=(async()=>{
        const response=await fetchImpl(new URL('/auth/v1/token?grant_type=refresh_token',project()),{
          method:'POST',headers:{apikey:key(),'Content-Type':'application/json'},
          body:JSON.stringify({refresh_token:token}),signal:AbortSignal.timeout(15000)});
        if(!response.ok){
          if([400,401,403].includes(response.status))return null;
          throw Error('Sign-in service temporarily unavailable');
        }
        return create(await response.json(),null,id);
      })();
      refreshing.set(token,pending);
      setTimeout(()=>refreshing.delete(token),30000).unref();
    }
    let restored;
    try{restored=await pending;}catch(error){refreshing.delete(token);throw error;}
    if(!restored){clear(res);sessions.delete(id);return null;}
    issue(res,restored.id,restored.session);
    return restored.session;
  }
  function clear(res) {
    setCookies(res,[cookie('sm_student','',0),cookie('sm_student_refresh','',0)]);
  }
  async function logout(req,res) {
    const session=req.student;
    if(session){
      const response=await fetchImpl(new URL('/auth/v1/logout?scope=local',project()),{
        method:'POST',headers:{apikey:key(),Authorization:'Bearer '+session.accessToken},
        signal:AbortSignal.timeout(15000)});
      if(!response.ok && response.status!==401)throw Error('Could not sign out');
      for(const [id,value] of sessions)if(value===session)sessions.delete(id);
      refreshing.clear();
    }
    clear(res);
  }
  return {create,resolve,issue,logout};
}
