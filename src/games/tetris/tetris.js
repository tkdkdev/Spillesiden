const tetrisColumns = 10;
const tetrisRows = 20;
const tetrisCell = 30;
const tetrisColors = {
  I: "#58c7f3",
  J: "#5d7df2",
  L: "#ffad42",
  O: "#ffdd57",
  S: "#49d49d",
  T: "#b47dff",
  Z: "#ff5a5f",
};
const tetrisShapes = {
  I: [[1, 1, 1, 1]],
  J: [
    [1, 0, 0],
    [1, 1, 1],
  ],
  L: [
    [0, 0, 1],
    [1, 1, 1],
  ],
  O: [
    [1, 1],
    [1, 1],
  ],
  S: [
    [0, 1, 1],
    [1, 1, 0],
  ],
  T: [
    [0, 1, 0],
    [1, 1, 1],
  ],
  Z: [
    [1, 1, 0],
    [0, 1, 1],
  ],
};

export function mountTetris(root) {
  root.innerHTML = `
    <div class="tetris-layout">
      <div class="tetris-panel">
        <div class="score-strip tetris-score">
          <span><small>Score</small><strong id="tetris-score">0</strong></span>
          <span><small>Linjer</small><strong id="tetris-lines">0</strong></span>
          <span><small>Level</small><strong id="tetris-level">1</strong></span>
        </div>

        <div class="next-piece">
          <small>Næste</small>
          <canvas id="tetris-next" width="120" height="120" aria-label="Næste Tetris-brik"></canvas>
        </div>

        <div class="controls-row">
          <button id="tetris-start" type="button">Start</button>
          <button id="tetris-pause" type="button">Pause</button>
          <button id="tetris-reset" type="button">Nulstil</button>
        </div>

        <div class="tetris-pad" aria-label="Tetris styring">
          <button data-action="rotate" type="button">↻</button>
          <button data-action="left" type="button">←</button>
          <button data-action="down" type="button">↓</button>
          <button data-action="right" type="button">→</button>
          <button data-action="drop" type="button">⤓</button>
        </div>

        <strong id="tetris-status" class="game-status-label">Klar</strong>
      </div>

      <div class="tetris-board-wrap">
        <canvas id="tetris-board" width="${tetrisColumns * tetrisCell}" height="${tetrisRows * tetrisCell}" tabindex="0" aria-label="Tetris spilleplade"></canvas>
      </div>
    </div>
  `;

  const canvas = root.querySelector("#tetris-board");
  const ctx = canvas.getContext("2d");
  const nextCanvas = root.querySelector("#tetris-next");
  const nextCtx = nextCanvas.getContext("2d");
  const scoreEl = root.querySelector("#tetris-score");
  const linesEl = root.querySelector("#tetris-lines");
  const levelEl = root.querySelector("#tetris-level");
  const statusEl = root.querySelector("#tetris-status");
  const startButton = root.querySelector("#tetris-start");
  const pauseButton = root.querySelector("#tetris-pause");
  const resetButton = root.querySelector("#tetris-reset");
  const actionButtons = root.querySelectorAll("[data-action]");

  let board;
  let piece;
  let nextPiece;
  let score;
  let lines;
  let level;
  let timer = null;
  let isPaused = false;
  let isGameOver = false;

  function reset() {
    board = Array.from({ length: tetrisRows }, () => Array(tetrisColumns).fill(null));
    score = 0;
    lines = 0;
    level = 1;
    isPaused = false;
    isGameOver = false;
    piece = createPiece();
    nextPiece = createPiece();
    stopLoop();
    updateHud("Klar");
    draw();
  }

  function start() {
    if (timer || isGameOver) return;
    isPaused = false;
    canvas.focus();
    updateHud("Spiller");
    timer = window.setInterval(tick, getSpeed());
  }

  function pause() {
    if (!timer) return;
    isPaused = true;
    stopLoop();
    updateHud("Pause");
  }

  function stopLoop() {
    window.clearInterval(timer);
    timer = null;
  }

  function getSpeed() {
    return Math.max(120, 760 - (level - 1) * 70);
  }

  function restartLoop() {
    if (!timer) return;
    stopLoop();
    timer = window.setInterval(tick, getSpeed());
  }

  function tick() {
    if (!movePiece(0, 1)) {
      lockPiece();
      clearLines();
      spawnNextPiece();
    }
    draw();
  }

  function createPiece() {
    const keys = Object.keys(tetrisShapes);
    const type = keys[Math.floor(Math.random() * keys.length)];
    const shape = tetrisShapes[type].map((row) => [...row]);
    return {
      type,
      shape,
      x: Math.floor((tetrisColumns - shape[0].length) / 2),
      y: 0,
    };
  }

  function spawnNextPiece() {
    piece = nextPiece;
    nextPiece = createPiece();
    if (collides(piece.x, piece.y, piece.shape)) {
      isGameOver = true;
      stopLoop();
      updateHud("Game over");
    }
  }

  function movePiece(dx, dy) {
    if (isPaused || isGameOver || !piece) return false;
    if (collides(piece.x + dx, piece.y + dy, piece.shape)) return false;
    piece.x += dx;
    piece.y += dy;
    return true;
  }

  function rotatePiece() {
    if (isPaused || isGameOver || !piece || piece.type === "O") return;
    const rotated = piece.shape[0].map((_, index) => piece.shape.map((row) => row[index]).reverse());
    const offsets = [0, -1, 1, -2, 2];
    const offset = offsets.find((value) => !collides(piece.x + value, piece.y, rotated));
    if (offset !== undefined) {
      piece.x += offset;
      piece.shape = rotated;
      draw();
    }
  }

  function hardDrop() {
    if (isPaused || isGameOver) return;
    let dropped = 0;
    while (movePiece(0, 1)) {
      dropped += 1;
    }
    score += dropped * 2;
    tick();
  }

  function lockPiece() {
    piece.shape.forEach((row, y) => {
      row.forEach((filled, x) => {
        if (filled) {
          const boardY = piece.y + y;
          const boardX = piece.x + x;
          if (board[boardY]) {
            board[boardY][boardX] = piece.type;
          }
        }
      });
    });
  }

  function clearLines() {
    const remaining = board.filter((row) => row.some((cell) => !cell));
    const cleared = tetrisRows - remaining.length;
    if (!cleared) {
      updateHud(timer ? "Spiller" : "Klar");
      return;
    }

    const emptyRows = Array.from({ length: cleared }, () => Array(tetrisColumns).fill(null));
    board = [...emptyRows, ...remaining];
    lines += cleared;
    level = Math.floor(lines / 10) + 1;
    score += [0, 100, 300, 500, 800][cleared] * level;
    updateHud("Spiller");
    restartLoop();
  }

  function collides(nextX, nextY, shape) {
    return shape.some((row, y) =>
      row.some((filled, x) => {
        if (!filled) return false;
        const boardX = nextX + x;
        const boardY = nextY + y;
        return boardX < 0 || boardX >= tetrisColumns || boardY >= tetrisRows || Boolean(board[boardY]?.[boardX]);
      }),
    );
  }

  function updateHud(status) {
    scoreEl.textContent = score;
    linesEl.textContent = lines;
    levelEl.textContent = level;
    statusEl.textContent = status;
  }

  function draw() {
    ctx.fillStyle = "#101820";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    drawGrid(ctx, tetrisColumns, tetrisRows, tetrisCell);

    board.forEach((row, y) => {
      row.forEach((type, x) => {
        if (type) drawBlock(ctx, x, y, tetrisColors[type], tetrisCell);
      });
    });

    piece?.shape.forEach((row, y) => {
      row.forEach((filled, x) => {
        if (filled) drawBlock(ctx, piece.x + x, piece.y + y, tetrisColors[piece.type], tetrisCell);
      });
    });

    drawNextPiece();
  }

  function drawNextPiece() {
    nextCtx.fillStyle = "#101820";
    nextCtx.fillRect(0, 0, nextCanvas.width, nextCanvas.height);
    if (!nextPiece) return;
    const previewCell = 24;
    const offsetX = Math.floor((nextCanvas.width - nextPiece.shape[0].length * previewCell) / 2);
    const offsetY = Math.floor((nextCanvas.height - nextPiece.shape.length * previewCell) / 2);
    nextPiece.shape.forEach((row, y) => {
      row.forEach((filled, x) => {
        if (filled) {
          drawBlock(nextCtx, x, y, tetrisColors[nextPiece.type], previewCell, offsetX, offsetY);
        }
      });
    });
  }

  function drawGrid(context, columns, rows, cell) {
    context.strokeStyle = "rgba(255, 255, 255, 0.05)";
    for (let x = 0; x <= columns; x += 1) {
      context.beginPath();
      context.moveTo(x * cell, 0);
      context.lineTo(x * cell, rows * cell);
      context.stroke();
    }
    for (let y = 0; y <= rows; y += 1) {
      context.beginPath();
      context.moveTo(0, y * cell);
      context.lineTo(columns * cell, y * cell);
      context.stroke();
    }
  }

  function drawBlock(context, x, y, color, cell, offsetX = 0, offsetY = 0) {
    context.fillStyle = color;
    context.beginPath();
    context.roundRect(offsetX + x * cell + 2, offsetY + y * cell + 2, cell - 4, cell - 4, 5);
    context.fill();
  }

  function handleAction(action) {
    if (!timer && !isPaused && !isGameOver && action !== "pause") start();
    if (action === "left") movePiece(-1, 0);
    if (action === "right") movePiece(1, 0);
    if (action === "down") {
      if (movePiece(0, 1)) score += 1;
    }
    if (action === "rotate") rotatePiece();
    if (action === "drop") hardDrop();
    updateHud(timer ? "Spiller" : statusEl.textContent);
    draw();
  }

  const keyHandler = (event) => {
    const keyActions = {
      ArrowLeft: "left",
      ArrowRight: "right",
      ArrowDown: "down",
      ArrowUp: "rotate",
      " ": "drop",
      z: "rotate",
      x: "rotate",
    };
    const action = keyActions[event.key];
    if (action) {
      event.preventDefault();
      handleAction(action);
    }
  };

  window.addEventListener("keydown", keyHandler);
  startButton.addEventListener("click", start);
  pauseButton.addEventListener("click", pause);
  resetButton.addEventListener("click", reset);
  actionButtons.forEach((button) => {
    button.addEventListener("click", () => handleAction(button.dataset.action));
  });

  reset();

  return () => {
    stopLoop();
    window.removeEventListener("keydown", keyHandler);
  };
}
