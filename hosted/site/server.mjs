import http from 'node:http';
import {createStudentSessions} from './student-sessions.mjs';
import { networkInterfaces } from 'node:os';
import { randomBytes, createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

try { process.loadEnvFile(fileURLToPath(new URL('./.env',import.meta.url))); }
catch (error) { if (error.code !== 'ENOENT') throw error; }

const port = Number(process.env.PORT || 4173);
const phoneMode = process.argv.includes('--phone');
function localPhoneAddress() {
  const interfaces = Object.entries(networkInterfaces()).sort(([a],[b]) =>
    Number(/wi-?fi|wireless/i.test(b)) - Number(/wi-?fi|wireless/i.test(a)));
  const address = interfaces.flatMap(([,list]) => list || []).find(ip =>
    ip.family === 'IPv4' && !ip.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip.address));
  if (!address) throw Error('Connect this computer to Wi-Fi and start phone mode again.');
  return address.address;
}
const bindHost = phoneMode ? localPhoneAddress() : (process.env.BIND_HOST || '127.0.0.1');
const origin = new URL(process.env.APP_ORIGIN || process.env.RENDER_EXTERNAL_URL || ('http://' + bindHost + ':' + port)).origin;
const publicHost = new URL(origin).host;
const localOnly = ['127.0.0.1','localhost','[::1]'].includes(new URL(origin).hostname) && bindHost === '127.0.0.1';
const callback = origin + '/auth/github/callback';
const { GITHUB_CLIENT_ID:clientId, GITHUB_CLIENT_SECRET:clientSecret, YDC_API_KEY:apiKey } = process.env;
const githubEnabled = Boolean(clientId && clientSecret);
const sessions = new Map();
const pendingLogins = new Map();
const staticFiles = new Map([
  ['/download',['download.html','text/html; charset=utf-8']],
  ['/robots.txt',['robots.txt','text/plain']],
  ['/sitemap.xml',['sitemap.xml','application/xml']],
  ['/', ['index.html','text/html']], ['/index.html',['index.html','text/html']],
  ['/reset-password',['reset.html','text/html']],
  ['/pdf-reader.js',['pdf-reader.js','text/javascript']], ['/pdf-worker.js',['pdf-worker.js','text/javascript']],
  ['/cloud.js',['cloud.js','text/javascript']],
  ['/student.js',['student.js','text/javascript']], ['/student.css',['student.css','text/css']],
  ['/icon-192.png',['icon-192.png','image/png']], ['/icon-512.png',['icon-512.png','image/png']],
  ['/icon-512-maskable.png',['icon-512-maskable.png','image/png']],
  ...['index.html','start.js','curriculum.js','curriculum.css','phone.css','journey.html','journey.js','journey.css'].map(name => [
    '/skill-orbit/' + name, ['skill-orbit/' + name, ({html:'text/html',js:'text/javascript',css:'text/css'})[name.split('.').pop()]]
  ]),
  ['/manifest.webmanifest',['manifest.webmanifest','application/manifest+json']]
]);
const unique = () => randomBytes(32).toString('base64url');
const cookie = (name,value,seconds) => name + '=' + value + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + seconds + (origin.startsWith('https:') ? '; Secure' : '');
const cookies = req => Object.fromEntries((req.headers.cookie || '').split(/;\s*/).map(pair => pair.split('=')));
const expired = entry => !entry || entry.until <= Date.now();
setInterval(() => {
  for (const map of [pendingLogins, sessions]) for (const [id, entry] of map) if (expired(entry)) map.delete(id);
}, 60000).unref();
function json(res, status, data) {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8'}).end(JSON.stringify(data));
}
function redirect(res,url) { res.writeHead(302,{Location:url}).end(); }
function oauthError(res, message) {
  res.writeHead(400, {'Content-Type':'text/html; charset=utf-8'}).end('<title>GitHub sign-in</title><p>' + message + '</p><a href="/#code">Return to Code studio</a>');
}
async function completeLogin(req,res,url) {
  const saved = cookies(req), pending = pendingLogins.get(saved.sm_oauth);
  pendingLogins.delete(saved.sm_oauth);
  res.setHeader('Set-Cookie',cookie('sm_oauth','',0));
  if (expired(pending) || url.searchParams.get('state') !== saved.sm_oauth || !url.searchParams.get('code')) {
    return oauthError(res,'GitHub sign-in was cancelled or expired. You can try again.');
  }
  try {
    const exchange = await fetch('https://github.com/login/oauth/access_token', {
      method:'POST', headers:{Accept:'application/json'}, signal:AbortSignal.timeout(15000),
      body:new URLSearchParams({client_id:clientId,client_secret:clientSecret,redirect_uri:callback,
        code:url.searchParams.get('code'),code_verifier:verifier})
    });
    const token = await exchange.json();
    if (!exchange.ok || !token.access_token) throw Error();
    const profile = await fetch('https://api.github.com/user', {signal:AbortSignal.timeout(15000),
      headers:{Authorization:'Bearer ' + token.access_token,Accept:'application/vnd.github+json','User-Agent':'Student-Manager'}});
    const user = await profile.json();
    if (!profile.ok || typeof user.login !== 'string') throw Error();
    sessions.delete(saved.sm_github);
    const sid = unique();
    sessions.set(sid,{login:user.login,id:user.id,until:Date.now()+86400000});
    res.setHeader('Set-Cookie',[cookie('sm_oauth','',0),cookie('sm_github',sid,86400)]);
    redirect(res,'/skill-orbit/journey.html');
  } catch { oauthError(res,'GitHub could not complete sign-in. Please try again.'); }
}

