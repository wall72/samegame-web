const { test, expect } = require('@playwright/test');

const emptyBoard = () => Array.from({ length: 12 }, () => Array(9).fill(null));

const savedGame = overrides => JSON.stringify({
    mode: 'normal', board: emptyBoard(), score: 0, moves: 0, gameStatus: 'playing',
    savedAt: new Date().toISOString(), ...overrides
});

// Bottom row: a pair of 0s, a pair of 1s, and a lone 2 above the first pair (it falls when they go).
const pairBoard = () => {
    const board = emptyBoard();
    board[10][0] = 2;
    board[11][0] = 0;
    board[11][1] = 0;
    board[11][7] = 1;
    board[11][8] = 1;
    return board;
};

const seed = (page, key, value) =>
    page.addInitScript(([k, v]) => {
        if (!sessionStorage.getItem('seeded')) {
            localStorage.setItem(k, v);
            sessionStorage.setItem('seeded', '1');
        }
    }, [key, value]);

test.beforeEach(async ({ page }) => {
    // The shipped config.js may point at the real leaderboard; tests must never read or write it.
    await page.route('**/config.js', route => route.fulfill({
        contentType: 'text/javascript',
        body: "window.SAMEGAME_CONFIG = { leaderboardApiUrl: '' };"
    }));
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', msg => msg.type() === 'error' && errors.push(msg.text()));
    test.info().errors = errors;
});

test.afterEach(() => {
    expect(test.info().errors).toEqual([]);
});

test('starts a new game with a full 9x12 board', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.cell')).toHaveCount(108);
    await expect(page.locator('.cell:not(.empty)')).toHaveCount(108);
    await expect(page.locator('#remaining')).toHaveText('108');
    await expect(page.locator('#score')).toHaveText('0');
    await expect(page.locator('#best')).toHaveText('-');
});

test('clicking a group removes it, tiles fall, and the move survives a reload', async ({ page }) => {
    await seed(page, 'currentGame', savedGame({ board: pairBoard() }));
    await page.goto('/');
    await expect(page.locator('#remaining')).toHaveText('5');

    await page.locator('.cell[data-row="11"][data-col="0"]').click();
    await expect(page.locator('#remaining')).toHaveText('3');
    await expect(page.locator('#score')).toHaveText('0'); // a pair scores (2-2)^2 = 0
    // The lone 2 fell to the bottom of column 0.
    await expect(page.locator('.cell[data-row="11"][data-col="0"]')).toHaveClass(/tile-2/);

    await page.reload();
    await expect(page.locator('#remaining')).toHaveText('3');
    await expect(page.locator('.cell[data-row="11"][data-col="0"]')).toHaveClass(/tile-2/);
});

test('a bigger group scores (n-2)^2 and empty columns shift left', async ({ page }) => {
    const board = emptyBoard();
    for (let c = 0; c < 5; c++) board[11][c] = 0;
    board[11][8] = 1;
    board[10][8] = 1;
    await seed(page, 'currentGame', savedGame({ board }));
    await page.goto('/');

    await page.locator('.cell[data-row="11"][data-col="2"]').click();
    await expect(page.locator('#score')).toHaveText('9'); // (5-2)^2
    await expect(page.locator('#remaining')).toHaveText('2');
    // The pair in the last column shifted all the way to column 0.
    await expect(page.locator('.cell[data-row="11"][data-col="0"]')).toHaveClass(/tile-1/);
    await expect(page.locator('.cell[data-row="11"][data-col="8"]')).toHaveClass(/empty/);
});

test('clicking a single isolated tile does nothing', async ({ page }) => {
    await seed(page, 'currentGame', savedGame({ board: pairBoard() }));
    await page.goto('/');
    await page.locator('.cell[data-row="10"][data-col="0"]').click();
    await expect(page.locator('#remaining')).toHaveText('5');
    await expect(page.locator('#score')).toHaveText('0');
});

test('clearing the board adds the bonus, asks for a name and records per mode', async ({ page }) => {
    const board = emptyBoard();
    board[11][0] = 0;
    board[11][1] = 0;
    board[11][2] = 0;
    await seed(page, 'currentGame', savedGame({ board, score: 50, moves: 7 }));
    await page.goto('/');
    await page.locator('.cell[data-row="11"][data-col="0"]').click();

    await expect(page.locator('#leaderboardScreen')).toBeVisible();
    await expect(page.locator('#resultTitle')).toHaveText('Cleared!');
    await expect(page.locator('#finalScore')).toHaveText('1051'); // 50 + (3-2)^2 + 1000 bonus
    await expect(page.locator('#nameForm')).toBeVisible();

    await page.locator('#playerName').fill('Tester');
    await page.getByRole('button', { name: 'Save Record' }).click();
    await expect(page.locator('#nameForm')).toBeHidden();
    await expect(page.locator('.entry')).toHaveCount(1);
    await expect(page.locator('.entry-name')).toHaveText('Tester');
    await expect(page.locator('.entry-score')).toHaveText('1051 pts');

    // Records are per mode: the hard board has none.
    await page.getByRole('button', { name: 'New Game' }).click();
    await expect(page.locator('#best')).toHaveText('1051');
    await page.locator('.mode-btn[data-mode="hard"]').click();
    await expect(page.locator('#best')).toHaveText('-');
});

