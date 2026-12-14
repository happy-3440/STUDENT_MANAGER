async function openCurriculum() {
  let profile = null;
  if (location.protocol !== 'file:') {
    try {
      const response = await fetch('../api/services', {cache:'no-store', signal:AbortSignal.timeout(5000)});
      if (response.ok && response.headers.get('content-type')?.includes('application/json')) profile = await response.json();
    } catch { /* Standalone and offline copies support the original guest workspace. */ }
  }
  window.orbitStorageSuffix = profile?.githubUser ? ':github:' + (profile.githubId ?? profile.githubUser.toLowerCase()) : '';
  if(window.studentSync){
    const storage=window.studentSync.storage;
    if(window.orbitStorageSuffix){
      const keys=['skill-orbit-paths-v1','skill-orbit-leetcode-profile-v1','skill-orbit-four-year-journey-v1','skill-orbit-kunal-v2','skill-orbit-python-v1','skill-orbit-python-course-v1'];
      for(const key of keys){
        const legacy=localStorage.getItem(key+window.orbitStorageSuffix);
        if(!legacy)continue;
        const marker='orbit-import:'+key+window.orbitStorageSuffix;
        if(localStorage.getItem(marker))continue;
        const current=storage.getItem(key);
        const merge=(a,b)=>a && b && typeof a==='object' && typeof b==='object' && !Array.isArray(a) && !Array.isArray(b)
          ? Object.fromEntries([...new Set([...Object.keys(a),...Object.keys(b)])].map(k=>[k,k in b?merge(a[k],b[k]):a[k]])) : b;
        storage.setItem(key,current?JSON.stringify(merge(JSON.parse(legacy),JSON.parse(current))):legacy);
        localStorage.setItem(marker,'1');
      }
    }
    window.orbitStorageSuffix='';
  }
  document.querySelector('#orbit-account').textContent = profile?.githubUser ? '@' + profile.githubUser : (window.studentCloud || window.studentSync) ? 'Cloud workspace' : 'Guest workspace';
  const script = document.createElement('script');
  script.src = document.body.dataset.roadmap === 'journey' ? './journey.js' : './curriculum.js';
  script.onerror = () => { document.querySelector('#root').textContent = 'Skill Orbit could not load. Reload this page to try again.'; };
  document.body.append(script);
}
openCurriculum();
window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
document.addEventListener('keydown', event => {
  if (event.altKey && event.code === 'KeyJ' && !event.ctrlKey && !event.metaKey) {
    event.preventDefault(); location.assign('../index.html#assistant');
  }
});
