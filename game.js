const {
    COLS, ROWS, MODES, DEFAULT_MODE, isMode,
    createBoard, findGroup, removeGroup, groupScore, findHint, countFilled, CLEAR_BONUS,
    ASSIST_LIMIT, normalizeAssistCount, getStatus, isValidSavedGame,
    DEFAULT_PLAYER_NAME, sanitizePlayerName, normalizeEntries, entriesForMode, addLeaderboardEntry
} = SameLogic;

// Keep in sync with the CSS animation durations in styles.css.
const REMOVE_DELAY_MS = 280;
const RESULT_DELAY_MS = 900;
const REMOTE_TIMEOUT_MS = 10000;

// One glyph per color so tiles differ by shape as well as color (colorblind friendly).
// The matching colors live in styles.css (.tile-0 ... .tile-4).
const TILE_GLYPHS = ['●', '▲', '■', '◆', '★'];

// UI strings. English is the default; the language is stored in localStorage ('language').
// Static markup uses data-i18n / data-i18n-placeholder / data-i18n-aria with these keys.
const I18N = {
    en: {
        score: 'Score',
        tiles: 'Tiles',
        best: 'Best',
        mode: 'Mode',
        modeNormal: 'Normal',
        modeHard: 'Hard',
        newGame: 'New Game',
        records: 'Records',
        undo: 'Undo',
        hint: 'Hint',
        hintStatus: (n, points) =>
            `Hint: the largest group has ${n} tiles, worth ${points} points.`,
        undoStatus: 'Last move undone.',
        leaderboard: 'Leaderboard',
        tilesLeft: 'Tiles Left',
        points: 'pts',
        clearedMark: 'Cleared ★',
        nameLabel: 'Enter your name to save your record',
        namePlaceholder: 'Name (max 12 characters)',
        saveRecord: 'Save Record',
        saveAnon: 'Save as Anonymous',
        topRecords: modeName => `Top Records — ${modeName}`,
        continue: 'Continue',
        close: 'Close',
        language: 'Language',
        howToPlay: 'How to Play',
        htpBoardTitle: 'Board —',
        htpBoard: 'The board is 9×12 and starts completely filled with colored tiles.',
        htpRemoveTitle: 'Remove —',
        htpRemove: 'Tap a group of two or more connected tiles of the same color (up/down/left/right) to remove it. A single isolated tile cannot be removed. On desktop, hovering highlights the group.',
        htpGravityTitle: 'Gravity —',
        htpGravity: 'After a removal, tiles above fall down and empty columns shift to the left.',
        htpScoreTitle: 'Score —',
        htpScore: 'Removing n tiles scores (n-2)² points, so big groups are worth much more. Clearing the whole board adds a 1000-point bonus. The game ends when no group of two or more remains.',
        htpModeTitle: 'Modes —',
        htpMode: 'Normal uses 4 colors, Hard uses 5. Records are kept separately for each mode.',
        cleared: 'Cleared!',
        gameOver: 'Game Over',
        inProgress: 'In Progress',
        noRecords: 'No records yet.',
        confirmNewGame: 'Discard the current game and start a new one?',
        confirmMode: 'Switching mode discards the current game. Continue?',
        status: (score, remaining) =>
            `Score ${score}, ${remaining} tiles left.`,
        removedStatus: (n, points, bonus) =>
            `Removed ${n} tiles for ${points} points${bonus ? `, plus the ${bonus}-point clear bonus` : ''}. `,
        colorNames: ['red', 'blue', 'green', 'orange', 'purple'],
        cellLabel: (row, col, value) =>
            `Row ${row + 1}, column ${col + 1}, ${value === null ? 'empty' : `${I18N.en.colorNames[value]} tile`}`,
        loading: 'Loading server records…',
        submitting: 'Saving your record…',
        offline: 'Cannot reach the server. Showing records from this device.',
        saveFailed: 'Could not save to the server. Saved on this device only.',
        saved: 'Record saved.'
    },
    ko: {
        score: '점수',
        tiles: '타일',
        best: '최고',
        mode: '모드',
        modeNormal: '보통',
        modeHard: '어려움',
        newGame: '새 게임',
        records: '기록 보기',
        undo: '되돌리기',
        hint: '힌트',
        hintStatus: (n, points) =>
            `힌트: 가장 큰 그룹은 ${n}개, ${points}점입니다.`,
        undoStatus: '마지막 수를 되돌렸습니다.',
        leaderboard: '리더보드',
        tilesLeft: '남은 타일',
        points: '점',
        clearedMark: '클리어 ★',
        nameLabel: '이름을 입력해 기록을 저장하세요',
        namePlaceholder: '이름 (최대 12자)',
        saveRecord: '기록 저장',
        saveAnon: '익명으로 저장',
        topRecords: modeName => `상위 기록 — ${modeName}`,
        continue: '계속하기',
        close: '닫기',
        language: '언어',
        howToPlay: '게임 방법',
        htpBoardTitle: '보드 —',
        htpBoard: '보드는 9×12이고, 시작할 때 색 타일로 가득 채워져 있습니다.',
        htpRemoveTitle: '제거 —',
        htpRemove: '상하좌우로 연결된 같은 색 타일 2개 이상의 그룹을 누르면 사라집니다. 혼자 떨어진 타일 1개는 지울 수 없습니다. 데스크톱에서는 마우스를 올리면 그룹이 강조됩니다.',
        htpGravityTitle: '중력 —',
        htpGravity: '타일이 사라지면 위의 타일이 아래로 떨어지고, 빈 열은 왼쪽으로 당겨집니다.',
        htpScoreTitle: '점수 —',
        htpScore: '타일 n개를 지우면 (n-2)²점을 얻습니다. 큰 그룹일수록 훨씬 유리합니다. 보드를 전부 비우면 1000점 보너스가 붙습니다. 2개 이상의 그룹이 남지 않으면 게임이 끝납니다.',
        htpModeTitle: '모드 —',
        htpMode: '보통은 4가지 색, 어려움은 5가지 색입니다. 기록은 모드별로 따로 저장됩니다.',
        cleared: '클리어!',
        gameOver: '게임 오버',
        inProgress: '진행 중',
        noRecords: '기록이 없습니다.',
        confirmNewGame: '진행 중인 게임을 버리고 새 게임을 시작할까요?',
        confirmMode: '모드를 바꾸면 진행 중인 게임이 사라집니다. 계속할까요?',
        status: (score, remaining) =>
            `${score}점, 남은 타일 ${remaining}개.`,
        removedStatus: (n, points, bonus) =>
            `타일 ${n}개를 지워 ${points}점${bonus ? `, 클리어 보너스 ${bonus}점 추가` : ''}. `,
        colorNames: ['빨강', '파랑', '초록', '주황', '보라'],
        cellLabel: (row, col, value) =>
            `${row + 1}행 ${col + 1}열, ${value === null ? '빈 칸' : `${I18N.ko.colorNames[value]} 타일`}`,
        loading: '서버 기록을 불러오는 중…',
        submitting: '기록을 저장하는 중…',
        offline: '서버에 연결할 수 없어 이 기기의 기록을 표시합니다.',
        saveFailed: '서버에 저장하지 못해 이 기기에만 기록했습니다.',
        saved: '기록을 저장했습니다.'
    }
};
const DEFAULT_LANGUAGE = 'en';
const MODE_KEYS = { normal: 'modeNormal', hard: 'modeHard' };

