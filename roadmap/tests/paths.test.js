import {test} from 'node:test';
import assert from 'node:assert/strict';
import {foundation,domains,topics} from '../src/paths.js';
test('foundation skills and domain paths have unique identifiers and actionable resources',()=>{
 assert.equal(new Set(foundation.map(x=>x.id)).size,foundation.length);
 assert.equal(new Set(domains.map(x=>x.id)).size,domains.length);
 for(const item of foundation){assert.ok(item.title&&item.description);assert.match(item.resource.url,/^https:\/\//)}
 for(const domain of domains){assert.ok(domain.phases.length>=3);assert.ok(domain.projects.length);assert.ok(domain.avoid);assert.ok(domain.resources.length);for(const resource of domain.resources)assert.match(resource.url,/^https:\/\//)}
});
test('every domain has a non-empty topic checklist for every phase',()=>{for(const domain of domains){assert.equal(topics[domain.id]?.length,domain.phases.length,domain.id);for(const group of topics[domain.id])assert.ok(group.length>0)}});
