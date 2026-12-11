import http from 'node:http';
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
const { GITHUB_CLIENT_ID:clientId, GITHUB_CLIENT_SECRET:clientSecret, OPENAI_API_KEY:apiKey } = process.env;
const githubEnabled = Boolean(clientId && clientSecret);
const sessions = new Map();
const pendingLogins = new Map();
const staticFiles = new Map([
  ['/', ['index.html','text/html']], ['/index.html',['index.html','text/html']],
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
        code:url.searchParams.get('code'),code_verifier:pending.verifier})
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

let lastMinute = [];
async function study(req,res) {
  if (!apiKey) return json(res,503,{error:'Set OPENAI_API_KEY on the local server, then restart it.'});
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
    const result = await fetch('https://api.openai.com/v1/responses',{
      method:'POST',signal:AbortSignal.timeout(35000),
      headers:{Authorization:'Bearer ' + apiKey,'Content-Type':'application/json'},
      body:JSON.stringify({model:process.env.OPENAI_MODEL || 'gpt-4.1-mini',store:false,max_output_tokens:800,
        instructions:'You are a study tutor for students, including teens. Give clear age-appropriate guidance. Use examples and practice questions. Only use information in the conversation.',
        input:messages.map(({role,content}) => ({role,content}))})
    });
    if (!result.ok) return json(res,502,{error:result.status===429 ? 'OpenAI reached a usage limit. Check the project quota or retry later.' :
      [401,403].includes(result.status) ? 'OpenAI rejected the server credentials. Check the project API key.' : 'OpenAI could not answer. Check the configured model and try again.'});
    const data = await result.json();
    const reply = (data.output || []).flatMap(item => item.content || []).map(part => part.text || part.refusal || '').join('\n').trim();
    if (!reply) throw Error();
    json(res,200,{reply});
  } catch { json(res,502,{error:'The assistant could not reach OpenAI. Your question is ready to retry.'}); }
}

const server = http.createServer(async (req,res) => {
  try {
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    if (req.headers.host !== publicHost) return json(res,403,{error:'Open ' + origin + ' to use this app.'});
    const url = new URL(req.url,origin), path = url.pathname;
    if (req.method === 'POST') {
      if (req.headers.origin !== origin) return json(res,403,{error:'Use the app to send this request.'});
      if (path === '/api/study') {
        if (!localOnly && expired(sessions.get(cookies(req).sm_github))) return json(res,401,{error:'Sign in with GitHub to use the shared study assistant.'});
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
      return json(res,200,{ai:Boolean(apiKey),github:githubEnabled,githubUser:expired(user) ? null : user.login,githubId:expired(user) ? null : user.id});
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
    const body = await readFile(new URL('./'+file[0],import.meta.url));
    res.writeHead(200,{'Content-Type':file[1]});res.end(body);
  } catch { if (!res.headersSent) json(res,500,{error:'The local server could not complete this request.'}); else res.end(); }
});
server.listen(port,bindHost,() => {
  console.log((phoneMode ? 'On your phone, connect to the same Wi-Fi and open ' : 'Student Manager is ready at ') + origin);
  if (process.argv.includes('--open') && process.platform === 'win32') {
    spawn('rundll32.exe',['url.dll,FileProtocolHandler',origin],{windowsHide:true,stdio:'ignore',detached:true}).unref();
  }
});