let language = DEFAULT_LANGUAGE;
const t = (key, ...args) => {
    const value = I18N[language][key];
    return typeof value === 'function' ? value(...args) : value;
};

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

// localStorage keys are prefixed: GitHub Pages serves every wall72 game from one origin,
// so unprefixed keys would collide across games.
const STORAGE_PREFIX = 'samegame.';

function isOwnLegacyValue(key, value) {
    // Pre-prefix saves shared keys across games; only adopt a legacy value that
    // actually belongs to this game, so migration never steals another game's data.
    if (key === 'currentGame') return isValidSavedGame(value);
    if (key === 'leaderboard') return Array.isArray(value) && normalizeEntries(value).length > 0;
    return true;
}

function readStorage(key) {
    try {
        let data = localStorage.getItem(STORAGE_PREFIX + key);
        if (data === null) {
            const legacy = localStorage.getItem(key);
            if (legacy !== null) {
                const value = JSON.parse(legacy);
                if (isOwnLegacyValue(key, value)) {
                    localStorage.setItem(STORAGE_PREFIX + key, legacy);
                    localStorage.removeItem(key);
                    data = legacy;
                }
            }
        }
        return data ? JSON.parse(data) : null;
    } catch (error) {
        console.warn(`Failed to read "${key}". Resetting saved data.`, error);
        try {
            localStorage.removeItem(STORAGE_PREFIX + key);
        } catch (removeError) {
            // storage unavailable
        }
        return null;
    }
}

