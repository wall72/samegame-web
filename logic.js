(function (root) {
    const COLS = 9;
    const ROWS = 12;
    // Number of tile colors per mode. Normal = 4, Hard = 5 (more colors, smaller groups).
    const MODES = { normal: 4, hard: 5 };
    const DEFAULT_MODE = 'normal';
    const LEADERBOARD_LIMIT = 20;
    // Undo and hint can each be used this many times per game.
    const ASSIST_LIMIT = 3;
    const PLAYER_NAME_MAX = 12;
    const DEFAULT_PLAYER_NAME = '익명';
    // Bonus for removing every tile from the board.
    const CLEAR_BONUS = 1000;

    const DIRECTIONS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

    function isMode(mode) {
        return Object.prototype.hasOwnProperty.call(MODES, mode);
    }

    function randomTile(mode, rng = Math.random) {
        return Math.floor(rng() * MODES[mode]);
    }

    function createEmptyBoard() {
        return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    }

    // The board starts completely filled with random tiles.
    function createBoard(mode, rng = Math.random) {
        return Array.from({ length: ROWS }, () =>
            Array.from({ length: COLS }, () => randomTile(mode, rng)));
    }

    function isInside(row, col) {
        return row >= 0 && row < ROWS && col >= 0 && col < COLS;
    }

    // The 4-connected group of same-color tiles containing (row, col), as [row, col] pairs
    // (the clicked cell first). Returns [] for an empty or out-of-board cell.
    // A group of 1 is an isolated tile and cannot be removed.
    function findGroup(board, row, col) {
        if (!isInside(row, col) || board[row][col] === null) {
            return [];
        }
        const color = board[row][col];
        const group = [];
        const seen = new Set([row * COLS + col]);
        const stack = [[row, col]];
        while (stack.length > 0) {
            const [r, c] = stack.pop();
            group.push([r, c]);
            for (const [dRow, dCol] of DIRECTIONS) {
                const nr = r + dRow;
                const nc = c + dCol;
                const key = nr * COLS + nc;
                if (isInside(nr, nc) && !seen.has(key) && board[nr][nc] === color) {
                    seen.add(key);
                    stack.push([nr, nc]);
                }
            }
        }
        return group;
    }

    // Points for removing a group of n tiles. Bigger groups are worth much more.
    function groupScore(n) {
        return n >= 2 ? (n - 2) * (n - 2) : 0;
    }

    // Returns a new board with the group removed: tiles above fall down, then columns
    // that became empty are removed and the columns to their right shift left.
    // The input board is not modified.
    function removeGroup(board, group) {
        const next = board.map(line => [...line]);
        group.forEach(([r, c]) => {
            next[r][c] = null;
        });

        // Gravity: compact each column towards the bottom, keeping the tile order.
        for (let c = 0; c < COLS; c++) {
            let write = ROWS - 1;
            for (let r = ROWS - 1; r >= 0; r--) {
                if (next[r][c] !== null) {
                    const value = next[r][c];
                    next[r][c] = null;
                    next[write][c] = value;
                    write -= 1;
                }
            }
        }

        // Column shift: compact the non-empty columns towards the left.
        const columns = [];
        for (let c = 0; c < COLS; c++) {
            if (next[ROWS - 1][c] !== null) {
                columns.push(next.map(line => line[c]));
            }
        }
        while (columns.length < COLS) {
            columns.push(Array(ROWS).fill(null));
        }
        return next.map((line, r) => columns.map(column => column[r]));
    }

    function countFilled(board) {
        return board.reduce((total, line) => total + line.filter(v => v !== null).length, 0);
    }

    // Every removable group on the board (size >= 2), largest first.
    function findGroups(board) {
        const seen = new Set();
        const groups = [];
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (board[r][c] === null || seen.has(r * COLS + c)) {
                    continue;
                }
                const group = findGroup(board, r, c);
                group.forEach(([gr, gc]) => seen.add(gr * COLS + gc));
                if (group.length >= 2) {
                    groups.push(group);
                }
            }
        }
        return groups.sort((a, b) => b.length - a.length);
    }

    function hasAnyGroup(board) {
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (board[r][c] === null) {
                    continue;
                }
                // A tile with a same-color neighbour below or to the right starts a group.
                if ((r + 1 < ROWS && board[r + 1][c] === board[r][c])
                    || (c + 1 < COLS && board[r][c + 1] === board[r][c])) {
                    return true;
                }
            }
        }
        return false;
    }

    // Suggests the largest removable group, as [row, col] pairs, or null when no move remains.
    function findHint(board) {
        const groups = findGroups(board);
        return groups.length > 0 ? groups[0] : null;
    }

    function getStatus(board) {
        if (countFilled(board) === 0) {
            return 'cleared';
        }
        return hasAnyGroup(board) ? 'playing' : 'gameover';
    }

    // Remaining undo/hint count from saved data; anything invalid (e.g. an older save) gets the full limit.
    function normalizeAssistCount(value) {
        return Number.isInteger(value) && value >= 0 && value <= ASSIST_LIMIT ? value : ASSIST_LIMIT;
    }

    function isTile(value, mode) {
        return Number.isInteger(value) && value >= 0 && value < MODES[mode];
    }

    function isValidSavedGame(game) {
        if (!game || typeof game !== 'object' || !isMode(game.mode)) {
            return false;
        }
        const { board, score, moves, mode } = game;
        return Array.isArray(board)
            && board.length === ROWS
            && board.every(line => Array.isArray(line) && line.length === COLS
                && line.every(v => v === null || isTile(v, mode)))
            && Number.isInteger(score) && score >= 0
            && Number.isInteger(moves) && moves >= 0
            && ['playing', 'cleared', 'gameover'].includes(game.gameStatus)
            && getStatus(board) === game.gameStatus;
    }

    // Strips control characters, collapses whitespace and caps the length. May return ''.
    function sanitizePlayerName(raw) {
        if (typeof raw !== 'string') {
            return '';
        }
        return raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()
            .slice(0, PLAYER_NAME_MAX).trim();
    }

    // Every finished game is recorded (the score is what counts, higher is better).
    // `name` is optional so records without a name stay valid.
    function isValidLeaderboardEntry(entry) {
        return Boolean(entry) && typeof entry === 'object'
            && isMode(entry.mode)
            && Number.isInteger(entry.score) && entry.score >= 0
            && Number.isInteger(entry.remaining) && entry.remaining >= 0 && entry.remaining <= ROWS * COLS
            && typeof entry.cleared === 'boolean'
            && Number.isFinite(entry.timestamp)
            && (entry.name === undefined || typeof entry.name === 'string')
            && typeof entry.date === 'string'
            && Number.isFinite(Date.parse(entry.date));
    }

    function withPlayerName(entry) {
        return { ...entry, name: sanitizePlayerName(entry.name) || DEFAULT_PLAYER_NAME };
    }

    // Highest score first, then newest.
    function compareEntries(a, b) {
        return (b.score - a.score) || (b.timestamp - a.timestamp);
    }

    // Validates and orders a list received from the server (or storage): invalid items are dropped.
    // The list holds every mode; callers pick one with `entriesForMode`.
    function normalizeEntries(list) {
        if (!Array.isArray(list)) {
            return [];
        }
        return list.filter(isValidLeaderboardEntry).map(withPlayerName).sort(compareEntries);
    }

    function entriesForMode(entries, mode) {
        return entries.filter(entry => entry.mode === mode).slice(0, LEADERBOARD_LIMIT);
    }

    // Keeps the best LEADERBOARD_LIMIT entries of each mode.
    function addLeaderboardEntry(entries, entry) {
        const all = [...entries, entry];
        return Object.keys(MODES).flatMap(mode => entriesForMode(all.sort(compareEntries), mode));
    }

    const api = {
        COLS, ROWS, MODES, DEFAULT_MODE, LEADERBOARD_LIMIT, CLEAR_BONUS,
        isMode, createEmptyBoard, createBoard, randomTile, findGroup, findGroups, hasAnyGroup,
        removeGroup, groupScore, findHint, countFilled, ASSIST_LIMIT, normalizeAssistCount,
        getStatus, isValidSavedGame, PLAYER_NAME_MAX, DEFAULT_PLAYER_NAME, sanitizePlayerName,
        normalizeEntries, entriesForMode, isValidLeaderboardEntry, compareEntries, addLeaderboardEntry
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    } else {
        root.SameLogic = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this);
