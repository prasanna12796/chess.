$(document).ready(function () {
    let board = null;
    let game = new Chess();
    let gameMode = 'ai-medium'; // 'pvp', 'ai-easy', 'ai-medium', 'ai-hard'
    let matchTime = 10; // minutes
    let isCalculating = false;
    let lastMoveOptions = null;
    let timerInterval = null;
    let timeWhite = 0;
    let timeBlack = 0;
    let isMuted = false;

    // --- Audio ---
    const moveSound = new Audio('https://images.chesscomfiles.com/chess-themes/sounds/_MP3_/default/move-self.mp3');
    const captureSound = new Audio('https://images.chesscomfiles.com/chess-themes/sounds/_MP3_/default/capture.mp3');
    const checkSound = new Audio('https://images.chesscomfiles.com/chess-themes/sounds/_MP3_/default/move-check.mp3');
    const gameEndSound = new Audio('https://images.chesscomfiles.com/chess-themes/sounds/_MP3_/default/game-end.mp3');

    function playSound(sound) {
        if (!isMuted) {
            // Clone audio to allow rapid overlapping playback
            sound.cloneNode().play().catch(e => console.log('Audio overlap play failed', e));
        }
    }

    // --- DOM Elements ---
    const $status = $('#status');
    const $menuScreen = $('#menu-screen');
    const $gameScreen = $('#game-screen');
    const $timerWhite = $('#timer-white');
    const $timerBlack = $('#timer-black');
    const $timeWhiteText = $('#time-white');
    const $timeBlackText = $('#time-black');
    const $moveHistory = $('#move-history');
    const $capturedWhite = $('#captured-white');
    const $capturedBlack = $('#captured-black');

    // Settings Modal Elements
    const $btnSettings = $('#btn-settings');
    const $settingsModal = $('#settings-modal');
    const $btnCloseSettings = $('#btn-close-settings');
    const $toggleSoundModal = $('#toggle-sound-modal');
    const $modalModeSelect = $('#modal-mode-select');
    const $modalTimeSelect = $('#modal-time-select');
    const $btnApplySettings = $('#btn-apply-settings');
    const $currentElo = $('#current-elo');
    const $btnSave = $('#btn-save');
    const $btnResumeGame = $('#btn-resume-game');



    $toggleSoundModal.on('change', function () {
        isMuted = !$(this).is(':checked');
    });

    // --- Modal & Bottom Nav Handling ---
    $btnSettings.on('click', function () {
        // Sync selects before opening
        $modalModeSelect.val(gameMode);
        $modalTimeSelect.val(matchTime);
        $settingsModal.addClass('active');
        $('.nav-item').removeClass('active');
        $('#nav-settings').addClass('active');
    });

    $btnCloseSettings.on('click', function () {
        $settingsModal.removeClass('active');
        $('.nav-item').removeClass('active');
        $('#nav-match').addClass('active');
    });

    $btnApplySettings.on('click', function () {
        gameMode = $modalModeSelect.val();
        matchTime = parseInt($modalTimeSelect.val(), 10);
        $settingsModal.removeClass('active');
        $('.nav-item').removeClass('active');
        $('#nav-match').addClass('active');
        startGame(); // applying re-starts the game logically.
    });

    // Mobile Bottom Nav Hooks
    $('#nav-match').on('click', function () {
        $('.nav-item').removeClass('active');
        $(this).addClass('active');
        $settingsModal.removeClass('active');
    });

    $('#nav-settings').on('click', function () {
        // Just trigger the existing settings button logic
        $btnSettings.click();
    });

    // --- UI Navigation ---
    function updateEloDisplay() {
        let elo = localStorage.getItem('smartChessElo');
        if (!elo) {
            elo = 800;
            localStorage.setItem('smartChessElo', elo);
        }
        $currentElo.text(elo);
    }

    // --- Saved Game Handling ---
    function checkSavedGame() {
        if (localStorage.getItem('smartChessSave')) {
            $btnResumeGame.show();
        } else {
            $btnResumeGame.hide();
        }
    }

    // Call on load
    updateEloDisplay();
    checkSavedGame();

    // --- Dashboard UI Logic ---
    const $tabs = $('.tab');
    const $diffWrapper = $('#difficulty-wrapper');
    const $diffPills = $('.diff-pill');
    const $gameCards = $('.game-card');

    $tabs.on('click', function () {
        $tabs.removeClass('active');
        $(this).addClass('active');
        const target = $(this).data('target');

        if (target === 'computer') {
            $diffWrapper.show();
            gameMode = $('.diff-pill.active').data('level');
        } else if (target === 'pvp') {
            $diffWrapper.hide();
            gameMode = 'pvp';
        } else if (target === 'online') {
            $diffWrapper.hide();
            alert("Online mode coming soon! Please check out Computer or Two Player for now.");
        }
    });

    $diffPills.on('click', function () {
        $diffPills.removeClass('active');
        $(this).addClass('active');
        gameMode = $(this).data('level');
    });

    $gameCards.on('click', function () {
        $gameCards.removeClass('active');
        $(this).addClass('active');
        matchTime = parseInt($(this).data('time'));
    });

    $('#btn-start-game').on('click', function () {
        if (localStorage.getItem('smartChessSave')) {
            if (confirm("You have a saved game. Starting a new game will overwrite it. Continue?")) {
                localStorage.removeItem('smartChessSave');
                $btnResumeGame.hide();
                startGame();
            }
            // else user cancelled, do nothing
        } else {
            startGame();
        }
    });

    $('#btn-menu').on('click', function () {
        stopTimers();
        $gameScreen.removeClass('active');
        $menuScreen.addClass('active');
    });

    $('#btn-restart').on('click', function () {
        startGame();
    });

    $btnSave.on('click', function () {
        if (game.game_over_processed || game.in_checkmate() || game.in_draw() || game.in_stalemate() || timeWhite <= 0 || timeBlack <= 0) {
            alert("Cannot save a finished game.");
            return;
        }

        const saveData = {
            pgn: game.pgn(),
            gameMode: gameMode,
            matchTime: matchTime,
            timeWhite: timeWhite,
            timeBlack: timeBlack
        };
        localStorage.setItem('smartChessSave', JSON.stringify(saveData));

        $status.text("Game Saved Successfully!");
        $status.css('color', 'var(--accent-color)');
        setTimeout(() => updateStatus(), 2000);
        checkSavedGame();
    });

    $btnResumeGame.on('click', function () {
        const savedJSON = localStorage.getItem('smartChessSave');
        if (!savedJSON) {
            alert('No saved game found');
            return;
        }

        const data = JSON.parse(savedJSON);
        game.load_pgn(data.pgn);
        gameMode = data.gameMode;
        matchTime = data.matchTime;
        timeWhite = data.timeWhite;
        timeBlack = data.timeBlack;

        $menuScreen.removeClass('active');
        $gameScreen.addClass('active');

        let config = {
            draggable: true,
            position: game.fen(),
            onDragStart: onDragStart,
            onDrop: onDrop,
            onSnapEnd: onSnapEnd,
            pieceTheme: 'https://chessboardjs.com/img/chesspieces/wikipedia/{piece}.png'
        };

        if (board) board.destroy();
        board = Chessboard('myBoard', config);

        // Sync UI
        $('.tab').removeClass('active');
        $('#difficulty-wrapper').hide();
        if (gameMode === 'pvp') {
            $('.tab[data-target="pvp"]').addClass('active');
        } else if (gameMode.startsWith('ai')) {
            $('.tab[data-target="computer"]').addClass('active');
            $('#difficulty-wrapper').show();
            $('.diff-pill').removeClass('active');
            $(`.diff-pill[data-level="${gameMode}"]`).addClass('active');
        }

        $('.game-card').removeClass('active');
        $(`.game-card[data-time="${matchTime}"]`).addClass('active');

        // Restore game components
        lastMoveOptions = null;
        game.game_over_processed = false;

        updateMoveHistory();
        updateCapturedPieces();
        updateTimersUI();
        updatePlayerNames();
        startTimer(); // Resumes counting
        updateStatus();

        // If resuming on AI's turn, trigger it
        if (gameMode.startsWith('ai') && game.turn() === 'b' && !game.game_over_processed) {
            isCalculating = true;
            $status.html('AI is thinking...');
            setTimeout(makeAIMove, 250);
        }
    });

    $('#btn-undo').on('click', function () {
        if (gameMode === 'pvp') {
            game.undo();
        } else {
            // Undo twice for AI modes so player gets their turn back
            game.undo();
            game.undo();
        }
        board.position(game.fen());
        updateStatus();
    });

    $('#btn-flip').on('click', function () {
        board.flip();
    });

    // --- Resize handling ---
    $(window).resize(function () {
        if (board) board.resize();
    });

    // --- Game Logic functions ---
    function startGame() {
        game.reset();
        game.game_over_processed = false; // Reset ELO tracker lock
        lastMoveOptions = null;
        removeHighlights();
        removeLastMoveHighlight();
        updateMoveHistory();
        updateCapturedPieces();
        updatePlayerNames();

        // Initialize Timers
        timeWhite = matchTime * 60;
        timeBlack = matchTime * 60;
        updateTimersUI();
        startTimer();

        $menuScreen.removeClass('active');
        $gameScreen.addClass('active');

        let config = {
            draggable: true,
            position: 'start',
            onDragStart: onDragStart,
            onDrop: onDrop,
            onSnapEnd: onSnapEnd,
            pieceTheme: 'https://chessboardjs.com/img/chesspieces/wikipedia/{piece}.png'
        };

        if (board) board.destroy();
        board = Chessboard('myBoard', config);

        // Resize for smaller screens
        board.resize();
        updateStatus();
    }

    // --- Highlighting valid moves ---
    function removeHighlights() {
        $('#myBoard .square-55d63').removeClass('highlight-white highlight-black');
    }

    function addHighlight(square) {
        const $square = $('#myBoard .square-' + square);
        if ($square.hasClass('white-1e1d7')) {
            $square.addClass('highlight-white');
        } else {
            $square.addClass('highlight-black');
        }
    }

    function removeLastMoveHighlight() {
        $('#myBoard .square-55d63').removeClass('highlight-last-white highlight-last-black');
    }

    function addLastMoveHighlight(square1, square2) {
        removeLastMoveHighlight();
        const sq1 = $('#myBoard .square-' + square1);
        const sq2 = $('#myBoard .square-' + square2);

        if (sq1.hasClass('white-1e1d7')) sq1.addClass('highlight-last-white');
        else sq1.addClass('highlight-last-black');

        if (sq2.hasClass('white-1e1d7')) sq2.addClass('highlight-last-white');
        else sq2.addClass('highlight-last-black');
    }

    function onDragStart(source, piece, position, orientation) {
        // Do not pick up pieces if the game is over or AI is thinking
        if (game.game_over() || isCalculating) return false;

        // Prevent picking up pieces for the wrong turn
        if ((game.turn() === 'w' && piece.search(/^b/) !== -1) ||
            (game.turn() === 'b' && piece.search(/^w/) !== -1)) {
            return false;
        }

        // If playing against AI and it's AI turn (black), prevent player drag
        if (gameMode.startsWith('ai') && game.turn() === 'b') {
            return false;
        }

        const moves = game.moves({ square: source, verbose: true });
        if (moves.length === 0) return false;

        // Highlight valid squares
        for (let i = 0; i < moves.length; i++) {
            addHighlight(moves[i].to);
        }
    }

    function onDrop(source, target) {
        removeHighlights();

        const move = game.move({
            from: source,
            to: target,
            promotion: 'q' // Always promote to queen for simplicity
        });

        // Illegal move
        if (move === null) return 'snapback';

        // Audio & Highlighting Handling 
        if (game.in_checkmate() || game.in_draw() || game.in_stalemate() || game.in_threefold_repetition()) {
            playSound(gameEndSound);
        } else if (game.in_check()) {
            playSound(checkSound);
        } else if (move.flags.includes('c') || move.flags.includes('e')) {
            playSound(captureSound);
        } else {
            playSound(moveSound);
        }

        addLastMoveHighlight(source, target);

        updateStatus();
        updateMoveHistory();
        updateCapturedPieces();

        // Trigger AI Turn
        if (gameMode.startsWith('ai') && !game.game_over()) {
            isCalculating = true; // Lock UI
            // Give UI a moment to update status before beginning heavy AI calc
            if (gameMode === 'ai-hard') {
                $status.html('AI is thinking...');
                $status.css('color', 'var(--warning-color)');
            }
            // Add a small timeout to allow UI redraw
            window.setTimeout(makeAIMove, 50);
        }
    }

    function onSnapEnd() {
        board.position(game.fen());
    }

    function updatePlayerNames() {
        if (gameMode === 'pvp') {
            $('#name-white').text("White");
            $('#name-black').text("Black");
        } else {
            $('#name-white').text("You (White)");
            let aiName = "AI";
            if (gameMode === 'ai-easy') aiName = "AI (Easy)";
            if (gameMode === 'ai-medium') aiName = "AI (Medium)";
            if (gameMode === 'ai-hard') aiName = "AI (Hard)";
            $('#name-black').text(aiName);
        }
    }

    function highlightCheck() {
        $('.square-55d63').removeClass('in-check');
        if (game.in_check()) {
            const kingColor = game.turn();
            const boardData = game.board();
            for (let r = 0; r < 8; r++) {
                for (let c = 0; c < 8; c++) {
                    const piece = boardData[r][c];
                    if (piece && piece.type === 'k' && piece.color === kingColor) {
                        const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
                        const square = files[c] + (8 - r);
                        $('.square-' + square).addClass('in-check');
                    }
                }
            }
        }
    }

    // --- Status Updates ---
    function updateStatus() {
        let statusText = '';
        let moveColor = game.turn() === 'w' ? 'White' : 'Black';

        // Helper to process internal ELO
        const processElo = (didWin) => {
            if (gameMode === 'pvp') return; // Only process AI games

            let currentElo = parseInt(localStorage.getItem('smartChessElo')) || 800;
            let change = 0;

            if (didWin) {
                if (gameMode === 'ai-easy') change = 10;
                else if (gameMode === 'ai-medium') change = 20;
                else if (gameMode === 'ai-hard') change = 40;
                statusText += ` (+${change} ELO)`;
            } else {
                if (gameMode === 'ai-easy') change = -20;
                else if (gameMode === 'ai-medium') change = -15;
                else if (gameMode === 'ai-hard') change = -10;
                statusText += ` (${change} ELO)`; // change already negative
            }

            currentElo += change;
            if (currentElo < 100) currentElo = 100; // Floor at 100

            localStorage.setItem('smartChessElo', currentElo);
            updateEloDisplay();
        };

        if (game.in_checkmate()) {
            statusText = `Game over, ${moveColor} is in checkmate!`;
            if (gameMode.startsWith('ai') && !game.game_over_processed) {
                // If Black is in checkmate, White (Player) won
                processElo(moveColor === 'Black');
                game.game_over_processed = true;
            }
            $status.css('color', 'var(--danger-color)');
            stopTimers();
            playSound(gameEndSound);
        }
        else if (game.in_draw() || game.in_stalemate() || game.in_threefold_repetition()) {
            statusText = 'Game over, drawn position!';
            $status.css('color', 'var(--warning-color)');
            stopTimers();
            playSound(gameEndSound);
        }
        else if (timeWhite <= 0) {
            statusText = 'Time Up! Black Wins';
            if (gameMode.startsWith('ai') && !game.game_over_processed) {
                processElo(false); // Player lost by timeout
                game.game_over_processed = true;
            }
            $status.css('color', 'var(--danger-color)');
            stopTimers();
            playSound(gameEndSound);
        }
        else if (timeBlack <= 0) {
            statusText = 'Time Up! White Wins';
            if (gameMode.startsWith('ai') && !game.game_over_processed) {
                processElo(true); // Player won by AI timeout
                game.game_over_processed = true;
            }
            $status.css('color', 'var(--danger-color)');
            stopTimers();
            playSound(gameEndSound);
        }
        else {
            statusText = `${moveColor} to move`;
            if (game.in_check()) {
                statusText += ` (Check!)`;
                $status.css('color', 'var(--warning-color)');
            } else {
                $status.css('color', 'var(--text-primary)');
            }
        }

        $status.html(statusText);
        highlightCheck(); // Enforce red glow on active king
    }

    // --- Move History Logic ---
    function updateMoveHistory() {
        // ... (keep move history logic identical, using updateCapturedPieces below)
        const history = game.history();
        let html = '';

        for (let i = 0; i < history.length; i += 2) {
            const moveNumber = Math.floor(i / 2) + 1;
            const whiteMove = history[i];
            const blackMove = history[i + 1] ? history[i + 1] : '';

            // Check if active
            const isWhiteActive = (i === history.length - 1) ? 'active-move' : '';
            const isBlackActive = (i + 1 === history.length - 1) ? 'active-move' : '';

            html += `
                <div class="move-row">
                    <div class="move-number">${moveNumber}.</div>
                    <div class="move-item move-white ${isWhiteActive}">${whiteMove}</div>
                    <div class="move-item move-black ${isBlackActive}">${blackMove}</div>
                </div>
            `;
        }

        $moveHistory.html(html);

        // Auto scroll to latest move
        if ($moveHistory[0]) {
            $moveHistory.scrollTop($moveHistory[0].scrollHeight);
        }
    }

    function updateCapturedPieces() {
        const board = game.board();
        const startPieces = { w: { p: 8, n: 2, b: 2, r: 2, q: 1 }, b: { p: 8, n: 2, b: 2, r: 2, q: 1 } };
        const currPieces = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };

        // Count pieces on board
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                if (board[r][c] && board[r][c].type !== 'k') {
                    currPieces[board[r][c].color][board[r][c].type]++;
                }
            }
        }

        // Calculate missing
        let capturedByWhiteHTML = '';
        let capturedByBlackHTML = '';

        const renderPieces = (color, diffs) => {
            let html = '';
            const order = ['q', 'r', 'b', 'n', 'p'];
            order.forEach(type => {
                for (let i = 0; i < diffs[type]; i++) {
                    const colorChar = color === 'w' ? 'b' : 'w'; // White captures black pieces
                    html += `<img src="https://chessboardjs.com/img/chesspieces/wikipedia/${colorChar}${type.toUpperCase()}.png" class="captured-piece" />`;
                }
            });
            return html;
        };

        const wDiff = {
            p: startPieces.b.p - currPieces.b.p,
            n: startPieces.b.n - currPieces.b.n,
            b: startPieces.b.b - currPieces.b.b,
            r: startPieces.b.r - currPieces.b.r,
            q: startPieces.b.q - currPieces.b.q
        };

        const bDiff = {
            p: startPieces.w.p - currPieces.w.p,
            n: startPieces.w.n - currPieces.w.n,
            b: startPieces.w.b - currPieces.w.b,
            r: startPieces.w.r - currPieces.w.r,
            q: startPieces.w.q - currPieces.w.q
        };

        $capturedWhite.html(renderPieces('w', wDiff)); // White captures (black pieces on top usually if we reversed info, but White's timer is bottom so it renders captures at bottom info-white)
        $capturedBlack.html(renderPieces('b', bDiff));
    }

    // --- Timers Logic ---
    function formatTime(seconds) {
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${m}:${s < 10 ? '0' : ''}${s}`;
    }

    function updateTimersUI() {
        if (matchTime === 0) {
            $timeWhiteText.text("∞");
            $timeBlackText.text("∞");
        } else {
            $timeWhiteText.text(formatTime(timeWhite));
            $timeBlackText.text(formatTime(timeBlack));
        }

        // Highlight active timer
        if (game.turn() === 'w') {
            $timerWhite.addClass('active-timer');
            $timerBlack.removeClass('active-timer');
            $('#profile-white').addClass('active-profile');
            $('#profile-black').removeClass('active-profile');
        } else {
            $timerBlack.addClass('active-timer');
            $timerWhite.removeClass('active-timer');
            $('#profile-black').addClass('active-profile');
            $('#profile-white').removeClass('active-profile');
        }

        // Danger state (< 30s)
        if (matchTime > 0) {
            if (timeWhite <= 30) $timerWhite.addClass('danger');
            else $timerWhite.removeClass('danger');

            if (timeBlack <= 30) $timerBlack.addClass('danger');
            else $timerBlack.removeClass('danger');
        } else {
            $timerWhite.removeClass('danger');
            $timerBlack.removeClass('danger');
        }
    }

    function startTimer() {
        stopTimers();
        if (matchTime === 0) return; // Do not start countdown for infinite time

        timerInterval = setInterval(() => {
            if (game.game_over() || timeWhite <= 0 || timeBlack <= 0) {
                stopTimers();
                updateStatus();
                return;
            }

            if (game.turn() === 'w') {
                timeWhite--;
            } else {
                timeBlack--;
            }
            updateTimersUI();

            if (timeWhite <= 0 || timeBlack <= 0) {
                updateStatus();
            }
        }, 1000);
    }

    function stopTimers() {
        if (timerInterval) {
            clearInterval(timerInterval);
            timerInterval = null;
        }
    }

    // --- AI Logic ---
    function makeAIMove() {
        let move = null;
        if (gameMode === 'ai-easy') {
            move = getEasyMove();
        } else if (gameMode === 'ai-medium') {
            move = getMediumMove();
        } else if (gameMode === 'ai-hard') {
            move = getHardMove();
        }

        if (move) {
            game.move(move);
            board.position(game.fen());

            // Audio & Highlight for AI
            if (game.in_checkmate() || game.in_draw() || game.in_stalemate() || game.in_threefold_repetition()) {
                // Game end audio handled by updateStatus which fires last
            } else if (game.in_check()) {
                playSound(checkSound);
            } else if (move.flags && (move.flags.includes('c') || move.flags.includes('e'))) {
                playSound(captureSound);
            } else {
                playSound(moveSound);
            }

            addLastMoveHighlight(move.from, move.to);
            updateTimersUI();
            updateMoveHistory();
            updateCapturedPieces();
        }

        isCalculating = false; // Release lock UI
        updateStatus();
    }

    function getEasyMove() {
        const moves = game.moves();
        if (moves.length === 0) return null;
        const randomIndex = Math.floor(Math.random() * moves.length);
        return moves[randomIndex];
    }

    // Minimax logic for AI
    // Weights for basic piece values
    const pieceValues = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };

    // --- Opening Book ---
    // A small mapping of SAN history prefixes to preferred next moves
    const OPENING_BOOK = {
        // e4 openings
        "": ["e4", "d4"], // White first move
        "e4": ["e5", "c5"], // Black responses (Open game, Sicilian)
        // Ruy Lopez
        "e4 e5": ["Nf3"],
        "e4 e5 Nf3": ["Nc6"],
        "e4 e5 Nf3 Nc6": ["Bb5", "Bc4"], // Ruy Lopez or Italian
        "e4 e5 Nf3 Nc6 Bb5": ["a6", "Nf6"], // Morphy defense or Berlin
        "e4 e5 Nf3 Nc6 Bb5 a6": ["Ba4"],
        "e4 e5 Nf3 Nc6 Bb5 a6 Ba4": ["Nf6"],
        "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6": ["O-O"],
        "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O": ["Be7"],
        // Italian Game
        "e4 e5 Nf3 Nc6 Bc4": ["Bc5", "Nf6"], // Giuoco Piano or Two Knights
        "e4 e5 Nf3 Nc6 Bc4 Bc5": ["c3", "O-O"],
        "e4 e5 Nf3 Nc6 Bc4 Bc5 c3": ["Nf6"],
        "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6": ["d3"],
        "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3": ["d6"],
        // Sicilian Defense
        "e4 c5": ["Nf3"],
        "e4 c5 Nf3": ["d6", "e6", "Nc6"],
        "e4 c5 Nf3 d6": ["d4"],
        "e4 c5 Nf3 d6 d4": ["cxd4"],
        "e4 c5 Nf3 d6 d4 cxd4": ["Nxd4"],
        "e4 c5 Nf3 d6 d4 cxd4 Nxd4": ["Nf6"],
        "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6": ["Nc3"],
        "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3": ["a6"], // Najdorf
        // Queen's Gambit
        "d4": ["d5", "Nf6"],
        "d4 d5": ["c4"],
        "d4 d5 c4": ["e6", "c6"], // QGD or Slav
        "d4 d5 c4 e6": ["Nc3"],
        "d4 d5 c4 e6 Nc3": ["Nf6"],
        "d4 d5 c4 e6 Nc3 Nf6": ["Bg5"],
        "d4 d5 c4 e6 Nc3 Nf6 Bg5": ["Be7"],
        "d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7": ["e3"],
        "d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3": ["O-O"]
    };

    function getBookMove() {
        // Only use book for first 16 half-moves (8 full moves)
        if (game.history().length >= 16) return null;

        const historyStr = game.history().join(' ');
        const bookMoves = OPENING_BOOK[historyStr];
        if (bookMoves && bookMoves.length > 0) {
            // Pick a random move from the available book moves
            const san = bookMoves[Math.floor(Math.random() * bookMoves.length)];
            const legalMoves = game.moves();
            if (legalMoves.includes(san)) {
                return san;
            }
        }
        return null;
    }

    // Piece square tables to encourage center control and proper piece development
    const pstW = {
        p: [
            [0, 0, 0, 0, 0, 0, 0, 0],
            [50, 50, 50, 50, 50, 50, 50, 50],
            [10, 10, 20, 30, 30, 20, 10, 10],
            [5, 5, 10, 25, 25, 10, 5, 5],
            [0, 0, 0, 20, 20, 0, 0, 0],
            [5, -5, -10, 0, 0, -10, -5, 5],
            [5, 10, 10, -20, -20, 10, 10, 5],
            [0, 0, 0, 0, 0, 0, 0, 0]
        ],
        n: [
            [-50, -40, -30, -30, -30, -30, -40, -50],
            [-40, -20, 0, 0, 0, 0, -20, -40],
            [-30, 0, 10, 15, 15, 10, 0, -30],
            [-30, 5, 15, 20, 20, 15, 5, -30],
            [-30, 0, 15, 20, 20, 15, 0, -30],
            [-30, 5, 10, 15, 15, 10, 5, -30],
            [-40, -20, 0, 5, 5, 0, -20, -40],
            [-50, -40, -30, -30, -30, -30, -40, -50]
        ],
        b: [
            [-20, -10, -10, -10, -10, -10, -10, -20],
            [-10, 0, 0, 0, 0, 0, 0, -10],
            [-10, 0, 5, 10, 10, 5, 0, -10],
            [-10, 5, 5, 10, 10, 5, 5, -10],
            [-10, 0, 10, 10, 10, 10, 0, -10],
            [-10, 10, 10, 10, 10, 10, 10, -10],
            [-10, 5, 0, 0, 0, 0, 5, -10],
            [-20, -10, -10, -10, -10, -10, -10, -20]
        ],
        r: [
            [0, 0, 0, 0, 0, 0, 0, 0],
            [5, 10, 10, 10, 10, 10, 10, 5],
            [-5, 0, 0, 0, 0, 0, 0, -5],
            [-5, 0, 0, 0, 0, 0, 0, -5],
            [-5, 0, 0, 0, 0, 0, 0, -5],
            [-5, 0, 0, 0, 0, 0, 0, -5],
            [-5, 0, 0, 0, 0, 0, 0, -5],
            [0, 0, 0, 5, 5, 0, 0, 0]
        ],
        q: [
            [-20, -10, -10, -5, -5, -10, -10, -20],
            [-10, 0, 0, 0, 0, 0, 0, -10],
            [-10, 0, 5, 5, 5, 5, 0, -10],
            [-5, 0, 5, 5, 5, 5, 0, -5],
            [0, 0, 5, 5, 5, 5, 0, -5],
            [-10, 5, 5, 5, 5, 5, 0, -10],
            [-10, 0, 5, 0, 0, 0, 0, -10],
            [-20, -10, -10, -5, -5, -10, -10, -20]
        ],
        // simplistic king positioning (early-mid game preferred)
        k: [
            [-30, -40, -40, -50, -50, -40, -40, -30],
            [-30, -40, -40, -50, -50, -40, -40, -30],
            [-30, -40, -40, -50, -50, -40, -40, -30],
            [-30, -40, -40, -50, -50, -40, -40, -30],
            [-20, -30, -30, -40, -40, -30, -30, -20],
            [-10, -20, -20, -20, -20, -20, -20, -10],
            [20, 20, 0, 0, 0, 0, 20, 20],
            [20, 30, 10, 0, 0, 10, 30, 20]
        ]
    };

    const pstB = {
        p: pstW.p.slice().reverse(),
        n: pstW.n.slice().reverse(),
        b: pstW.b.slice().reverse(),
        r: pstW.r.slice().reverse(),
        q: pstW.q.slice().reverse(),
        k: pstW.k.slice().reverse()
    };

    // Helper for Hard Mode Evaluation: Penalty for doubled pawns
    function evaluateDoubledPawns(b, color) {
        let penalty = 0;
        for (let j = 0; j < 8; j++) { // Loop columns
            let pawnsInFile = 0;
            for (let i = 0; i < 8; i++) { // Loop rows
                const p = b[i][j];
                if (p && p.type === 'p' && p.color === color) {
                    pawnsInFile++;
                }
            }
            if (pawnsInFile > 1) {
                penalty += (pawnsInFile - 1) * 30; // 30 centi-pawns penalty per extra pawn
            }
        }
        return penalty;
    }

    // Helper for Hard Mode Evaluation: King Exposure (rough heuristic = missing friendly pawns nearby)
    function evaluateKingExposure(b, color) {
        let penalty = 0;
        let kingR = -1, kingC = -1;
        for (let i = 0; i < 8; i++) {
            for (let j = 0; j < 8; j++) {
                if (b[i][j] && b[i][j].type === 'k' && b[i][j].color === color) {
                    kingR = i; kingC = j; break;
                }
            }
            if (kingR !== -1) break;
        }

        if (kingR !== -1) {
            // Check files around the king
            for (let j = Math.max(0, kingC - 1); j <= Math.min(7, kingC + 1); j++) {
                let hasPawnShield = false;
                // Check 3 rows in front of king
                let startR = color === 'w' ? Math.max(0, kingR - 3) : Math.min(7, kingR + 1);
                let endR = color === 'w' ? kingR - 1 : Math.min(7, kingR + 3);
                let stepR = color === 'w' ? 1 : -1;

                // Keep within bounds
                let r = color === 'w' ? kingR - 1 : kingR + 1;
                let count = 0;
                while (r >= 0 && r <= 7 && count < 3) {
                    if (b[r][j] && b[r][j].type === 'p' && b[r][j].color === color) {
                        hasPawnShield = true;
                        break;
                    }
                    r += (color === 'w' ? -1 : 1);
                    count++;
                }

                if (!hasPawnShield) {
                    penalty += 20; // 20 centi-pawns penalty for open file near king
                }
            }
        }
        return penalty;
    }

    function evaluateBoard(tempGame, isGameOver, isHardMode = false) {
        if (isGameOver) {
            if (tempGame.in_checkmate()) {
                return tempGame.turn() === 'w' ? -Infinity : Infinity;
            }
            return 0; // Draw or Stalemate is neutral
        }

        let totalEvaluation = 0;
        const b = tempGame.board();

        // Loop pieces and calculate base material and positioning
        let wPiecesNum = 0, bPiecesNum = 0;

        for (let i = 0; i < 8; i++) {
            for (let j = 0; j < 8; j++) {
                const piece = b[i][j];
                if (piece) {
                    let val = pieceValues[piece.type];
                    let pstModifier = 0;

                    if (piece.color === 'w') {
                        wPiecesNum++;
                        pstModifier = pstW[piece.type][i][j];
                        totalEvaluation += val + pstModifier;
                    } else {
                        bPiecesNum++;
                        pstModifier = pstB[piece.type][i][j];
                        totalEvaluation -= (val + pstModifier);
                    }
                }
            }
        }

        // --- Hard Mode Additions ---
        if (isHardMode) {
            // 1. Mobility - small bonus per legal move
            const moves = tempGame.moves();
            const mobilityBonus = moves.length * 2;
            if (tempGame.turn() === 'w') {
                totalEvaluation += mobilityBonus;
            } else {
                totalEvaluation -= mobilityBonus;
            }

            // 2. Center Control Bonus (already mostly handled by PST, but we can reward pawns in center slightly more)
            // 3. Piece Development (penalty for blocked bishops/knights on back rank)
            if (b[7][1] && b[7][1].type === 'n' && b[7][1].color === 'w') totalEvaluation -= 15;
            if (b[7][6] && b[7][6].type === 'n' && b[7][6].color === 'w') totalEvaluation -= 15;
            if (b[7][2] && b[7][2].type === 'b' && b[7][2].color === 'w') totalEvaluation -= 15;
            if (b[7][5] && b[7][5].type === 'b' && b[7][5].color === 'w') totalEvaluation -= 15;

            if (b[0][1] && b[0][1].type === 'n' && b[0][1].color === 'b') totalEvaluation += 15; // + is bad for black
            if (b[0][6] && b[0][6].type === 'n' && b[0][6].color === 'b') totalEvaluation += 15;
            if (b[0][2] && b[0][2].type === 'b' && b[0][2].color === 'b') totalEvaluation += 15;
            if (b[0][5] && b[0][5].type === 'b' && b[0][5].color === 'b') totalEvaluation += 15;

            // 4. Doubled Pawns
            totalEvaluation -= evaluateDoubledPawns(b, 'w');
            totalEvaluation += evaluateDoubledPawns(b, 'b');

            // 5. Exposed King Penalty (Important in mid-game)
            // Simplified: only apply if Queens are still on board
            let wHasQueen = false, bHasQueen = false;
            for (let i = 0; i < 8; i++) {
                for (let j = 0; j < 8; j++) {
                    if (b[i][j] && b[i][j].type === 'q') {
                        if (b[i][j].color === 'w') wHasQueen = true;
                        if (b[i][j].color === 'b') bHasQueen = true;
                    }
                }
            }
            if (bHasQueen) totalEvaluation -= evaluateKingExposure(b, 'w'); // Penalty for White
            if (wHasQueen) totalEvaluation += evaluateKingExposure(b, 'b'); // Penalty for Black

            // 6. Bonus for Attacking King / Checks
            if (tempGame.in_check()) {
                if (tempGame.turn() === 'w') totalEvaluation -= 50; // Black checking White
                else totalEvaluation += 50; // White checking Black
            }
        }

        return totalEvaluation;
    }

    // --- Move Ordering Helper ---
    // Fast sorting of moves to optimize Alpha-Beta cutoffs
    function orderMoves(tempGame, moves) {
        return moves.sort((a, b) => {
            let scoreA = 0;
            let scoreB = 0;

            // Captures (higher priority)
            if (a.flags && (a.flags.includes('c') || a.flags.includes('e'))) scoreA += 10;
            if (b.flags && (b.flags.includes('c') || b.flags.includes('e'))) scoreB += 10;

            // Promotions
            if (a.flags && a.flags.includes('p')) scoreA += 5;
            if (b.flags && b.flags.includes('p')) scoreB += 5;

            return scoreB - scoreA;
        });
    }

    // --- Quiescence Search ---
    // Solves the horizon effect by continuing to search captures until position is quiet
    function quiescenceSearch(tempGame, alpha, beta, isMaximizingPlayer, startTime, timeLimit) {
        if (Date.now() - startTime > timeLimit) {
            return evaluateBoard(tempGame, false, true); // Fallback evaluation 
        }

        const evaluation = evaluateBoard(tempGame, false, true);

        if (isMaximizingPlayer) {
            if (evaluation >= beta) return beta;
            if (evaluation > alpha) alpha = evaluation;
        } else {
            if (evaluation <= alpha) return alpha;
            if (evaluation < beta) beta = evaluation;
        }

        // Only look at loud moves (captures)
        let moves = tempGame.moves({ verbose: true }).filter(m => m.flags.includes('c') || m.flags.includes('e') || m.flags.includes('p'));

        if (moves.length === 0) return evaluation;

        moves = orderMoves(tempGame, moves); // Order captures

        if (isMaximizingPlayer) {
            let maxEval = -Infinity;
            for (let i = 0; i < moves.length; i++) {
                tempGame.move(moves[i]);
                const ev = quiescenceSearch(tempGame, alpha, beta, false, startTime, timeLimit);
                tempGame.undo();
                maxEval = Math.max(maxEval, ev);
                alpha = Math.max(alpha, ev);
                if (beta <= alpha) break;
            }
            return maxEval;
        } else {
            let minEval = Infinity;
            for (let i = 0; i < moves.length; i++) {
                tempGame.move(moves[i]);
                const ev = quiescenceSearch(tempGame, alpha, beta, true, startTime, timeLimit);
                tempGame.undo();
                minEval = Math.min(minEval, ev);
                beta = Math.min(beta, ev);
                if (beta <= alpha) break;
            }
            return minEval;
        }
    }

    // Minimax with Time Limit & Hard Mode Flag
    function minimax(tempGame, depth, alpha, beta, isMaximizingPlayer, isHardMode, startTime, timeLimit) {
        // Time check: abort deep search if running too long
        if (startTime && timeLimit && (Date.now() - startTime > timeLimit)) {
            return evaluateBoard(tempGame, false, isHardMode);
        }

        const verboseMoves = tempGame.moves({ verbose: true });
        const isGameOver = verboseMoves.length === 0;

        if (isGameOver) {
            return evaluateBoard(tempGame, true, isHardMode);
        }

        if (depth === 0) {
            if (isHardMode) {
                // Drop into quiescence search to avoid horizon effect on captures
                return quiescenceSearch(tempGame, alpha, beta, isMaximizingPlayer, startTime, timeLimit);
            }
            return evaluateBoard(tempGame, false, isHardMode);
        }

        // Move Ordering
        const moves = isHardMode ? orderMoves(tempGame, verboseMoves) : verboseMoves;

        if (isMaximizingPlayer) {
            let bestVal = -Infinity;
            for (let i = 0; i < moves.length; i++) {
                tempGame.move(moves[i]);
                const val = minimax(tempGame, depth - 1, alpha, beta, false, isHardMode, startTime, timeLimit);
                tempGame.undo();
                bestVal = Math.max(bestVal, val);
                alpha = Math.max(alpha, bestVal);
                if (beta <= alpha) break;
            }
            return bestVal;
        } else {
            let bestVal = Infinity;
            for (let i = 0; i < moves.length; i++) {
                tempGame.move(moves[i]);
                const val = minimax(tempGame, depth - 1, alpha, beta, true, isHardMode, startTime, timeLimit);
                tempGame.undo();
                bestVal = Math.min(bestVal, val);
                beta = Math.min(beta, bestVal);
                if (beta <= alpha) break;
            }
            return bestVal;
        }
    }

    function getMediumMove() {
        // Deep copy the game to avoid touching global state during evaluation
        const tempGame = new Chess(game.fen());
        const moves = tempGame.moves();
        if (moves.length === 0) return null;

        let bestMove = null;
        let bestValue = Infinity; // Assuming AI plays as Black
        // Shuffle moves to add variety to openings and equivalent moves
        moves.sort(() => 0.5 - Math.random());

        // Depth 3: Search 3 half-moves deep
        const searchDepth = 3;

        for (let i = 0; i < moves.length; i++) {
            const move = moves[i];
            tempGame.move(move);
            // Black naturally wants to MINIMIZE the score, so the next branch is maximizing (White's turn)
            const evaluation = minimax(tempGame, searchDepth - 1, -Infinity, Infinity, true, false, null, null);
            tempGame.undo();

            if (evaluation <= bestValue) {
                bestValue = evaluation;
                bestMove = move;
            }
        }

        // Fallback to random if something strange happens
        return bestMove || moves[0];
    }

    function getHardMove() {
        // First check opening book
        const bookMove = getBookMove();
        if (bookMove) return bookMove;

        const tempGame = new Chess(game.fen());
        const verboseMoves = tempGame.moves({ verbose: true });
        if (verboseMoves.length === 0) return null;

        const startTime = Date.now();
        const timeLimit = 1800; // 1.8 seconds max

        let bestMove = null;
        let bestValue = Infinity; // Assuming AI plays as Black
        let alpha = -Infinity;
        let beta = Infinity;

        // Move Ordering
        const moves = orderMoves(tempGame, verboseMoves);

        // Depth 4: Hard Mode
        const searchDepth = 4;

        for (let i = 0; i < moves.length; i++) {
            const move = moves[i];
            tempGame.move(move);
            // Black minimizes
            const evaluation = minimax(tempGame, searchDepth - 1, alpha, beta, true, true, startTime, timeLimit);
            tempGame.undo();

            if (evaluation <= bestValue) {
                bestValue = evaluation;
                bestMove = move;
            }
            // Update beta
            beta = Math.min(beta, evaluation);

            // Abort if time exceeded at root
            if (Date.now() - startTime > timeLimit && bestMove) {
                console.log(`AI aborted search early after ${Date.now() - startTime}ms`);
                break;
            }
        }

        console.log(`AI calculated turn in ${Date.now() - startTime}ms`);

        // Need string format for game.move(), but objects returned from minimax fallback nicely
        const cleanMove = typeof bestMove === 'string' ? bestMove : (bestMove || moves[0]);
        return cleanMove;
    }
});
