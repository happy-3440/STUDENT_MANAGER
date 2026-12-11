async function openCurriculum() {
  let profile = null;
  if (location.protocol !== 'file:') {
    try {
      const response = await fetch('../api/services', {cache:'no-store', signal:AbortSignal.timeout(5000)});
      if (response.ok && response.headers.get('content-type')?.includes('application/json')) profile = await response.json();
    } catch { /* Standalone and offline copies support the original guest workspace. */ }
  }
  window.orbitStorageSuffix = profile?.githubUser ? ':github:' + (profile.githubId ?? profile.githubUser.toLowerCase()) : '';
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
