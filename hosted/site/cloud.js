(() => {
  const node=document.getElementById('cloud-session');
  if(!node || JSON.parse(node.textContent).mode!=='student')window.studentHosted=true;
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
  const {id,data,mode}=JSON.parse(node.textContent);
  const prefix=mode==='student'?'':'student-cloud:'+encodeURIComponent(id)+':';
  const serverFields=new Set(['sm_cards','sm_file_index','sm_subs','sm_sem','sm_slots','sm_hol','sm_can','sm_marks','sm_tasks','sm_notes','sm_routines','sm_daily','sm_focus','sm_practice','sm_expenses','sm_budgets',
    'skill-orbit-paths-v1','skill-orbit-kunal-v2','skill-orbit-python-v1','skill-orbit-python-course-v1','skill-orbit-four-year-journey-v1','skill-orbit-leetcode-profile-v1']);
  const base={...data};
  let busy=false, warning='', conflict=null, timer;
  const panel=document.createElement('aside');
  panel.id='cloud-panel'; panel.hidden=true; panel.setAttribute('aria-live','polite');
  if(document.body)document.body.append(panel);else addEventListener('DOMContentLoaded',()=>document.body.append(panel));
  panel.style.cssText="position:fixed;bottom:100px;left:12px;right:12px;padding:12px;background:#182d34;color:white;z-index:99999";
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
        show('');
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
        if(mode==='student'){if(edit.value===null)localStorage.removeItem(key);else localStorage.setItem(key,edit.value);}
        const latest=pending(key);
        if(latest?.value===edit.value)localStorage.removeItem(pendingKey(key));
        else if(latest)localStorage.setItem(pendingKey(key),JSON.stringify({...latest,before:edit.value}));
      }
      show('');
      if([...serverFields].some(k=>pending(k)))schedule();
    }catch(e){warning=e.message;show('Saved on this device. '+warning);button('Retry',flush);}
    finally{busy=false;}
  }
  if(mode==='student')window.studentSync={id,storage,flush,hasPending:()=>[...serverFields].some(key=>pending(key))};else window.studentCloud={id,storage,flush};
  if(mode==='student'){
    if(!localStorage.getItem('wallet-cloud-migrated')){
      const localCards=JSON.parse(localStorage.getItem('sm_cards')||'[]');
      const cloudCards=JSON.parse(base.sm_cards||'[]');
      const ids=new Set(cloudCards.map(card=>card.id));
      const extra=localCards.filter(card=>!ids.has(card.id));
      if(extra.length&&!pending('sm_cards'))change('sm_cards',JSON.stringify([...cloudCards,...extra]));
      localStorage.setItem('wallet-cloud-migrated','1');
    }
    if(!localStorage.getItem('notes-cloud-migrated')){
      try{
        const oldNotes=JSON.parse(localStorage.getItem('sm_notes') || '[]');
        const cloudNotes=JSON.parse(base.sm_notes || '[]');
        if(Array.isArray(oldNotes) && Array.isArray(cloudNotes)){
          const ids=new Set(cloudNotes.map(note=>note.id));
          const additional=oldNotes.filter(note=>note.id && !ids.has(note.id));
          if(additional.length && !pending('sm_notes')){
            localStorage.setItem(pendingKey('sm_notes'),JSON.stringify({before:base.sm_notes ?? null,value:JSON.stringify([...cloudNotes,...additional])}));
          }
          localStorage.setItem('notes-cloud-migrated','1');
        }
      }catch{}
    }
    for(const key of serverFields){
      const saved=localStorage.getItem(key);
      if(!(key in base) && saved!==null && !pending(key))localStorage.setItem(pendingKey(key),JSON.stringify({before:null,value:saved}));
      if(key in base && saved!==null && saved!==base[key])localStorage.setItem('before-cloud:'+key,saved);
      if(key in base && !pending(key)){if(base[key]===null)localStorage.removeItem(key);else localStorage.setItem(key,base[key]);}
    }
  }
  addEventListener('pagehide',flush);
  addEventListener('online',flush);
  addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
  addEventListener('storage',event=>{if(event.key?.startsWith(prefix+'pending:'))schedule();});
  schedule();
})();