const studentSessions = new Map();
const studentAuth=createStudentSessions({sessions:studentSessions,project:()=>process.env.SUPABASE_URL,
 key:()=>process.env.SUPABASE_PUBLISHABLE_KEY,secure:origin.startsWith('https:')});
const mobileLogins = new Map();

setInterval(() => {
  for (const [id, entry] of mobileLogins) if (expired(entry)) mobileLogins.delete(id);
  for (const [id, entry] of studentSessions) if (expired(entry)) studentSessions.delete(id);
}, 60000).unref();

async function account(req, res, path) {
  const sessionId = cookies(req).sm_student;
  if (path === '/api/v1/auth/logout') {
    await studentAuth.logout(req,res);
    return json(res, 200, {});
  }
  const project = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!project || !key) return json(res, 503, {message:'Student accounts are awaiting server configuration.'});
  let body = '';
  for await (const part of req) {
    body += part.toString();
    if (Buffer.byteLength(body) > 4096) return json(res, 413, {message:'Account details are too long.'});
  }
  let details;
  try { details = JSON.parse(body); } catch { return json(res, 400, {message:'Invalid account details.'}); }
  if (path.endsWith('/recover') || path.endsWith('/password')) {
    const recovering = path.endsWith('/recover');
    const url = new URL(recovering ? '/auth/v1/recover' : '/auth/v1/user', project);
    const headers = {apikey:key,'Content-Type':'application/json'};
    let payload;
    if (recovering) {
      if (typeof details?.email !== 'string') return json(res,400,{message:'Enter your email.'});
      url.searchParams.set('redirect_to', origin + '/reset-password');
      payload = {email:details.email};
    } else {
      if (!req.headers.authorization?.startsWith('Bearer ')) return json(res,401,{message:'Request a fresh password reset email.'});
      headers.Authorization = req.headers.authorization;
      payload = {password:details?.password};
    }
    const reply = await fetch(url,{method:recovering?'POST':'PUT',headers,body:JSON.stringify(payload),redirect:'error',signal:AbortSignal.timeout(20000)});
    if (!reply.ok) return json(res,reply.status,{message:reply.status===429?'Email requests are temporarily limited. Try again later.':recovering?'Could not request a reset. Try again later.':'Could not change the password. Try a new password or request a fresh link.'});
    return json(res,200,{});
  }
  const {email,password,name} = details || {};
  if (typeof email !== 'string' || typeof password !== 'string') return json(res,400,{message:'Enter your email and password.'});
  const registering = path.endsWith('/register');
  const endpoint = registering ? 'signup' : 'token?grant_type=password';
  const authUrl = new URL('/auth/v1/' + endpoint, project);
  if (registering) authUrl.searchParams.set('redirect_to', origin + '/');
  const response = await fetch(authUrl, {
    method:'POST', redirect:'error', signal:AbortSignal.timeout(20000),
    headers:{apikey:key,'Content-Type':'application/json'},
    body:JSON.stringify(registering ? {email,password,data:{name}} : {email,password})
  });
  const result = await response.json();
  if (registering && response.status === 429) {
    return json(res,429,{message:'Please pause signup attempts. If you already confirmed your email, tap Log in. Otherwise, check your inbox and spam for the latest confirmation email. If none arrived, try again later.'});
  }
  if (!response.ok) return json(res,response.status,{message:result.msg || result.error_description || 'Account request failed.'});
  if (!result.access_token && registering) return json(res,202,{confirmEmail:true});
  if (!result.access_token || !result.user?.id) return json(res,502,{message:'Please try signing in again.'});
  studentSessions.delete(sessionId);
  const {session}=studentAuth.create(result,res);
  return json(res,200,{data:{user:session.user}});
}

