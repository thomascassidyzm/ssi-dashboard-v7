const test = require('node:test'); const assert = require('node:assert');
const { plan } = require('./staging-activate.cjs');
const base = { dirty: false, branch: 'deploy/staging', head: 'a'.repeat(40), target: 'b'.repeat(40), isAncestor: true };
test('fast-forward goes', () => assert.equal(plan(base).go, true));
test('dirty tree never touched', () => assert.equal(plan({ ...base, dirty: true }).go, false));
test('wrong branch refused', () => assert.equal(plan({ ...base, branch: 'main' }).go, false));
test('diverged refused', () => assert.equal(plan({ ...base, isAncestor: false }).go, false));
test('already there is done', () => assert.equal(plan({ ...base, target: base.head }).done, true));
