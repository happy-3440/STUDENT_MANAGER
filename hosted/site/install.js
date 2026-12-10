(() => {
  let promptEvent;
  const standalone = matchMedia('(display-mode: standalone)');
  const update = () => {
    const button = document.querySelector('#installApp');
    if (button) button.hidden = standalone.matches || navigator.standalone === true;
  };
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    promptEvent = event;
  });
  window.addEventListener('appinstalled', () => {
    promptEvent = null;
    document.querySelector('#installApp').hidden = true;
    document.querySelector('#installHelp')?.remove();
  });
  standalone.addEventListener?.('change', update);
  document.addEventListener('DOMContentLoaded', () => {
    const button = document.querySelector('#installApp');
    if (!button) return;
    update();
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
    button.onclick = async () => {
      if (promptEvent) {
        const event = promptEvent;
        promptEvent = null;
        try { await event.prompt(); await event.userChoice; return; } catch { /* Show manual instructions. */ }
      }
      let help = document.querySelector('#installHelp');
      if (help) { help.remove(); return; }
      help = document.createElement('p');
      help.id = 'installHelp';
      help.className = 'summary-strip';
      help.setAttribute('role','status');
      help.textContent = 'In Android Chrome, open ⋮ → Add to home screen → Install. On desktop, use the install icon in the address bar when available. ';
      const apk = document.createElement('a');
      apk.href = 'https://github.com/happy-3440/STUDENT_MANAGER/releases/latest';
      apk.textContent = 'Download the Android APK';
      help.append(apk);
      button.parentElement.after(help);
    };
  });
})();
