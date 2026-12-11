// Local student tools share the existing app's navigation and storage.
function newStudentId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
}

function readStudentData(key, fallback) {
  try { return JSON.parse((window.studentSync?.storage ?? window.studentCloud?.storage ?? localStorage).getItem(key)) ?? fallback; }
  catch { return fallback; }
}

function saveStudentData(key, value) {
  try { (window.studentSync?.storage ?? window.studentCloud?.storage ?? localStorage).setItem(key, JSON.stringify(value)); return true; }
  catch { showUndoToast('Storage is full or unavailable. This change could not be saved.'); return false; }
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function action(label, handler) {
  const button = element('button', label);
  button.type = 'button';
  button.onclick = handler;
  return button;
}

function taskMatches(task) {
  switch ($('#taskView').value) {
    case 'open': return !task.done;
    case 'done': return task.done;
    case 'due': return !task.done && task.due && task.due <= keyOf(new Date());
    default: return true;
  }
}
$('#taskView').onchange = drawTasks;
$('#homeTask').onclick = () => { go(3); openTask(); };
$('#homeNote').onclick = () => { go(4); openNote(null); };
$$('.tile[data-go]').forEach(tile => {
  tile.tabIndex = 0;
  tile.setAttribute('role', 'button');
  tile.onkeydown = event => {
    if (['Enter', ' '].includes(event.key)) { event.preventDefault(); tile.click(); }
  };
});

function drawAssignmentNext() {
  const assignments = subs.flatMap(subject => subject.assigns
    .filter(item => item.due && !item.done)
    .map(item => ({ ...item, subject: subject.name }))).sort((a, b) => a.due.localeCompare(b.due));
  const box = $('#assignmentNext'), first = assignments[0];
  box.hidden = !first;
  if (first) box.replaceChildren(element('small', 'Next assignment'), element('strong', first.name + ' · ' + first.subject), element('span', dueInfo(first).txt));
}

function drawAttendanceWatch() {
  const below = subs.filter(subject => {
    const {P, A} = tally(subject);
    return P + A > 0 && 100 * P < subject.req * (P + A);
  });
  const box = $('#attWatch');
  box.hidden = !below.length;
  box.replaceChildren(element('small', 'Below your attendance target'));
  below.forEach(subject => box.append(action(subject.name + ' ›', () => { sel = subject.id; drawAtt(); })));
}

// Checked lines are matched by text and occurrence so editing a list preserves its ticks.
function checkedLines(note, body) {
  const prior = new Map();
  for (const item of note?.items || []) {
    if (!prior.has(item.text)) prior.set(item.text, []);
    prior.get(item.text).push(item.done);
  }
  return body.split('\n').map(line => line.trim()).filter(Boolean)
    .map(text => ({ text, done: prior.get(text)?.shift() || false }));
}

function saveNotebookEntry(title, body) {
  const old = notes.find(n => n.id === editId);
  const items = $('#noteKind').value === 'list' ? checkedLines(old, body) : null;
  const entry = {...old, id:old?.id ?? Date.now(), title, body, items, color:nColor, pinned:nPin};
  const next = old ? notes.map(n => n.id === editId ? entry : n) : [entry, ...notes];
  if (!saveStudentData('sm_notes', next)) return false;
  notes = next;
  if (!old) { $('#noteSearch').value = ''; $('#noteView').value = 'active'; }
  return true;
}

function updateNoteFormat() {
  const list = $('#noteKind').value === 'list';
  $('#noteBodyLabel').textContent = list ? 'Checklist · one item per line' : 'Note';
  $('#nbody').placeholder = list ? 'Notebook\nCharger\nLab manual' : 'Write a thought or reminder';
}
function setupNoteEditor(note) {
  $('#noteKind').value = note?.items ? 'list' : 'text';
  updateNoteFormat();
  const archive = $('#archiveNote');
  archive.hidden = !note;
  archive.textContent = note?.archived ? 'Restore to my notes' : 'Archive note';
  archive.onclick = () => {
    const next = notes.map(n => n.id === note.id ? {...n, archived: !n.archived} : n);
    if (!saveStudentData('sm_notes', next)) return;
    notes = next;
    closeNote(); drawRem();
  };
}
$('#npin').onclick = () => { nPin = !nPin; drawPinBtn(); };
$('#noteKind').onchange = updateNoteFormat;
$('#noteSearch').oninput = drawRem;
$('#noteView').onchange = drawRem;

function drawRem() {
  const view = $('#noteView').value, query = $('#noteSearch').value.trim().toLowerCase();
  const found = notes.filter(n => Boolean(n.archived) === (view === 'archive')
    && (view !== 'lists' || n.items) && [n.title,n.body].some(text => String(text || '').toLowerCase().includes(query)));
  const pinned = found.filter(n => n.pinned), other = found.filter(n => !n.pinned);
  $('#pinlbl').hidden = !pinned.length;
  $('#otherlbl').hidden = !pinned.length || !other.length;
  $('#noteempty').hidden = !!found.length;
  $('#noteempty').textContent = query ? 'No matching notes. Try another word.' : view === 'archive' ? 'Archived notes appear here.' : view === 'lists' ? 'Create a note and choose Checklist to start a list.' : 'Save a thought, a deadline or a packing list with + New note.';
  for (const [grid, entries] of [[$('#pingrid'), pinned], [$('#othergrid'), other]]) {
    grid.replaceChildren();
    for (const note of entries) {
      const card = element('article', '', 'ncard');
      card.style.background = colorBg(note.color);
      if (note.color !== 'd') card.classList.add('tinted');
      const edit = action(note.title || (note.items ? 'Checklist' : 'Untitled note'), () => openNote(note.id));
      edit.className = 'note-edit';
      edit.setAttribute('aria-label', 'Edit ' + edit.textContent);
      card.append(edit);
      if (note.items) {
        note.items.forEach((item, i) => {
          const label = element('label', '', 'check-line'), tick = document.createElement('input');
          tick.type = 'checkbox'; tick.checked = item.done;
          tick.onchange = () => {
            const previous = item.done;
            item.done = tick.checked;
            if (!persistNotes()) { item.done = previous; tick.checked = previous; }
          };
          label.append(tick, element('span', item.text)); card.append(label);
        });
      } else {
        const body = element('div', note.body || '', 'nbody');
        body.onclick = () => openNote(note.id); card.append(body);
      }
      if (note.pinned) card.append(element('small', 'Pinned'));
      grid.append(card);
    }
  }
}

const routineDefaults = ['Pack for tomorrow', 'Review today’s notes'].map((name,i) => ({ id: String(i), name }));
let routines = readStudentData('sm_routines', routineDefaults);
let focus = readStudentData('sm_focus', { minutes:25, ends:0, remaining:1500, state:'ready' });
let lifeTick = 0, dayOnScreen = '';
function dayLog() {
  const day = keyOf(new Date()), log = readStudentData('sm_daily', {});
  return day === log.day ? log : {day, water:0, checks:[]};
}
function drawDaily() {
  const log = dayLog();
  dayOnScreen = log.day;
  $('#wl').textContent = (log.water / 1000).toLocaleString(undefined, {maximumFractionDigits:2}) + ' L';
  $('#water').style.height = Math.min(100, log.water / 3000 * 100) + '%';
  $('#unsip').disabled = !log.water;
  $('#routineCount').textContent = routines.filter(r => log.checks.includes(r.id)).length + ' / ' + routines.length;
  const rows = $('#routineRows'); rows.replaceChildren();
  for (const routine of routines) {
    const row = element('div', '', 'routine-row'), label = element('label', '', 'check-line');
    const tick = document.createElement('input'); tick.type = 'checkbox'; tick.checked = log.checks.includes(routine.id);
    tick.onchange = () => {
      const current = dayLog();
      current.checks = current.checks.filter(id => id !== routine.id);
      if (tick.checked) current.checks.push(routine.id);
      saveStudentData('sm_daily', current); drawDaily();
    };
    label.append(tick, element('span', routine.name));
    const remove = action('×', () => {
      const next = routines.filter(r => r.id !== routine.id);
      if (saveStudentData('sm_routines', next)) { routines = next; drawDaily(); }
    });
    remove.setAttribute('aria-label', 'Remove ' + routine.name);
    row.append(label, remove); rows.append(row);
  }
}
function changeWater(delta) {
  const current = dayLog();
  current.water = Math.max(0, current.water + delta);
  saveStudentData('sm_daily', current); drawDaily();
}
$('#sip').onclick = () => changeWater(250);
$('#unsip').onclick = () => changeWater(-250);
$('#routineForm').onsubmit = event => {
  event.preventDefault();
  const input = $('#routineName'), name = input.value.trim();
  if (!name) return;
  const next = [...routines, {id:newStudentId(), name}];
  if (saveStudentData('sm_routines', next)) { routines = next; input.value=''; drawDaily(); }
};

function remainingSeconds() {
  return focus.state === 'running' ? Math.max(0, Math.ceil((focus.ends - Date.now()) / 1000)) : focus.remaining;
}
function drawFocus() {
  const seconds = remainingSeconds();
  if (seconds === 0 && focus.state === 'running') {
    focus.state = 'finished'; focus.remaining = 0; saveStudentData('sm_focus', focus);
  }
  $('#focusTime').textContent = String(Math.floor(seconds / 60)).padStart(2,'0') + ':' + String(seconds % 60).padStart(2,'0');
  $('.focus-dial').style.setProperty('--sweep', (360 * seconds / (60 * focus.minutes)) + 'deg');
  $('#focusLength').value = focus.minutes;
  $('#focusLength').disabled = ['paused','running'].includes(focus.state);
  $('#focusStart').textContent = ({running:'Pause',paused:'Resume',finished:'Start again',ready:'Start focus'})[focus.state];
  $('#focusReset').hidden = focus.state === 'ready';
  $('#focusStatus').textContent = focus.state === 'finished' ? 'Session complete. Time for a break.' : focus.state === 'paused' ? 'Session paused' : '';
}
function resetFocus() {
  const minutes = Number($('#focusLength').value);
  focus = { minutes, ends:0, remaining:minutes * 60, state:'ready' };
  saveStudentData('sm_focus', focus); drawFocus();
}
$('#focusLength').onchange = resetFocus;
$('#focusReset').onclick = resetFocus;
$('#focusStart').onclick = () => {
  if (focus.state === 'running' && remainingSeconds() > 0) {
    focus.remaining = remainingSeconds(); focus.state = 'paused';
  } else {
    focus.ends = Date.now() + (remainingSeconds() || focus.minutes * 60) * 1000;
    focus.state = 'running';
  }
  saveStudentData('sm_focus', focus); drawFocus();
};
function drawLife() {
  drawDaily(); drawFocus(); clearInterval(lifeTick);
  lifeTick = setInterval(() => {
    if (cur !== 5 || document.hidden) { clearInterval(lifeTick); return; }
    drawFocus(); if (dayOnScreen !== keyOf(new Date())) drawDaily();
  }, 1000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && cur === 5) drawLife(); });

