// Identity headers are set by the Sites gateway. Never expose this Worker
// directly on a route that accepts visitor-supplied identity headers.
const fields = new Set([
  'sm_subs','sm_sem','sm_slots','sm_hol','sm_can','sm_marks','sm_tasks','sm_notes',
  'sm_routines','sm_daily','sm_focus','sm_practice','sm_expenses','sm_budgets',
  'skill-orbit-paths-v1','skill-orbit-kunal-v2','skill-orbit-python-v1',
  'skill-orbit-python-course-v1','skill-orbit-four-year-journey-v1','skill-orbit-leetcode-profile-v1'
]);
const json = (data,status=200) => Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const maxBytes = 1024 * 1024;
export async function workspace(request, env) {
  const user = request.headers.get('oai-authenticated-user-id');
  if (!user) return json({error:'Sign in to save your workspace.'},401);
  const objectKey = 'workspace/v1/' + encodeURIComponent(user);
  if (request.method === 'GET') {
    const obj = await env.BUCKET.get(objectKey);
    return json({id:user, data:obj ? await obj.json() : {}});
  }
  if (request.method !== 'PATCH') return json({error:'Unsupported method.'},405);
  if (request.headers.get('Origin') !== new URL(request.url).origin) return json({error:'Open Student Manager to save changes.'},403);
  if (!request.headers.get('content-type')?.startsWith('application/json')) return json({error:'Expected JSON.'},415);
  if (Number(request.headers.get('content-length')) > 2*maxBytes+1024) return json({error:'Change is too large.'},413);
  let patch;
  try {
    const body = await request.text();
    if (body.length > 2*maxBytes+1024) return json({error:'Change is too large.'},413);
    patch=JSON.parse(body);
  } catch { return json({error:'Invalid JSON.'},400); }
  if (!patch || !fields.has(patch.key) || ![patch.before,patch.value].every(v=>v===null || typeof v==='string')) return json({error:'Invalid workspace field.'},400);
  // Reject pending work from another tab if the signed-in account has changed.
  if (patch.account !== user) return json({error:'Account changed. Reload this page.'},403);
  for (let attempt=0;attempt<3;attempt++) {
    const obj=await env.BUCKET.get(objectKey);
    const data=obj ? await obj.json() : {};
    const current=data[patch.key] ?? null;
    if (current === patch.value) return json({saved:true});
    if (current !== patch.before) return json({current},409);
    if (patch.value === null) delete data[patch.key]; else data[patch.key]=patch.value;
    const body=JSON.stringify(data);
    if (new TextEncoder().encode(body).length > maxBytes) return json({error:'Workspace exceeds 1 MB.'},413);
    const saved=await env.BUCKET.put(objectKey,body,{onlyIf:obj ? {etagMatches:obj.etag} : {etagDoesNotMatch:'*'}});
    if (saved) return json({saved:true});
  }
  return json({error:'Another save is in progress. Retry shortly.'},503);
}
