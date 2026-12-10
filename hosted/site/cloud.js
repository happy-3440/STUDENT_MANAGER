(() => {
  const node=document.getElementById('cloud-session');
  window.studentHosted=true;
  if(!node){
    addEventListener('DOMContentLoaded',()=>{
      const guest=document.getElementById('aguest');
      if(!guest)return;
      const link=document.createElement('a');
      link.className='cloud-signin';link.href='/signin-with-chatgpt?return_to=%2F';link.target='_top';
      link.textContent='Sign in to sync your workspace';guest.before(link);
    });
    return;
  }
  const {id,data}=JSON.parse(node.textContent);
  const prefix='student-cloud:'+encodeURIComponent(id)+':';
  const serverFields=new Set(['sm_subs','sm_sem','sm_slots','sm_hol','sm_can','sm_marks','sm_tasks','sm_notes','sm_routines','sm_daily','sm_focus','sm_practice','sm_expenses','sm_budgets',
    'skill-orbit-paths-v1','skill-orbit-kunal-v2','skill-orbit-python-v1','skill-orbit-python-course-v1','skill-orbit-four-year-journey-v1','skill-orbit-leetcode-profile-v1']);
  const base={...data};
  let busy=false, warning='', conflict=null, timer;
  const panel=document.createElement('aside');
  panel.id='cloud-panel'; panel.hidden=true; panel.setAttribute('aria-live','polite');
  document.body.append(panel);
  const pendingKey=k=>prefix+'pending:'+k;
  const pending=k=>JSON.parse(localStorage.getItem(pendingKey(k))||'null');
  function button(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;panel.append(b);}
  function show(message){panel.hidden=!message;panel.replaceChildren(document.createTextNode(message));}
  function schedule(){clearTimeout(timer);timer=setTimeout(flush,250);}
  const storage={
    getItem(k){
      if(!serverFields.has(k))return localStorage.getItem(prefix+k);
      const edit=pending(k);
      return edit?edit.value:base[k]??null;
    },
    setItem(k,v){change(k,String(v));},
    removeItem(k){change(k,null);}
  };
  function change(k,value){
    if(!serverFields.has(k)){
      if(value===null)localStorage.removeItem(prefix+k);else localStorage.setItem(prefix+k,value);
      return;
    }
    if(storage.getItem(k)===value)return;
    const edit=pending(k);
    localStorage.setItem(pendingKey(k),JSON.stringify({before:edit?edit.before:base[k]??null,value}));
    schedule();
  }
  async function flush(){
    if(busy || conflict)return;
    busy=true;warning='';
    try{
      for(const key of serverFields){
        const edit=pending(key);
        if(!edit)continue;
        show('Saving changes…');
        const res=await fetch('/api/workspace',{method:'PATCH',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({account:id,key,...edit}),signal:AbortSignal.timeout(12000)});
        const answer=await res.json();
        if(res.status===409){
          conflict=key;
          show('Another device changed '+key.replace(/^(sm_|skill-orbit-)/,'')+'.');
          button('Use cloud copy',()=>{localStorage.removeItem(pendingKey(key));location.reload();});
          button('Keep this edit',()=>{const latest=pending(key);if(latest)localStorage.setItem(pendingKey(key),JSON.stringify({...latest,before:answer.current}));conflict=null;flush();});
          return;
        }
        if(!res.ok)throw Error(answer.error||'Cloud save failed.');
        base[key]=edit.value;
        const latest=pending(key);
        if(latest?.value===edit.value)localStorage.removeItem(pendingKey(key));
        else if(latest)localStorage.setItem(pendingKey(key),JSON.stringify({...latest,before:edit.value}));
      }
      show('');
      if([...serverFields].some(k=>pending(k)))schedule();
    }catch(e){warning=e.message;show('Saved on this device. '+warning);button('Retry',flush);}
    finally{busy=false;}
  }
  window.studentCloud={id,storage,flush};
  addEventListener('online',flush);
  addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
  addEventListener('storage',event=>{if(event.key?.startsWith(prefix+'pending:'))schedule();});
  schedule();
})();
