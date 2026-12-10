import test from 'node:test';
import assert from 'node:assert/strict';
import {serve} from './worker/router.mjs';
const root='https://student.test';
function setup(){
  const records=new Map();
  const env={BUCKET:{
    async get(k){const row=records.get(k);return row && {etag:row.version,json:async()=>JSON.parse(row.body)};},
    async put(k,body,{onlyIf}){const prior=records.get(k);
      if(onlyIf.etagMatches && onlyIf.etagMatches!==prior?.version || onlyIf.etagDoesNotMatch==='*' && prior)return null;
      const version=String(1+Number(prior?.version||0));records.set(k,{version,body});return {etag:version};}
  }};
  const worker=serve(()=>new Response('<body><script src="/cloud.js"></script></body>',{headers:{'Content-Type':'text/html'}}));
  return (user,key,value,before=null,url='/api/workspace',extra={})=>{
    const headers={Origin:root,'Content-Type':'application/json',...extra};if(user)headers['oai-authenticated-user-id']=user;
    return worker.fetch(new Request(root+url,{headers,method:key?'PATCH':'GET',body:key?JSON.stringify({key,value,before,account:user}):undefined}),env);
  };
}
test('changes survive a fresh request, remain private, and detect conflicting edits',async()=>{
  const call=setup();
  assert.equal((await call(null)).status,401);
  assert.equal((await call('A','sm_tasks','first')).status,200);
  assert.equal((await call('A','sm_tasks','first')).status,200);
  assert.equal((await call('A','sm_tasks','stale')).status,409);
  assert.equal((await call('A','sm_tasks','second','first')).status,200);
  assert.equal((await (await call('A')).json()).data.sm_tasks,'second');
  assert.deepEqual((await (await call('B')).json()).data,{});
  assert.equal((await call('A','sm_cards','test')).status,400);
  assert.equal((await call('A','sm_tasks','x',null,undefined,{Origin:'https://other.test'})).status,403);
});
test('cloud initialization safely embeds notes and prevents shared caching',async()=>{
  const call=setup();await call('A','sm_notes','</script><p>example</p>');
  const result=await call('A',null,null,null,'/');
  assert.match(result.headers.get('Cache-Control'),/private, no-store/);
  assert.match(await result.text(),/\\u003c\/script>/);
});