function writeStorage(key, value) {
    try {
        localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
    } catch (error) {
        console.warn(`Failed to save "${key}".`, error);
    }
}

// Talks to the Google Apps Script web app (server/apps-script). Disabled when no URL is configured.
class RemoteLeaderboard {
    constructor(url) {
        this.url = typeof url === 'string' ? url.trim() : '';
    }

    get enabled() {
        return this.url !== '';
    }

    async request(url, options = {}) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), REMOTE_TIMEOUT_MS);
        try {
            const response = await fetch(url, { ...options, signal: controller.signal, redirect: 'follow' });
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }
            const data = await response.json();
            if (!data || data.ok !== true) {
                throw new Error('Unexpected leaderboard response');
            }
            return normalizeEntries(data.entries);
        } finally {
            clearTimeout(timer);
        }
    }

    list() {
        const url = new URL(this.url);
        url.searchParams.set('action', 'list');
        return this.request(url.toString());
    }

    // Sent as text/plain so the browser does not make a CORS preflight request (Apps Script cannot answer one).
    submit({ name, mode, score, remaining, cleared }) {
        return this.request(this.url, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: 'submit', name, mode, score, remaining, cleared })
        });
    }
}

// Local records are always kept (offline fallback); server records, when loaded, are shown instead.
class LeaderboardManager {
    constructor() {
        this.entries = this.load();
        this.remoteEntries = null;
    }

    load() {
        return normalizeEntries(readStorage('leaderboard'));
    }

    addEntry(name, mode, score, remaining, cleared) {
        const entry = {
            name: sanitizePlayerName(name) || DEFAULT_PLAYER_NAME,
            mode,
            score,
            remaining,
            cleared,
            date: new Date().toISOString(),
            timestamp: Date.now()
        };
        // Re-read first so records saved by another tab are not overwritten.
        this.entries = addLeaderboardEntry(this.load(), entry);
        writeStorage('leaderboard', this.entries);
    }

    getTopEntries(mode, count = 10) {
        return entriesForMode(this.remoteEntries || this.entries, mode).slice(0, count);
    }
}

class SameGame {
    constructor() {
        this.mode = DEFAULT_MODE;
        this.board = [];
        this.score = 0;
        this.moves = 0;
        this.gameStatus = 'playing';
        this.isResolvingMove = false;
        // Snapshots taken before each move (in memory only). Undo restores board, score and moves.
        this.history = [];
        // Remaining uses per game; saved so a reload cannot refill them.
        this.undoLeft = ASSIST_LIMIT;
        this.hintLeft = ASSIST_LIMIT;
        this.hintCells = [];
        this.highlightCells = [];
        this.generation = 0;
        this.statusPrefix = '';
        // A finished game waits for a player name (submitted === false); a running game counts as submitted.
        this.submitted = true;
        this.leaderboard = new LeaderboardManager();
        this.remote = new RemoteLeaderboard((window.SAMEGAME_CONFIG || {}).leaderboardApiUrl);
        // Lets a newer server request win over an older one that is still in flight.
        this.remoteToken = 0;

        this.leaderboardStatusKey = '';
        this.initElements();
        this.initLanguage();
        this.buildBoard();
        this.loadOrStartGame();
    }

