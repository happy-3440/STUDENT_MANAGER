import React from 'react';
import paths from './specializations.json';
import './specializations.css';

export default function Specializations({domain}) {
  return <section className="specializations" aria-label="Specialization guides">
    <h4>Choose a specialization</h4>
    <p>Start with the domain basics below. Open the option that matches what you want to build, then follow its steps using the linked material.</p>
    <div className="specialization-grid">{paths[domain].map(path =>
      <details key={path.name}>
        <summary><strong>{path.name}</strong><span>{path.fit}</span></summary>
        <ol>{path.steps.map(step => <li key={step}>{step}</li>)}</ol>
        <p><b>Project checkpoint</b> {path.project}</p>
        <a href={path.url} target="_blank" rel="noreferrer">{path.label} ↗</a>
      </details>
    )}</div>
  </section>;
}