let practice = readStudentData('sm_practice', []);
function drawPractice() {
  const list = $('#practiceList');
  list.replaceChildren();
  if (!practice.length) { list.append(element('p', 'Your first logged problem will appear here.')); return; }
  for (const entry of practice) {
    const row = element('div', '', 'routine-row'), details = element('div','');
    details.append(element('strong',entry.name), element('small', [fmtDate(entry.day),entry.difficulty,entry.outcome].join(' · ')));
    const remove = action('×', () => {
      const next = practice.filter(p => p.id !== entry.id);
      if (saveStudentData('sm_practice', next)) { practice = next; drawPractice(); }
    });
    remove.setAttribute('aria-label', 'Remove ' + entry.name);
    row.append(details,remove); list.append(row);
  }
}
$('#practiceForm').onsubmit = event => {
  event.preventDefault();
  const input = $('#problemName'), name = input.value.trim();
  if (!name) return;
  const next = [{id:newStudentId(), name, day:keyOf(new Date()), difficulty:$('#difficulty').value, outcome:$('#outcome').value}, ...practice];
  if (saveStudentData('sm_practice', next)) { practice = next; input.value=''; drawPractice(); }
};

async function companion(path, options) {
  const response = await fetch(path, {...options, signal:AbortSignal.timeout(45000)});
  if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('Open Student Manager with its local server.');
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'The request failed. Please try again.');
  return data;
}
async function services() {
  if (location.protocol === 'file:') return null;
  try { return await companion('/api/services'); } catch { return null; }
}
let githubLogin = '';
function rememberStudioSession() {
  sessionStorage.setItem('sm_studio_return', sess || 'github');
}
$('#openOrbit').onclick = rememberStudioSession;
$('#openClassic').onclick = rememberStudioSession;
$('#ghLogin').onclick = rememberStudioSession;
$('#welcomeGitHub').onclick = rememberStudioSession;

