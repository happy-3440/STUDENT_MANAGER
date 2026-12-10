import React from 'react';
import Roadmap3D from './Roadmap3D.jsx';

const sheet = 'https://takeuforward.org/prep-hub/strivers-a2z-dsa-sheet';
const sections = [
  ['Beginner Problems', 'Trace loops and functions on paper, then estimate how runtime changes as input grows.'],
  ['Sorting', 'Sort a short list by hand and count comparisons.'],
  ['Arrays', 'Scan an array and test the empty and single-element cases.'],
  ['Hashing', 'Use a frequency map to count repeated values.'],
  ['Binary Search', 'Trace how each comparison removes part of the search range.'],
  ['Strings (Basic and Medium)', 'Compare characters and practise building a result string.'],
  ['Recursion', 'Write a base case and trace how a smaller input returns its result.'],
  ['Linked-List', 'Draw the links before inserting, deleting or reversing a node.'],
  ['Bit Manipulation', 'Represent small numbers in binary and test a bit mask.'],
  ['Greedy Algorithms', 'Explain why a local choice works and try to find a counterexample.'],
  ['Sliding Window / 2 Pointer', 'Track which elements enter and leave a moving window.'],
  ['Stack / Queues', 'Choose the right removal order for brackets or pending tasks.'],
  ['Binary Trees', 'Walk a small tree in depth-first and breadth-first order.'],
  ['Binary Search Trees', 'Use the ordering rule to find a key.'],
  ['Heaps', 'Use a priority queue to retain the largest few values.'],
  ['Graphs', 'Represent edges and trace a traversal without visiting a node twice.'],
  ['Dynamic Programming', 'Define a state and reuse the results of smaller problems.'],
  ['Tries', 'Build a small prefix index and trace a word lookup.'],
  ['Strings (Advanced Algo)', 'Compare direct pattern matching with a method that reuses earlier comparisons.'],
  ['Maths', 'Check divisibility and reason about factors before coding a solution.'],
];

export default function StriverRoute() {
  return (
    <div className="striver-route">
      <h4>Study DSA with Striver</h4>
      <p>Start with Beginner Problems and follow the sections in order. For each section, try a problem in Java, explain your solution, then use the foundation checkpoints below to record your progress.</p>
      <a href={sheet} target="_blank" rel="noreferrer">Open the official A2Z sheet on takeUforward ↗</a>
      <Roadmap3D name="Striver A2Z" stops={sections.map(([title, task]) => ({
        title, description: task, group: 'DSA foundation', action: 'Study this section on TUF ↗',
        href: sheet + '#:~:text=' + encodeURIComponent(title)
      }))}/>
      <details>
        <summary>View all {sections.length} study sections in order</summary>
        <ol>{sections.map(([title, task]) => (
          <li key={title}>
            <a href={sheet + '#:~:text=' + encodeURIComponent(title)} target="_blank" rel="noreferrer">{title} ↗</a>
            <span>{task}</span>
          </li>
        ))}</ol>
        <p>If the sheet opens at the top, select the matching section name on TUF.</p>
      </details>
      <h4>Foundation checkpoints</h4>
    </div>
  );
}
