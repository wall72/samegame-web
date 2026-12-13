const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Code.gs is a plain script; load its pure helpers into a sandbox (Apps Script globals are not needed for them).
const source = fs.readFileSync(path.join(__dirname, '..', 'server', 'apps-script', 'Code.gs'), 'utf8');
const sandbox = {};
vm.runInNewContext(source, sandbox);

const valid = { name: ' 민수 ', mode: 'normal', score: 1234, remaining: 5, cleared: false };

test('validateSubmission_ accepts a good record and cleans the name', () => {
    assert.deepEqual({ ...sandbox.validateSubmission_(valid) },
        { name: '민수', mode: 'normal', score: 1234, remaining: 5, cleared: false });
    assert.equal(sandbox.validateSubmission_({ ...valid, name: '' }).name, '익명');
    assert.equal(sandbox.validateSubmission_({ ...valid, name: 'x'.repeat(40) }).name.length, 12);
    assert.ok(sandbox.validateSubmission_({ ...valid, mode: 'hard' }));
    assert.ok(sandbox.validateSubmission_({ ...valid, remaining: 0, cleared: true }));
});

test('validateSubmission_ rejects bad modes, scores and inconsistent clears', () => {
    for (const bad of [{ mode: 'easy' }, { mode: undefined }, { score: -1 }, { score: 1.5 },
        { score: '1234' }, { score: 1e9 }, { remaining: -1 }, { remaining: 109 },
        { cleared: 'yes' }, { cleared: true }]) {
        assert.equal(sandbox.validateSubmission_({ ...valid, ...bad }), null, JSON.stringify(bad));
    }
});

test('topEntries_ orders by score then newest, per mode, and keeps 20 per mode', () => {
    const row = (timestamp, name, mode, score, remaining, cleared) =>
        [timestamp, name, mode, score, remaining, cleared];
    const rows = [row(1, 'a', 'normal', 100, 3, false), row(2, 'b', 'normal', 300, 0, true),
        row(3, 'c', 'normal', 300, 2, false), row(4, 'h', 'hard', 50, 9, false),
        row(5, 'x', 'easy', 999, 0, true), ['bad']];
    const result = sandbox.topEntries_(rows);
    assert.deepEqual(Array.from(result, e => e.name), ['c', 'b', 'a', 'h']);
    assert.equal(result[1].cleared, true);
    assert.equal(result[0].cleared, false);

    const many = Array.from({ length: 30 }, (_, i) => row(i + 1, `p${i}`, 'normal', i, 1, false));
    const top = sandbox.topEntries_(many);
    assert.equal(top.length, 20);
    assert.equal(top[0].name, 'p29');
});