async function resumeStudioSession() {
  const target = location.hash;
  const returning = target === '#code' || target === '#assistant';
  const prior = sessionStorage.getItem('sm_studio_return');
  const config = await services();
  $('#welcomeGitHub').hidden = !config?.github;
  if (sess || !authOpen) return;
  if(config?.student){acct=config.student;sess='1';hideAuth();drawHome();return}
  githubLogin = config?.githubUser || '';
  if (returning && prior === '1' && acct && (window.studentSync?.storage ?? window.studentCloud?.storage ?? localStorage).getItem('sm_access')) sess = '1';
  else if (githubLogin) sess = 'github';
  else if (returning && prior === 'guest') sess = 'guest';
  if (!sess) return;
  hideAuth();
  go(target === '#assistant' ? 6 : 7);
}
async function disconnectGitHub() {
  try {
    await companion('/api/github/logout', {method:'POST'});
    githubLogin = ''; return true;
  } catch (error) {
    showUndoToast('GitHub sign-out failed. Try again.'); return false;
  }
}
async function drawCode() {
  drawPractice();
  const login = $('#ghLogin'), logout = $('#ghLogout'), status = $('#ghStatus');
  login.hidden = true; logout.hidden = true;
  const config = await services();
  if (config?.cloud) { status.textContent='Keep track of projects and contributions on GitHub.'; login.textContent='Open GitHub';login.href='https://github.com/';login.target='_blank';login.rel='noopener noreferrer';login.hidden=false;return; }
  if (sess === 'github' && config && !config.githubUser) {
    githubLogin = ''; await signOut(); return;
  }
  if (config) githubLogin = config.githubUser || '';
  if (config && githubLogin) {
    status.textContent = 'Signed in as @' + githubLogin; logout.hidden = false;
  } else if (config?.github) {
    status.textContent = 'Use your GitHub profile for Skill Orbit.'; login.hidden = false;
  } else {
    status.textContent = 'Explore projects on GitHub or open your learning roadmap below.';
    login.textContent = 'Explore GitHub'; login.href = 'https://github.com/explore';
    login.target = '_blank'; login.rel = 'noopener noreferrer'; login.hidden = false;
  }
}
$('#ghLogout').onclick = async () => {
  if (!await disconnectGitHub()) return;
  if (sess === 'github') { await signOut(); return; }
  await drawCode();
};

