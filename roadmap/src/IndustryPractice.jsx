import React from 'react';
import exercises from './industry.json';

export default function IndustryPractice({ domain, phase }) {
  const exercise = exercises[domain][phase];
  return (
    <section className="industry-practice">
      <h5>{exercise.skill}</h5>
      <p>{exercise.assignment}</p>
      <a href={exercise.url} target="_blank" rel="noreferrer">{exercise.material} ↗</a>
      <p><strong>Check your work. </strong>{exercise.checkpoint}</p>
    </section>
  );
}
