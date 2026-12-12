import test from 'node:test';
import assert from 'node:assert/strict';
import {createStudentSessions} from './student-sessions.mjs';

function response() {
  const headers=new Map();
  return {getHeader:name=>headers.get(name),setHeader:(name,value)=>headers.set(name,value)};
}
function authData(token='access',refresh='refresh') {
  return {user:{id:'student-1',email:'student@example.com',user_metadata:{name:'Student'}},
    access_token:token,refresh_token:refresh,expires_in:3600};
}
function manager(sessions,fetchImpl) {
  return createStudentSessions({sessions,project:()=> 'https://example.supabase.co',key:()=> 'public-key',secure:true,fetchImpl});
}

test('a browser cookie restores a session after a server restart',async()=>{
  const first=manager(new Map(),()=>assert.fail('unnecessary network call'));
  const original=first.create(authData(),response());
  const restarted=manager(new Map(),async()=>({ok:true,json:async()=>authData('renewed','rotated')}));
  const res=response();
  const student=await restarted.resolve({},res,{sm_student:original.id,sm_student_refresh:'refresh'});
  assert.equal(student.user.id,'student-1');
  assert.equal(student.accessToken,'renewed');
  const cookies=res.getHeader('Set-Cookie');
  assert(cookies.some(value=>value.includes('sm_student_refresh=rotated')));
  assert(cookies.every(value=>value.includes('HttpOnly')&&value.includes('Secure')&&value.includes('Max-Age=2592000')));
});

test('concurrent saves share one token renewal',async()=>{
  let requests=0;
  const sessions=new Map();
  const auth=manager(sessions,async()=>{requests++;return {ok:true,json:async()=>authData('renewed','rotated')};});
  const original=auth.create(authData(),response());
  original.session.accessUntil=0;
  const results=await Promise.all(Array.from({length:5},()=>auth.resolve({},response(),{sm_student:original.id,sm_student_refresh:'refresh'})));
  assert.equal(requests,1);
  assert(results.every(result=>result.accessToken==='renewed'));
});

test('explicit sign-out revokes the session and clears persistent cookies',async()=>{
  let target;
  const sessions=new Map();
  const auth=manager(sessions,async url=>{target=url.href;return {ok:true};});
  const original=auth.create(authData(),response()),res=response();
  await auth.logout({student:original.session},res);
  assert(target.includes('/auth/v1/logout?scope=local'));
  assert.equal(sessions.size,0);
  assert(res.getHeader('Set-Cookie').every(value=>value.includes('Max-Age=0')));
});

test('a revoked refresh token returns the login screen without accepting cached identity',async()=>{
  const auth=manager(new Map(),async()=>({ok:false,status:400}));
  const res=response();
  assert.equal(await auth.resolve({},res,{sm_student:'old',sm_student_refresh:'revoked'}),null);
  assert(res.getHeader('Set-Cookie').every(value=>value.includes('Max-Age=0')));
});