let localChat = [], chatMode = '', chatGeneration = 0;
function resetAssistant() {
  chatGeneration++; localChat = []; aiLoaded = false; aiBusy = false; chatMode = '';
  $('#aiinput').value = ''; $('#aimsgs').replaceChildren(); $('#aierr').textContent = '';
  $('#aithinking').hidden = true;
}
async function openAiTab() {
  const generation = chatGeneration;
  if (aiBusy) return;
  $('#aisend').disabled = true;
  const config = await services();
  if (generation !== chatGeneration || cur !== 6) return;
  if(config?.cloud && !config.ai){chatMode='offline';$('#aisignedout').hidden=false;$('#aisignedout').textContent='The study assistant is available in the configured companion server.';$('#aichat').hidden=true;$('#aiinputrow').hidden=true;$('#aiStarters').hidden=true;return;}
  if (!config?.ai && sess === '1' && acct) {
    chatMode = 'legacy'; $('#aisend').disabled = false; $('#aiinput').disabled = false;
    await openLegacyAi(); return;
  }
  chatMode = config?.ai ? 'local' : 'offline';
  $('#aisignedout').hidden = chatMode === 'local';
  $('#aisignedout').textContent = config ? 'To enable AI, set OPENAI_API_KEY and restart the local server.' : 'Open the app through its local server to use AI as a guest.';
  $('#aichat').hidden = false; $('#aiinputrow').hidden = false; $('#aiStarters').hidden = false;
  $('#aiinput').disabled = false; $('#aisend').disabled = chatMode !== 'local';
  aiRenderHistory(localChat);
}
async function aiSendMessage() {
  if (chatMode === 'legacy') return sendLegacyAi();
  const input = $('#aiinput'), text = input.value.trim(), generation = chatGeneration;
  if (aiBusy || chatMode !== 'local' || !text) return;
  aiBusy = true; $('#aisend').disabled = true; input.disabled = true; $('#aierr').textContent = '';
  const messages = [...localChat,{role:'user',content:text}];
  aiRenderHistory(messages); $('#aithinking').hidden = false; input.value = '';
  try {
    const answer = await companion('/api/study', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({messages:messages.slice(-9)}) });
    if (generation !== chatGeneration) return;
    localChat = [...messages,{role:'assistant',content:answer.reply}]; aiRenderHistory(localChat);
  } catch (error) {
    if (generation !== chatGeneration) return;
    aiRenderHistory(localChat); input.value = text; $('#aierr').textContent = error.message;
  } finally {
    if (generation === chatGeneration) {
      aiBusy = false; input.disabled = false; $('#aisend').disabled = false; $('#aithinking').hidden = true;
      if (cur === 6) { input.focus(); input.scrollIntoView({block:'nearest'}); }
    }
  }
}
$('#aisend').onclick = aiSendMessage;
$('#aiinput').addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {event.preventDefault(); aiSendMessage();}
});
const promptTemplates = ['Explain this concept with an example: ', 'Quiz me one question at a time on ', 'Help me plan my revision for '];
$$('#aiStarters button').forEach((button,i) => button.onclick = () => {
  if (aiBusy) return;
  $('#aiinput').value = promptTemplates[i]; $('#aiinput').focus();
});
$('#aisub').textContent = 'Ask a study question · Alt + J to open';
document.addEventListener('keydown', event => {
  if (event.altKey && !event.ctrlKey && !event.metaKey && event.code === 'KeyJ' && !event.repeat
      && signedIn() && !authOpen && !introActive && !$('.scrim:not([hidden])')) {
    event.preventDefault(); go(6); $('#aiinput').focus();
  }
});