const workspaceKeys = new Set(['sm_cards','sm_file_index','sm_subs','sm_sem','sm_slots','sm_hol','sm_can','sm_marks','sm_tasks','sm_notes','sm_routines','sm_daily','sm_focus','sm_practice','sm_expenses','sm_budgets',
 'skill-orbit-paths-v1','skill-orbit-kunal-v2','skill-orbit-python-v1','skill-orbit-python-course-v1','skill-orbit-four-year-journey-v1','skill-orbit-leetcode-profile-v1']);
async function workspaceRequest(session, path, options = {}) {
  const response = await fetch(new URL('/rest/v1/' + path, process.env.SUPABASE_URL),{
    ...options,headers:{apikey:process.env.SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+session.accessToken,'Content-Type':'application/json'},
    signal:AbortSignal.timeout(15000)});
  if (!response.ok) throw Error('Cloud storage unavailable');
  return response.json();
}
async function saveWorkspace(req,res) {
  const session=req.student;
  if(expired(session)) return json(res,401,{error:'Sign in again to save to the cloud. Your edits are kept on this device.'});
  if(req.headers.origin!==origin) return json(res,403,{error:'Use Student Manager to save changes.'});
  let body='';
  for await(const part of req){body+=part.toString();if(Buffer.byteLength(body)>1100000)return json(res,413,{error:'Workspace entry is too large.'});}
  let edit;try{edit=JSON.parse(body);}catch{return json(res,400,{error:'Invalid edit.'});}
  const documentKey=/^docfile-[a-f0-9]{64}-(?:meta|[0-9]{1,2})$/.test(edit.key);
  if(documentKey && (edit.account!==session.user.id || edit.before!==null || typeof edit.value!=='string' || edit.value.length>500000))return json(res,400,{error:'Invalid document upload.'});
  if(edit.account!==session.user.id)return json(res,403,{error:'Account changed. Reopen the app.'});
  if(!(workspaceKeys.has(edit.key)||documentKey) || ![edit.before,edit.value].every(v=>v===null || typeof v==='string'))return json(res,400,{error:'Invalid workspace field.'});
  const answer=await workspaceRequest(session,'rpc/save_student_workspace',{method:'POST',body:JSON.stringify({p_key:edit.key,p_before:edit.before,p_value:edit.value})});
  return json(res,answer.conflict?409:200,answer);
}

function youError(res,status) {
  const messages = {
    401:'You.com rejected the API key saved on the server.',
    402:'You.com requires billing or credits for this request.',
    403:'You.com denied access. Check API permissions in the You.com account.',
    429:'You.com reached a usage limit. Wait a minute before trying again.'
  };
  return json(res,502,{error:messages[status] || 'You.com returned HTTP ' + status + '. Check the inference API and model access in the You.com account.'});
}

let lastMinute = [];
async function study(req,res) {
  if (!apiKey) return json(res,503,{error:'Set YDC_API_KEY on the local server, then restart it.'});
  if (!req.headers['content-type']?.startsWith('application/json')) return json(res,415,{error:'Send a JSON message.'});
  let bytes = 0; const parts = [];
  for await (const part of req) {
    bytes += part.length; if (bytes > 64000) return json(res,413,{error:'This conversation is too long.'});
    parts.push(part);
  }
  let messages;
  try { messages = JSON.parse(Buffer.concat(parts).toString()).messages; } catch {}
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > 9 ||
      messages.at(-1)?.role !== 'user' || messages.some(m => !m || !['user','assistant'].includes(m.role) ||
      typeof m.content !== 'string' || !m.content.trim() || m.content.length > (m.role === 'user' ? 2000 : 12000))) {
    return json(res,400,{error:'Enter a question of up to 2,000 characters.'});
  }
  lastMinute = lastMinute.filter(time => time > Date.now()-60000);
  if (lastMinute.length >= 12) return json(res,429,{error:'Give the assistant a moment and try again in a minute.'});
  lastMinute.push(Date.now());
  try {
    const headers = {Authorization:'Bearer ' + apiKey,'Content-Type':'application/json'};
    let model = process.env.YDC_MODEL?.trim();
    if (!model) {
      const catalog = await fetch('https://api.you.com/v1/models',{headers,signal:AbortSignal.timeout(10000)});
      if (!catalog.ok) return youError(res,catalog.status);
      const {data} = await catalog.json();
      model = data?.find(entry => typeof entry.id === 'string' && entry.id)?.id;
      if (!model) return json(res,503,{error:'You.com lists no models for this API key. Check model access in the You.com account.'});
    }
    const result = await fetch('https://api.you.com/v1/chat/completions',{
      method:'POST',signal:AbortSignal.timeout(35000),
      headers,
      body:JSON.stringify({model,max_tokens:800,
        messages:[{role:'system',content:'You are a study tutor for students, including teens. Give clear age-appropriate guidance with examples and practice questions.'},
          ...messages.map(({role,content}) => ({role,content}))]})
    });
    if (!result.ok) return youError(res,result.status);
    const data = await result.json();
    const reply = data.choices?.[0]?.message?.content?.trim();
    if (!reply) throw Error();
    json(res,200,{reply});
  } catch { json(res,502,{error:'The assistant could not reach You.com. Your question is ready to retry.'}); }
}