test('a game over is recorded too', async ({ page }) => {
    const board = emptyBoard().map((line, r) => line.map((_, c) => (r + c) % 2));
    await seed(page, 'currentGame', savedGame({
        board, score: 123, moves: 20, gameStatus: 'gameover', submitted: false
    }));
    await page.goto('/');

    await expect(page.locator('#resultTitle')).toHaveText('Game Over');
    await expect(page.locator('#finalScore')).toHaveText('123');
    await expect(page.locator('#nameForm')).toBeVisible();
    await page.getByRole('button', { name: 'Save as Anonymous' }).click();
    await expect(page.locator('.entry')).toHaveCount(1);
    await expect(page.locator('.entry-score')).toHaveText('123 pts');
});

test('switching mode starts a new game and the mode survives a reload', async ({ page }) => {
    await seed(page, 'currentGame', savedGame({ board: pairBoard() }));
    await page.goto('/');
    page.on('dialog', dialog => dialog.accept());
    await page.locator('.cell[data-row="11"][data-col="0"]').click();
    await expect(page.locator('#remaining')).toHaveText('3');

    await page.locator('.mode-btn[data-mode="hard"]').click();
    await expect(page.locator('#remaining')).toHaveText('108');
    await expect(page.locator('.mode-btn[data-mode="hard"]')).toHaveAttribute('aria-pressed', 'true');
    await page.reload();
    await expect(page.locator('.mode-btn[data-mode="hard"]')).toHaveAttribute('aria-pressed', 'true');
});

test('a corrupt saved game is discarded and a new one starts', async ({ page }) => {
    await seed(page, 'currentGame', '{"mode":"normal","board":1}');
    await page.goto('/');
    await expect(page.locator('.cell:not(.empty)')).toHaveCount(108);
});

test('i18n: the language toggle switches the UI and is remembered', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#restartBtn')).toHaveText('New Game');
    await page.locator('.lang-btn[data-lang="ko"]').first().click();
    await expect(page.locator('#restartBtn')).toHaveText('새 게임');
    await page.reload();
    await expect(page.locator('#restartBtn')).toHaveText('새 게임');
});

test('how to play opens as a dialog and closes', async ({ page }) => {
    await page.goto('/');
    await page.locator('[data-action="howToPlay"]').first().click();
    await expect(page.locator('#howToPlayDialog')).toBeVisible();
    await page.locator('#howToPlayClose').click();
    await expect(page.locator('#howToPlayDialog')).toBeHidden();
});

test('hint highlights the largest group and clears when a move is made', async ({ page }) => {
    const board = emptyBoard();
    for (let c = 0; c < 5; c++) board[11][c] = 0;
    board[11][7] = 1;
    board[11][8] = 1;
    await seed(page, 'currentGame', savedGame({ board }));
    await page.goto('/');
    await page.locator('#hintBtn').click();
    await expect(page.locator('.cell.hint')).toHaveCount(5);
    await page.locator('.cell.hint').first().click();
    await expect(page.locator('.cell.hint')).toHaveCount(0);
    await expect(page.locator('#remaining')).toHaveText('2');
});

test('undo restores the board and score', async ({ page }) => {
    const board = emptyBoard();
    for (let c = 0; c < 5; c++) board[11][c] = 0;
    board[11][7] = 1;
    board[11][8] = 1;
    await seed(page, 'currentGame', savedGame({ board }));
    await page.goto('/');
    await expect(page.locator('#undoBtn')).toBeDisabled();
    await page.locator('.cell[data-row="11"][data-col="0"]').click();
    await expect(page.locator('#score')).toHaveText('9');
    await expect(page.locator('#undoBtn')).toBeEnabled();
    await page.locator('#undoBtn').click();
    await expect(page.locator('.cell:not(.empty)')).toHaveCount(7);
    await expect(page.locator('#score')).toHaveText('0');
    await expect(page.locator('#undoBtn')).toBeDisabled();
});

test('hint and undo are limited to 3 uses each and the counts survive a reload', async ({ page }) => {
    const board = emptyBoard();
    for (const r of [10, 11]) {
        for (let c = 0; c < 9; c++) board[r][c] = Math.floor(c / 3);
    }
    await seed(page, 'currentGame', savedGame({ board }));
    await page.goto('/');
    await expect(page.locator('#hintCount')).toHaveText('3');
    await page.locator('#hintBtn').click();
    await page.locator('#hintBtn').click(); // already showing: not charged again
    await expect(page.locator('#hintCount')).toHaveText('2');
    await page.reload();
    await expect(page.locator('#hintCount')).toHaveText('2');
    for (let i = 0; i < 2; i++) {
        await page.locator('#hintBtn').click();
        await page.locator('.cell.hint').first().click();
        await page.locator('#undoBtn').click();
    }
    await expect(page.locator('#hintCount')).toHaveText('0');
    await expect(page.locator('#hintBtn')).toBeDisabled();
    await expect(page.locator('#undoCount')).toHaveText('1');
    await page.locator('.cell[data-row="11"][data-col="0"]').click();
    await page.locator('#undoBtn').click();
    await expect(page.locator('#undoCount')).toHaveText('0');
    await expect(page.locator('#undoBtn')).toBeDisabled();
});
