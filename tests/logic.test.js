const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logic.js');

const emptyBoard = () => L.createEmptyBoard();

// Deterministic rng that walks through the given sequence of [0,1) values.
const seq = values => { let i = 0; return () => values[i++ % values.length]; };

// Board from rows of characters: '.' is empty, digits are tile colors. Missing rows stay empty.
const boardFrom = rows => {
    const board = emptyBoard();
    rows.forEach((line, r) => {
        [...line].forEach((ch, c) => {
            board[r][c] = ch === '.' ? null : Number(ch);
        });
    });
    return board;
};

test('createBoard fills the whole 9x12 board with colors below the mode size', () => {
    for (const mode of Object.keys(L.MODES)) {
        const board = L.createBoard(mode);
        assert.equal(board.length, L.ROWS);
        assert.equal(L.countFilled(board), L.ROWS * L.COLS);
        board.forEach(line => {
            assert.equal(line.length, L.COLS);
            line.forEach(value => {
                assert.ok(Number.isInteger(value) && value >= 0 && value < L.MODES[mode]);
            });
        });
    }
    assert.equal(L.MODES.normal, 4);
    assert.equal(L.MODES.hard, 5);
    assert.equal(L.createBoard('hard', seq([0.999]))[0][0], 4);
});

test('findGroup flood-fills 4-connected same-color tiles, clicked cell first', () => {
    const board = boardFrom([
        '00.1',
        '0.11',
        '.1..'
    ]);
    const group = L.findGroup(board, 0, 0);
    assert.equal(group.length, 3);
    assert.deepEqual(group[0], [0, 0]);
    // The 1 at (2,1) touches the other 1s only diagonally, so it stays out of their group.
    assert.equal(L.findGroup(board, 0, 3).length, 3);
    assert.equal(L.findGroup(board, 2, 1).length, 1);
    const diag = boardFrom([
        '0.',
        '.0'
    ]);
    assert.equal(L.findGroup(diag, 0, 0).length, 1);
    assert.deepEqual(L.findGroup(board, 0, 2), [], 'empty cell');
    assert.deepEqual(L.findGroup(board, -1, 0), [], 'out of board');
});

test('groupScore is (n-2)^2', () => {
    assert.equal(L.groupScore(1), 0);
    assert.equal(L.groupScore(2), 0);
    assert.equal(L.groupScore(3), 1);
    assert.equal(L.groupScore(5), 9);
    assert.equal(L.groupScore(12), 100);
});

test('removeGroup applies gravity and does not modify the input', () => {
    const board = emptyBoard();
    board[9][0] = 1;
    board[10][0] = 0;
    board[11][0] = 0;
    board[11][8] = 2;
    board[10][8] = 2;
    const before = JSON.stringify(board);
    const next = L.removeGroup(board, L.findGroup(board, 11, 0));
    assert.equal(JSON.stringify(board), before);
    assert.equal(next[11][0], 1, 'tile above falls to the bottom');
    assert.equal(next[10][0], null);
    assert.equal(next[11][1], 2, 'empty columns in between shift the pair left');
    assert.equal(next[10][1], 2);
    assert.equal(next[11][8], null);
    assert.equal(L.countFilled(next), 3);
});

test('removeGroup shifts columns left when a column becomes empty', () => {
    const board = emptyBoard();
    // Column 0 is one group; column 1 has a single tile at the bottom, column 2 a pair.
    for (let r = 0; r < L.ROWS; r++) board[r][0] = 0;
    board[11][1] = 1;
    board[10][2] = 2;
    board[11][2] = 2;
    const next = L.removeGroup(board, L.findGroup(board, 0, 0));
    assert.equal(next[11][0], 1, 'column 1 shifted into column 0');
    assert.equal(next[11][1], 2);
    assert.equal(next[10][1], 2);
    assert.equal(next[11][2], null);
    assert.equal(L.countFilled(next), 3);
});