    initElements() {
        this.gameScreen = document.getElementById('gameScreen');
        this.leaderboardScreen = document.getElementById('leaderboardScreen');

        this.boardElement = document.getElementById('board');
        this.scoreElement = document.getElementById('score');
        this.remainingElement = document.getElementById('remaining');
        this.bestElement = document.getElementById('best');
        this.statusElement = document.getElementById('status');
        this.modeButtons = [...document.querySelectorAll('.mode-btn')];

        this.resultTitle = document.getElementById('resultTitle');
        this.finalMode = document.getElementById('finalMode');
        this.finalScore = document.getElementById('finalScore');
        this.finalRemaining = document.getElementById('finalRemaining');
        this.topRecordsTitle = document.getElementById('topRecordsTitle');
        this.leaderboardEntries = document.getElementById('leaderboardEntries');
        this.leaderboardStatus = document.getElementById('leaderboardStatus');
        this.nameForm = document.getElementById('nameForm');
        this.playerNameInput = document.getElementById('playerName');
        this.skipScoreBtn = document.getElementById('skipScoreBtn');

        this.newGameBtn = document.getElementById('newGameBtn');
        this.continueBtn = document.getElementById('continueBtn');
        this.restartBtn = document.getElementById('restartBtn');
        this.recordsBtn = document.getElementById('recordsBtn');
        this.undoBtn = document.getElementById('undoBtn');
        this.hintBtn = document.getElementById('hintBtn');
        this.undoCount = document.getElementById('undoCount');
        this.hintCount = document.getElementById('hintCount');

        this.newGameBtn.addEventListener('click', () => this.startNewGame());
        this.continueBtn.addEventListener('click', () => this.showGameScreen());
        this.restartBtn.addEventListener('click', () => this.confirmNewGame());
        this.recordsBtn.addEventListener('click', () => this.showResult());
        this.undoBtn.addEventListener('click', () => this.undo());
        this.hintBtn.addEventListener('click', () => this.showHint());
        this.modeButtons.forEach(button => {
            button.addEventListener('click', () => this.changeMode(button.dataset.mode));
        });
        this.nameForm.addEventListener('submit', event => {
            event.preventDefault();
            this.submitScore(this.playerNameInput.value);
        });
        this.skipScoreBtn.addEventListener('click', () => this.submitScore(''));
    }

    initLanguage() {
        const saved = readStorage('language');
        language = I18N[saved] ? saved : DEFAULT_LANGUAGE;
        this.howToPlayDialog = document.getElementById('howToPlayDialog');

        document.addEventListener('click', event => {
            const langBtn = event.target.closest('.lang-btn');
            if (langBtn) {
                this.setLanguage(langBtn.dataset.lang);
            } else if (event.target.closest('[data-action="howToPlay"]')) {
                this.howToPlayDialog.showModal();
            }
        });
        document.getElementById('howToPlayClose').addEventListener('click', () => this.howToPlayDialog.close());
        // A click on the backdrop targets the dialog element itself.
        this.howToPlayDialog.addEventListener('click', event => {
            if (event.target === this.howToPlayDialog) {
                this.howToPlayDialog.close();
            }
        });
        this.applyLanguage();
    }

    setLanguage(lang) {
        if (!I18N[lang] || lang === language) {
            return;
        }
        language = lang;
        writeStorage('language', lang);
        this.applyLanguage();
    }