const server = http.createServer(async (req,res) => {
  try {
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    if (req.headers.host !== publicHost) return json(res,403,{error:'Open ' + origin + ' to use this app.'});
    const url = new URL(req.url,origin), path = url.pathname;
    req.student=await studentAuth.resolve(req,res,cookies(req));
    if(path==='/api/documents' && req.method==='GET'){
      if(expired(req.student))return json(res,401,{error:'Sign in to view your documents.'});
      const hash=url.searchParams.get('file');
      if(hash && !/^[a-f0-9]{64}$/.test(hash))return json(res,400,{error:'Invalid file.'});
      const filter=hash?'docfile-'+hash+'-*':'docfile-*-meta';
      const rows=await workspaceRequest(req.student,'student_workspace?select=key,value&key=like.'+filter+'&value=not.is.null');
      return json(res,200,rows);
    }
    if (path === '/api/workspace' && req.method === 'PATCH') return await saveWorkspace(req,res);
    if (req.method === 'POST') {
      if (req.headers.origin !== origin) return json(res,403,{error:'Use the app to send this request.'});
      if (['/api/v1/auth/recover','/api/v1/auth/password','/api/v1/auth/register','/api/v1/auth/login','/api/v1/auth/logout'].includes(path)) return await account(req,res,path);
      if (path === '/api/study') {
        if (!localOnly && expired(req.student) && expired(sessions.get(cookies(req).sm_github))) return json(res,401,{error:'Sign in to your student account to use the study assistant.'});
        return await study(req,res);
      }
      if (path === '/api/github/logout') {
        sessions.delete(cookies(req).sm_github);res.setHeader('Set-Cookie',cookie('sm_github','',0));
        return json(res,200,{ok:true});
      }
    }
    if (req.method !== 'GET') return json(res,405,{error:'Unsupported request method.'});
    if (path === '/api/services') {
      const user = sessions.get(cookies(req).sm_github);
      const student = req.student;
      return json(res,200,{student:expired(student) ? null : student.user,ai:Boolean(apiKey),github:githubEnabled,githubUser:expired(user) ? null : user.login,githubId:expired(user) ? null : user.id});
    }
    if (path === '/auth/mobile/claim') {
      const nonce = url.searchParams.get('nonce'), entry = mobileLogins.get(nonce);
      if (expired(entry)) {mobileLogins.delete(nonce);return json(res,400,{error:'Please start Google sign-in from the app again.'});}
      if (!entry.sid) return redirect(res,'/');
      mobileLogins.delete(nonce);
      studentAuth.issue(res,entry.sid,studentSessions.get(entry.sid));
      return redirect(res,'/?mobile_signed_in=1');
    }
    if (path === '/auth/google' && process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY) {
      const verifier = unique();
      const auth = new URL('/auth/v1/authorize',process.env.SUPABASE_URL);
      auth.search = new URLSearchParams({provider:'google',redirect_to:origin+'/auth/google/callback',code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'s256'});
      const nonce = url.searchParams.get('mobile');
      const mobile = nonce && /^[A-Za-z0-9-]{36}$/.test(nonce);
      if (mobile) mobileLogins.set(nonce,{until:Date.now()+600000});
      res.setHeader('Set-Cookie',[cookie('sm_google',verifier,600),cookie('sm_mobile',mobile ? nonce : '',mobile ? 600 : 0)]);
      return redirect(res,auth.href);
    }
    if (path === '/auth/google/callback') {
      const verifier = cookies(req).sm_google;
      res.setHeader('Set-Cookie',cookie('sm_google','',0));
      if (!verifier || !/^[A-Za-z0-9_-]{43}$/.test(verifier)) return oauthError(res,'The sign-in cookie is missing. Open Student Manager in the same browser and start Google sign-in again.');
      if (!url.searchParams.get('code')) return oauthError(res,'Google did not return an authorization code. Check the Supabase Google provider and the allowed callback URL, then try again.');
      const response = await fetch(new URL('/auth/v1/token?grant_type=pkce',process.env.SUPABASE_URL),{
        method:'POST',headers:{apikey:process.env.SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},
        body:JSON.stringify({auth_code:url.searchParams.get('code'),code_verifier:verifier}),signal:AbortSignal.timeout(20000)
      });
      const data = await response.json();
      if (!response.ok || !data.user?.id) return oauthError(res,'Google sign-in could not be completed. Please try again.');
      res.setHeader('Set-Cookie',cookie('sm_google','',0));
      const {id:sid,session:googleSession}=studentAuth.create(data,null);
      const nonce = cookies(req).sm_mobile, mobile = mobileLogins.get(nonce);
      if (!expired(mobile)) {
        mobile.sid=sid;
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
        return res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Signed in</title><h1>Google sign-in complete</h1><p>Return to Student Manager to continue.</p><a href="studentmanager://signin">Open Student Manager</a>');
      }
      studentAuth.issue(res,sid,googleSession);
      return redirect(res,'/?signed_in=1');
    }
    if (path === '/auth/github' && githubEnabled) {
      const state = unique(), verifier = unique(), authorize = new URL('https://github.com/login/oauth/authorize');
      pendingLogins.set(state,{verifier,until:Date.now()+600000});
      authorize.search = new URLSearchParams({client_id:clientId,redirect_uri:callback,state,scope:'',
        code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'});
      res.setHeader('Set-Cookie',cookie('sm_oauth',state,600)); return redirect(res,authorize.href);
    }
    if (path === '/auth/github/callback' && githubEnabled) return await completeLogin(req,res,url);
    const file = staticFiles.get(path);
    if (!file) return json(res,404,{error:'Page unavailable.'});
    let body = await readFile(new URL('./'+file[0],import.meta.url));
    if (file[1] === 'text/html') {
      const session = req.student;
      if (!expired(session)) {
        const prefix = JSON.stringify('student:' + encodeURIComponent(session.user.id) + ':');
        const scope = '<script>(()=>{const storage=window.localStorage,prefix='+prefix+';Object.defineProperty(window,"localStorage",{value:{getItem:k=>storage.getItem(prefix+k),setItem:(k,v)=>storage.setItem(prefix+k,v),removeItem:k=>storage.removeItem(prefix+k)}})})();</script>';
        let sync='';
        try {
          const rows=await workspaceRequest(session,'student_workspace?select=key,value&key=not.like.docfile-*');
          const data=Object.fromEntries(rows.map(row=>[row.key,row.value]));
          const bootstrap=JSON.stringify({id:session.user.id,mode:'student',data}).replace(/</g,'\\u003c');
          sync='<script id="cloud-session" type="application/json">'+bootstrap+'</script><script src="/cloud.js"></script>';
        }catch{
          sync='<script>addEventListener("DOMContentLoaded",()=>{const p=document.createElement("p");p.textContent="Cloud storage is unavailable. Changes stay on this device until you reload and reconnect.";p.style.cssText="position:fixed;bottom:100px;background:#542b1e;color:white;z-index:99999;padding:12px";document.body.append(p)})</script>';
        }
        body = body.toString().replace(/<head[^>]*>/i, tag => tag + scope + '<script>window.studentAccount='+JSON.stringify(session.user).replace(/</g,'\\u003c')+'</script>' + sync);
      }
    }
    res.writeHead(200,{'Content-Type':file[1]});res.end(body);
  } catch { if (!res.headersSent) json(res,500,{error:'The local server could not complete this request.'}); else res.end(); }
});
server.listen(port,bindHost,() => {
  console.log((phoneMode ? 'On your phone, connect to the same Wi-Fi and open ' : 'Student Manager is ready at ') + origin);
  if (process.argv.includes('--open') && process.platform === 'win32') {
    spawn('rundll32.exe',['url.dll,FileProtocolHandler',origin],{windowsHide:true,stdio:'ignore',detached:true}).unref();
  }
});