test('findGroups returns removable groups largest first; findHint picks the largest', () => {
    const board = boardFrom([
        '00011',
        '00112',
        '333..'
    ]);
    const groups = L.findGroups(board);
    assert.deepEqual(groups.map(g => g.length), [5, 4, 3]);
    assert.equal(L.findHint(board).length, 5);
    assert.ok(L.hasAnyGroup(board));

    const checker = emptyBoard().map((line, r) => line.map((_, c) => (r + c) % 2));
    assert.equal(L.hasAnyGroup(checker), false);
    assert.equal(L.findHint(checker), null);
    assert.deepEqual(L.findGroups(checker), []);
});

test('getStatus reports cleared, playing and gameover', () => {
    assert.equal(L.getStatus(emptyBoard()), 'cleared');
    const board = emptyBoard();
    board[11][0] = 0;
    board[11][1] = 0;
    assert.equal(L.getStatus(board), 'playing');
    board[11][1] = 1;
    assert.equal(L.getStatus(board), 'gameover', 'two isolated tiles: no group remains');
});

test('isValidSavedGame checks mode, colors, score, moves and status', () => {
    const base = () => ({ mode: 'normal', board: L.createBoard('normal'), score: 10, moves: 1, gameStatus: 'playing' });
    assert.ok(L.isValidSavedGame(base()));
    assert.ok(!L.isValidSavedGame(null));
    assert.ok(!L.isValidSavedGame({ ...base(), mode: 'easy' }));
    assert.ok(!L.isValidSavedGame({ ...base(), score: -1 }));
    assert.ok(!L.isValidSavedGame({ ...base(), moves: 1.5 }));
    assert.ok(!L.isValidSavedGame({ ...base(), gameStatus: 'cleared' }));
    const bad = base();
    bad.board[0][0] = 4;
    assert.ok(!L.isValidSavedGame(bad), 'color 4 exists only in hard mode');
    assert.ok(L.isValidSavedGame({ ...base(), mode: 'hard', board: L.createBoard('hard') }));
    const short = base();
    short.board = short.board.slice(0, 11);
    assert.ok(!L.isValidSavedGame(short));
});

test('sanitizePlayerName strips controls, collapses spaces and caps the length', () => {
    assert.equal(L.sanitizePlayerName('  ab   c '), 'a b c');
    assert.equal(L.sanitizePlayerName('x'.repeat(40)).length, L.PLAYER_NAME_MAX);
    assert.equal(L.sanitizePlayerName(5), '');
});

const entry = (mode, score, timestamp, extra) => ({
    name: 'p', mode, score, remaining: 3, cleared: false,
    date: new Date(timestamp).toISOString(), timestamp, ...extra
});

test('normalizeEntries drops invalid items, defaults names and sorts by score then newest', () => {
    const list = [entry('normal', 100, 1), entry('normal', 300, 2), entry('normal', 300, 3, { name: '' }),
        entry('easy', 999, 4), entry('normal', -1, 5), entry('normal', 50, 6, { cleared: 'yes' }), { bad: true }];
    const result = L.normalizeEntries(list);
    assert.deepEqual(result.map(e => [e.score, e.timestamp]), [[300, 3], [300, 2], [100, 1]]);
    assert.equal(result[0].name, L.DEFAULT_PLAYER_NAME);
    assert.deepEqual(L.normalizeEntries('nope'), []);
});

test('addLeaderboardEntry keeps the best 20 per mode', () => {
    let entries = [];
    for (let i = 0; i < 25; i++) entries = L.addLeaderboardEntry(entries, entry('normal', i, i + 1));
    entries = L.addLeaderboardEntry(entries, entry('hard', 5, 99));
    assert.equal(L.entriesForMode(entries, 'normal').length, 20);
    assert.equal(L.entriesForMode(entries, 'normal')[0].score, 24);
    assert.equal(L.entriesForMode(entries, 'hard').length, 1);
});

test('normalizeAssistCount keeps valid remaining counts and refills invalid ones', () => {
    assert.equal(L.ASSIST_LIMIT, 3);
    assert.equal(L.normalizeAssistCount(0), 0);
    assert.equal(L.normalizeAssistCount(2), 2);
    for (const bad of [undefined, null, -1, 4, 1.5, '2']) {
        assert.equal(L.normalizeAssistCount(bad), 3);
    }
});