    // Translates the static markup, then everything the game renders itself.
    applyLanguage() {
        document.documentElement.lang = language;
        document.querySelectorAll('[data-i18n]').forEach(el => {
            el.textContent = t(el.dataset.i18n);
        });
        document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
            el.placeholder = t(el.dataset.i18nPlaceholder);
        });
        document.querySelectorAll('[data-i18n-aria]').forEach(el => {
            el.setAttribute('aria-label', t(el.dataset.i18nAria));
        });
        document.querySelectorAll('.lang-btn').forEach(btn => {
            btn.setAttribute('aria-pressed', String(btn.dataset.lang === language));
        });

        if (!this.cells) {
            return; // first call, before the board exists
        }
        this.cells.forEach((cell, index) => {
            const value = this.shown[index].value;
            if (value !== undefined) {
                cell.setAttribute('aria-label', t('cellLabel', Math.floor(index / COLS), index % COLS, value));
            }
        });
        this.renderResultTitle();
        this.renderLeaderboard();
        this.setLeaderboardStatus(this.leaderboardStatusKey);
    }

    // Build the cells once; render() only updates them. Delegated listeners handle input.
    buildBoard() {
        this.cells = [];
        // What each cell currently shows, so render() only touches cells that changed.
        this.shown = Array.from({ length: ROWS * COLS }, () => ({ value: undefined, locked: undefined }));
        this.animatedCells = [];
        for (let row = 0; row < ROWS; row++) {
            for (let col = 0; col < COLS; col++) {
                const cell = document.createElement('button');
                cell.type = 'button';
                cell.className = 'cell';
                cell.dataset.row = row;
                cell.dataset.col = col;
                this.boardElement.appendChild(cell);
                this.cells.push(cell);
            }
        }

        this.boardElement.addEventListener('click', event => {
            const cell = event.target.closest('.cell');
            if (cell) {
                this.removeAt(Number(cell.dataset.row), Number(cell.dataset.col));
            }
        });
        // Hover (mouse/pen) and keyboard focus preview the group that a click would remove.
        this.boardElement.addEventListener('pointerover', event => {
            if (event.pointerType === 'touch') {
                return;
            }
            const cell = event.target.closest('.cell');
            if (cell) {
                this.setHighlight(Number(cell.dataset.row), Number(cell.dataset.col));
            }
        });
        this.boardElement.addEventListener('pointerleave', () => this.clearHighlight());
        this.boardElement.addEventListener('focusin', event => {
            const cell = event.target.closest('.cell');
            if (cell) {
                this.setHighlight(Number(cell.dataset.row), Number(cell.dataset.col));
            }
        });
        this.boardElement.addEventListener('focusout', () => this.clearHighlight());
    }

    loadOrStartGame() {
        const saved = readStorage('currentGame');

        if (isValidSavedGame(saved)) {
            this.mode = saved.mode;
            this.board = saved.board;
            this.score = saved.score;
            this.moves = saved.moves;
            this.gameStatus = saved.gameStatus;
            // Only a finished game can be waiting for a name.
            this.submitted = saved.gameStatus === 'playing' || saved.submitted !== false;
            this.history = [];
            this.undoLeft = normalizeAssistCount(saved.undoLeft);
            this.hintLeft = normalizeAssistCount(saved.hintLeft);
            this.render();

            if (this.gameStatus === 'playing') {
                this.showGameScreen();
            } else {
                this.showResult();
            }
            return;
        }

        this.startNewGame();
    }

    startNewGame(mode = this.mode) {
        // A finished game whose name was never entered is still recorded, anonymously and only on this device.
        if (this.gameStatus !== 'playing' && !this.submitted) {
            this.leaderboard.addEntry('', this.mode, this.score, countFilled(this.board), this.gameStatus === 'cleared');
        }
        // Invalidates any move animation still running for the previous game.
        this.generation += 1;
        this.mode = mode;
        this.submitted = true;
        // A fresh board with no removable group would end the game before it starts; deal again.
        do {
            this.board = createBoard(mode);
        } while (getStatus(this.board) !== 'playing');
        this.score = 0;
        this.moves = 0;
        this.gameStatus = 'playing';
        this.isResolvingMove = false;
        this.history = [];
        this.undoLeft = ASSIST_LIMIT;
        this.hintLeft = ASSIST_LIMIT;
        this.clearHint();
        this.clearHighlight();
        this.showGameScreen();
        this.render();
        this.saveGameState();
    }

    isInProgress() {
        return this.gameStatus === 'playing' && this.moves > 0;
    }

    confirmNewGame() {
        // Allowed during the removal animation: startNewGame invalidates it via generation.
        if (this.isInProgress() && !window.confirm(t('confirmNewGame'))) {
            return;
        }
        this.startNewGame();
    }

    changeMode(mode) {
        if (!isMode(mode) || mode === this.mode) {
            return;
        }
        if (this.isInProgress() && !window.confirm(t('confirmMode'))) {
            return;
        }
        this.startNewGame(mode);
    }

    setHighlight(row, col) {
        this.clearHighlight();
        if (this.gameStatus !== 'playing' || this.isResolvingMove) {
            return;
        }
        const group = findGroup(this.board, row, col);
        if (group.length < 2) {
            return;
        }
        this.highlightCells = group.map(([r, c]) => this.getCellElement(r, c));
        this.highlightCells.forEach(cell => cell.classList.add('highlight'));
    }

    clearHighlight() {
        this.highlightCells.forEach(cell => cell.classList.remove('highlight'));
        this.highlightCells = [];
    }

    // Applies the whole move to the game state immediately (so it is saved right away),
    // then plays the removal animation from the board before the group disappeared.
    async removeAt(row, col) {
        if (this.gameStatus !== 'playing' || this.isResolvingMove) {
            return;
        }
        const group = findGroup(this.board, row, col);
        if (group.length < 2) {
            return;
        }

        this.isResolvingMove = true;
        const generation = this.generation;
        this.clearHint();
        this.clearHighlight();
        this.history.push({
            board: this.board.map(line => [...line]),
            score: this.score,
            moves: this.moves
        });

        const boardBefore = this.board;
        const points = groupScore(group.length);
        this.board = removeGroup(this.board, group);
        this.score += points;
        this.moves += 1;
        this.gameStatus = getStatus(this.board);
        const bonus = this.gameStatus === 'cleared' ? CLEAR_BONUS : 0;
        this.score += bonus;
        // A finished game's record is added once the player enters a name (submitScore).
        this.submitted = this.gameStatus === 'playing';
        this.statusPrefix = t('removedStatus', group.length, points, bonus);
        this.saveGameState();

        this.render(boardBefore);
        this.animate(group, 'removing');
        await delay(REMOVE_DELAY_MS);
        if (generation !== this.generation) {
            return;
        }

        this.isResolvingMove = false;
        this.render();
        // Tiles that fell or shifted get a short settle animation.
        const moved = [];
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (this.board[r][c] !== null && this.board[r][c] !== boardBefore[r][c]) {
                    moved.push([r, c]);
                }
            }
        }
        this.animate(moved, 'falling');

        if (this.gameStatus !== 'playing') {
            await delay(RESULT_DELAY_MS);
            if (generation === this.generation) {
                this.showResult();
            }
        }
    }

    // Takes back the last move (limited uses), restoring board, score and move count.
    undo() {
        if (this.gameStatus !== 'playing' || this.isResolvingMove || this.history.length === 0 || this.undoLeft === 0) {
            return;
        }
        this.undoLeft -= 1;
        const { board, score, moves } = this.history.pop();
        this.board = board;
        this.score = score;
        this.moves = moves;
        this.clearHint();
        this.clearHighlight();
        this.saveGameState();
        this.render();
        this.statusElement.textContent = t('undoStatus');
    }

    showHint() {
        // A hint that is already showing is not charged again.
        if (this.gameStatus !== 'playing' || this.isResolvingMove || this.hintCells.length > 0 || this.hintLeft === 0) {
            return;
        }
        const group = findHint(this.board);
        if (!group) {
            return;
        }
        this.hintLeft -= 1;
        this.saveGameState();
        this.updateAssistButtons();
        this.hintCells = group.map(([r, c]) => this.getCellElement(r, c));
        this.hintCells.forEach(cell => cell.classList.add('hint'));
        this.statusElement.textContent = t('hintStatus', group.length, groupScore(group.length));
    }

    updateAssistButtons() {
        const locked = this.isResolvingMove || this.gameStatus !== 'playing';
        this.undoBtn.disabled = locked || this.history.length === 0 || this.undoLeft === 0;
        this.hintBtn.disabled = locked || this.hintLeft === 0;
        this.undoCount.textContent = this.undoLeft;
        this.hintCount.textContent = this.hintLeft;
    }

    clearHint() {
        this.hintCells.forEach(cell => cell.classList.remove('hint'));
        this.hintCells = [];
    }

    animate(positions, className) {
        positions.forEach(([r, c]) => {
            const cell = this.getCellElement(r, c);
            cell.classList.add(className);
            this.animatedCells.push(cell);
        });
    }

    getCellElement(row, col) {
        return this.cells[row * COLS + col];
    }

    showResult() {
        this.renderResultTitle();
        this.finalMode.textContent = t(MODE_KEYS[this.mode]);
        this.finalScore.textContent = this.score;
        this.finalRemaining.textContent = countFilled(this.board);
        this.renderLeaderboard();

        const awaitingName = this.gameStatus !== 'playing' && !this.submitted;
        this.nameForm.classList.toggle('hidden', !awaitingName);
        if (awaitingName) {
            const remembered = readStorage('playerName');
            this.playerNameInput.value = typeof remembered === 'string' ? remembered : '';
        }

        this.gameScreen.classList.add('hidden');
        this.leaderboardScreen.classList.remove('hidden');
        // During a game the records screen can be closed; after the game ends only a new game is offered.
        this.continueBtn.classList.toggle('hidden', this.gameStatus !== 'playing');
        if (awaitingName) {
            this.playerNameInput.focus();
        } else {
            (this.gameStatus === 'playing' ? this.continueBtn : this.newGameBtn).focus();
        }
        this.refreshRemote();
    }

    renderResultTitle() {
        const keys = { cleared: 'cleared', gameover: 'gameOver', playing: 'inProgress' };
        this.resultTitle.textContent = t(keys[this.gameStatus]);
        this.finalMode.textContent = t(MODE_KEYS[this.mode]);
    }

    // Takes a translation key (or '' to clear) so the text can be re-translated when the language changes.
    setLeaderboardStatus(key) {
        this.leaderboardStatusKey = key;
        const text = key ? t(key) : '';
        if (this.leaderboardStatus.textContent !== text) {
            this.leaderboardStatus.textContent = text;
        }
    }

    // Loads the server leaderboard; on failure the local records stay on screen.
    async refreshRemote() {
        if (!this.remote.enabled) {
            return;
        }
        const token = ++this.remoteToken;
        this.setLeaderboardStatus('loading');
        try {
            const entries = await this.remote.list();
            if (token !== this.remoteToken) {
                return;
            }
            this.leaderboard.remoteEntries = entries;
            this.setLeaderboardStatus('');
        } catch (error) {
            if (token !== this.remoteToken) {
                return;
            }
            console.warn('Failed to load the server leaderboard.', error);
            this.leaderboard.remoteEntries = null;
            this.setLeaderboardStatus('offline');
        }
        this.renderLeaderboard();
        this.renderBest();
    }

    // Records the finished game under the entered name: always locally, and on the server when configured.
    async submitScore(rawName) {
        if (this.gameStatus === 'playing' || this.submitted) {
            return;
        }
        const name = sanitizePlayerName(rawName) || DEFAULT_PLAYER_NAME;
        const result = {
            name,
            mode: this.mode,
            score: this.score,
            remaining: countFilled(this.board),
            cleared: this.gameStatus === 'cleared'
        };
        if (name !== DEFAULT_PLAYER_NAME) {
            writeStorage('playerName', name);
        }

        this.submitted = true;
        this.leaderboard.addEntry(result.name, result.mode, result.score, result.remaining, result.cleared);
        this.saveGameState();
        this.nameForm.classList.add('hidden');
        this.newGameBtn.focus();
        this.renderLeaderboard();
        this.renderBest();

        if (!this.remote.enabled) {
            return;
        }
        const token = ++this.remoteToken;
        this.setLeaderboardStatus('submitting');
        try {
            const entries = await this.remote.submit(result);
            if (token === this.remoteToken) {
                this.leaderboard.remoteEntries = entries;
                this.setLeaderboardStatus('saved');
            }
        } catch (error) {
            if (token === this.remoteToken) {
                console.warn('Failed to submit to the server leaderboard.', error);
                this.leaderboard.remoteEntries = null;
                this.setLeaderboardStatus('saveFailed');
            }
        }
        if (token === this.remoteToken) {
            this.renderLeaderboard();
            this.renderBest();
        }
    }

    // Best (highest) score recorded for the current mode, or '-'.
    renderBest() {
        const [topEntry] = this.leaderboard.getTopEntries(this.mode, 1);
        this.bestElement.textContent = topEntry ? topEntry.score : '-';
    }

    renderLeaderboard() {
        const entries = this.leaderboard.getTopEntries(this.mode);
        this.topRecordsTitle.textContent = t('topRecords', t(MODE_KEYS[this.mode]));
        this.leaderboardEntries.replaceChildren();

        if (entries.length === 0) {
            const empty = document.createElement('p');
            empty.className = 'entries-empty';
            empty.textContent = t('noRecords');
            this.leaderboardEntries.appendChild(empty);
            return;
        }

        entries.forEach((entry, index) => {
            const date = new Date(entry.date);
            const dateStr = `${date.getMonth() + 1}/${date.getDate()}`;

            const item = document.createElement('div');
            item.className = `entry rank-${index + 1}`;

            const rank = document.createElement('div');
            rank.className = 'entry-rank';
            rank.textContent = index + 1;

            const details = document.createElement('div');
            details.className = 'entry-details';

            const name = document.createElement('div');
            name.className = 'entry-name';
            name.textContent = entry.name;

            const score = document.createElement('div');
            score.className = 'entry-score';
            score.textContent = `${entry.score} ${t('points')}`;

            const info = document.createElement('div');
            info.className = 'entry-info';
            info.textContent = entry.cleared
                ? `${dateStr} · ${t('clearedMark')}`
                : `${dateStr} · ${entry.remaining} ${t('tiles')}`;

            details.append(name, score, info);
            item.append(rank, details);
            this.leaderboardEntries.appendChild(item);
        });
    }

    showGameScreen() {
        this.gameScreen.classList.remove('hidden');
        this.leaderboardScreen.classList.add('hidden');
    }

    // `displayBoard` lets a move animation show the board before the group is removed.
    render(displayBoard = this.board) {
        const locked = this.isResolvingMove || this.gameStatus !== 'playing';

        this.animatedCells.forEach(cell => cell.classList.remove('removing', 'falling'));
        this.animatedCells.length = 0;

        this.cells.forEach((cell, index) => {
            const row = Math.floor(index / COLS);
            const col = index % COLS;
            const value = displayBoard[row][col];
            const shown = this.shown[index];
            if (shown.value === value && shown.locked === locked) {
                return;
            }

            const filled = value !== null;
            if (shown.value !== value) {
                cell.className = filled ? `cell tile-${value}` : 'cell empty';
                if (filled) {
                    const glyph = document.createElement('span');
                    glyph.className = 'tile-glyph';
                    glyph.textContent = TILE_GLYPHS[value];
                    glyph.setAttribute('aria-hidden', 'true');
                    cell.replaceChildren(glyph);
                } else {
                    cell.replaceChildren();
                }
                cell.tabIndex = filled ? 0 : -1;
                cell.setAttribute('aria-label', t('cellLabel', row, col, value));
            }
            cell.setAttribute('aria-disabled', String(!filled || locked));
            shown.value = value;
            shown.locked = locked;
        });

        this.updateAssistButtons();

        const remaining = countFilled(this.board);
        this.scoreElement.textContent = this.score;
        this.remainingElement.textContent = remaining;
        this.renderBest();
        this.modeButtons.forEach(button => {
            button.setAttribute('aria-pressed', String(button.dataset.mode === this.mode));
        });

        // Announce once per move: skip the intermediate render that shows the pre-removal board.
        if (displayBoard === this.board) {
            const status = this.statusPrefix + t('status', this.score, remaining);
            this.statusPrefix = '';
            if (this.statusElement.textContent !== status) {
                this.statusElement.textContent = status;
            }
        }
    }

    saveGameState() {
        writeStorage('currentGame', {
            mode: this.mode,
            board: this.board,
            score: this.score,
            moves: this.moves,
            gameStatus: this.gameStatus,
            submitted: this.submitted,
            undoLeft: this.undoLeft,
            hintLeft: this.hintLeft,
            savedAt: new Date().toISOString()
        });
    }
}

let game;
if (document.getElementById('board')) {
    document.addEventListener('DOMContentLoaded', () => {
        game = new SameGame();
    });
}

if ('serviceWorker' in navigator && /^https:|^http:\/\/localhost/.test(location.href)) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(error => console.warn('Service worker failed.', error));
    });
}
