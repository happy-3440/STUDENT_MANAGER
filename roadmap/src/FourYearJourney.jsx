const journeyYears = [
  { title: 'Explore', color: '#8ceac5', goal: 'Try two or three fields and find a question you enjoy working on.', tasks: ['Complete the shared foundation', 'Try a small task in two different domains', 'Write down which domain you want to explore next'] },
  { title: 'Build', color: '#9bc8ff', goal: 'Choose a primary path and build two projects, including one with a teammate.', tasks: ['Choose a primary domain', 'Finish a small project and write its README', 'Build a second project with a teammate and record a demo'] },
  { title: 'Contribute', color: '#c2adff', goal: 'Take on a deeper technical problem and practise working with feedback.', tasks: ['Complete an advanced project in your domain', 'Contribute a fix, documentation or tests to a shared project', 'Seek feedback through an internship, mentor or student club'] },
  { title: 'Launch', color: '#ffc78e', goal: 'Turn your work into a portfolio you can explain in an interview.', tasks: ['Finish a capstone and document one design decision', 'Practise an interview and review the feedback', 'Polish your portfolio, résumé and project demos'] }
];
const journeyKey = 'skill-orbit-four-year-journey-v1';
function defaultStages() {
  return journeyYears.map((year, i) => ({
    ...year,
    tasks: year.tasks.map((label, j) => ({id: i*3+j, label}))
  }));
}
function loadJourney() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(journeyKey)) || {}; } catch {}
  const stages = defaultStages();
  if (Array.isArray(saved.stages) && saved.stages.length === 4) {
    saved.stages.forEach((stage,i) => {
      if (stage && typeof stage.title === 'string' && typeof stage.goal === 'string' &&
          journeyYears.some(y => y.color === stage.color) && Array.isArray(stage.tasks) &&
          stage.tasks.every(t => t && typeof t.label === 'string' && ['string','number'].includes(typeof t.id))) {
        stages[i] = stage;
      }
    });
  }
  const ids = new Set(stages.flatMap(s => s.tasks.map(t => t.id)));
  return {stages,
    year: Number.isInteger(saved.year) && saved.year >= 0 && saved.year < 4 ? saved.year : 0,
    checks: Array.isArray(saved.checks) ? [...new Set(saved.checks)].filter(id => id !== 0 && ids.has(id)) : [],
    view: saved.view === 'list' ? 'list' : 'orbit'
  };
}
function FourYearJourney({foundationComplete}) {
  const [state, setState] = Z.useState(loadJourney);
  const [angle, setAngle] = Z.useState(state.year * 90);
  const [saveError, setSaveError] = Z.useState(false);
  const [draft, setDraft] = Z.useState(null);
  const {year, checks, stages, view} = state;
  const current = stages[year];
  const checked = id => id === 0 ? foundationComplete : checks.includes(id);
  const yearTotal = i => stages[i].tasks.filter(task => checked(task.id)).length;
  const total = stages.reduce((sum, _, i) => sum + yearTotal(i), 0);
  const possible = stages.reduce((sum, stage) => sum + stage.tasks.length, 0);
  const nextTask = current.tasks.find(t => !checked(t.id));
  Z.useEffect(() => {
    try { localStorage.setItem(journeyKey, JSON.stringify(state)); setSaveError(false); }
    catch { setSaveError(true); }
  }, [state]);
  function choose(next) {
    if (draft) return;
    const shift = (next - year + 4) % 4;
    setAngle(a => a + (shift > 2 ? shift - 4 : shift) * 90);
    setState(s => ({...s, year: next}));
  }
  function toggle(id) {
    setState(s => ({...s, checks: s.checks.includes(id) ? s.checks.filter(x => x !== id) : [...s.checks,id]}));
  }
  function editTask(id, label) {
    setDraft(d => ({...d, tasks:d.tasks.map(t => t.id === id ? {...t,label} : t)}));
  }
  function save(event) {
    event.preventDefault();
    const updated = {...draft,title:draft.title.trim(),goal:draft.goal.trim(),
      tasks:draft.tasks.map(t=>({...t,label:t.label.trim()}))};
    if (!updated.title || !updated.goal || updated.tasks.some(t=>!t.label)) return;
    setState(s=>{
      const years=s.stages.map((stage,i)=>i===year?updated:stage);
      const ids=new Set(years.flatMap(stage=>stage.tasks.map(t=>t.id)));
      return {...s,stages:years,checks:s.checks.filter(id=>ids.has(id))};
    });
    setDraft(null);
  }
  return <section className="yr-journey" id="guide" aria-labelledby="yr-title">
    <header className="yr-heading"><div><h2 id="yr-title">Your four-year journey</h2><p>Choose a year to explore its milestones. Move at your own pace.</p></div>
      <div className="yr-total"><strong>{total} / {possible}</strong><span>milestones complete</span><progress aria-label="Journey progress" value={total} max={possible}/></div></header>
    <div className="yr-toolbar" role="group" aria-label="Journey display">
      {['orbit','list'].map(mode=><button type="button" key={mode} aria-pressed={view===mode} onClick={()=>setState(s=>({...s,view:mode}))}>{mode==='orbit'?'3D orbit':'Compact checklist'}</button>)}
    </div>
    <div className={'yr-layout'+(view==='list'?' yr-list-layout':'')}>
      {view==='orbit' && <div className="yr-chart" style={{'--yr-angle':angle+'deg'}}>
        <div className="yr-field" aria-hidden="true"><div className="yr-ring"/><div className="yr-core"/></div>
        <div className="yr-system">{stages.map((entry,i) =>
          <div key={i} className="yr-carrier" style={{'--yr-node':i*90+'deg','--yr-color':entry.color}}>
            <button className="yr-world" type="button" disabled={!!draft} onClick={() => choose(i)} aria-pressed={year===i}
              aria-label={'Year '+(i+1)+', '+entry.title+', '+yearTotal(i)+' of '+entry.tasks.length+' milestones'}>
              <span className="yr-planet" aria-hidden="true"/><span className="yr-name">Year {i+1}</span>
            </button>
          </div>)}</div>
      </div>}
      <div className="yr-detail" style={{'--yr-color':current.color}}>
        <div className="yr-selector" role="group" aria-label="Choose a year">{stages.map((entry,i)=><button type="button" key={i} disabled={!!draft} aria-pressed={year===i} onClick={()=>choose(i)}>Year {i+1}</button>)}</div>
        {draft ? <form className="yr-editor" onSubmit={save}>
          <h3>Customize Year {year+1}</h3>
          <label>Stage name<input required maxLength={55} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/></label>
          <label>Learning goal<textarea required rows={2} maxLength={360} value={draft.goal} onChange={e=>setDraft({...draft,goal:e.target.value})}/></label>
          <label>Stage color<select value={draft.color} onChange={e=>setDraft({...draft,color:e.target.value})}>{journeyYears.map((y,i)=><option key={y.color} value={y.color}>{['Mint','Sky blue','Lavender','Amber'][i]}</option>)}</select></label>
          <fieldset><legend>Milestones</legend>{draft.tasks.map((t,j)=>t.id===0 ?
            <p key={t.id}>Foundation progress updates automatically.</p> :
            <div className="yr-edit-row" key={t.id}><input aria-label={'Milestone '+(j+1)} maxLength={180} required value={t.label} onChange={e=>editTask(t.id,e.target.value)}/>
              <button type="button" aria-label={'Remove milestone '+(j+1)} disabled={draft.tasks.length===1} onClick={()=>setDraft({...draft,tasks:draft.tasks.filter(task=>task.id!==t.id)})}>Remove</button></div>)}
            <button type="button" onClick={()=>setDraft({...draft,tasks:[...draft.tasks,{id:'custom-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),label:''}]})}>+ Add milestone</button>
          </fieldset><div className="yr-editor-actions"><button type="submit" disabled={!draft.title.trim()||!draft.goal.trim()||draft.tasks.some(t=>!t.label.trim())}>Save changes</button>
            <button type="button" onClick={()=>setDraft(null)}>Cancel</button></div>
        </form> : <div key={year} className="yr-panel"><div className="yr-detail-head"><h3>{current.title}</h3><span>{yearTotal(year)} / {current.tasks.length}</span></div>
          <p>{current.goal}</p><p className="yr-next">{nextTask ? 'Up next · '+nextTask.label : 'All milestones complete for this year.'}</p><div className="yr-checks">{current.tasks.map(({id,label})=>{
            return <div className="yr-task" key={id}>{id===0 ?
              <a href="#foundation"><span aria-hidden="true">{foundationComplete?'✓':'↗'}</span>{label}<small>{foundationComplete?'Complete':'Open'}</small></a> :
              <label><input type="checkbox" checked={checked(id)} onChange={()=>toggle(id)}/>{label}</label>}</div>;
          })}</div>
          <button type="button" className="yr-customize" onClick={()=>setDraft(current)}>Customize this year</button>
        </div>}<small className="yr-status" role="status">{saveError?'Browser storage is unavailable. Progress lasts for this visit.':draft?'Save changes or cancel to leave the editor.':'Journey saved on this device.'}</small>
      </div>
    </div>
  </section>;
}
