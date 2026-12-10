import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {toggle,stats,streak} from '../src/logic.js';
const nodes=JSON.parse(readFileSync(new URL('../src/roadmap.json',import.meta.url)));
test('tree has unique IDs, valid parents and no dependency cycles',()=>{const byId=new Map(nodes.map(n=>[n.id,n]));assert.equal(byId.size,nodes.length);const visited=new Set(),stack=new Set();function visit(id){assert.ok(byId.has(id),`missing ${id}`);assert.ok(!stack.has(id),`cycle at ${id}`);if(visited.has(id))return;stack.add(id);byId.get(id).parents.forEach(visit);stack.delete(id);visited.add(id)}nodes.forEach(n=>visit(n.id))});
test('locks, completion, undo dependency and XP work',()=>{const a=nodes.find(n=>n.id==='java-syntax'),b=nodes.find(n=>n.id==='java-oop');let p={};assert.match(toggle(b,nodes,p).error,/prerequisites/);p=toggle(a,nodes,p,'2026-01-01').progress;p=toggle(b,nodes,p,'2026-01-02').progress;assert.equal(stats(nodes,p).Java.xp,110);assert.match(toggle(a,nodes,p).error,/depends/);p=toggle(b,nodes,p).progress;p=toggle(a,nodes,p).progress;assert.equal(stats(nodes,p).Java.xp,0)});
test('streak counts consecutive local dates ending today or yesterday',()=>{const p={a:{status:'done',completedDate:'2026-12-07'},b:{status:'done',completedDate:'2026-12-08'}};assert.equal(streak(p,'2026-12-09'),2);assert.equal(streak(p,'2026-12-10'),0)});
