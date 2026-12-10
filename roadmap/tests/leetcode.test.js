import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseLeetCodeUsername} from '../src/leetcode.js';
test('accepts usernames and LeetCode profile URLs',()=>{assert.equal(parseLeetCodeUsername(' Ada_1 '),'Ada_1');assert.equal(parseLeetCodeUsername('https://leetcode.com/u/Ada_1/'),'Ada_1');assert.equal(parseLeetCodeUsername('https://leetcode.com/Ada_1/'),'Ada_1')});
test('rejects unrelated and malformed URLs',()=>{for(const input of ['https://example.com/u/alice','http://leetcode.com/u/alice','https://leetcode.com/u/alice/?x=1','../../alice','name with spaces'])assert.equal(parseLeetCodeUsername(input),null)});
