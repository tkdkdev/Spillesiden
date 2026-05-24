const size = 20;
const cells = 20;
const startSpeed = 145;
const directions = {
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  w: { x: 0, y: -1 },
  s: { x: 0, y: 1 },
  a: { x: -1, y: 0 },
  d: { x: 1, y: 0 },
};

export function mountSnake(root) {
  root.innerHTML = `
    <div class="snake-layout">
      <div class="score-strip">
        <span><small>Score</small><strong id="score">0</strong></span>
        <span><small>Bedste</small><strong id="best-score">0</strong></span>
        <span><small>Status</small><strong id="status">Klar</strong></span>
      </div>

      <div class="board-wrap">
        <canvas id="snake-board" width="${size * cells}" height="${size * cells}" tabindex="0" aria-label="Snake spilleplade"></canvas>
      </div>

      <div class="controls-row">
        <button id="start-button" type="button">Start</button>
        <button id="pause-button" type="button">Pause</button>
        <button id="reset-button" type="button">Nulstil</button>
      </div>

      <div class="touch-pad" aria-label="Retningsknapper">
        <button data-dir="ArrowUp" type="button">↑</button>
        <button data-dir="ArrowLeft" type="button">←</button>
        <button data-dir="ArrowDown" type="button">↓</button>
        <button data-dir="ArrowRight" type="button">→</button>
      </div>
    </div>
  `;

  const canvas = root.querySelector("#snake-board");
  const ctx = canvas.getContext("2d");
  const scoreEl = root.querySelector("#score");
  const bestEl = root.querySelector("#best-score");
  const statusEl = root.querySelector("#status");
  const startButton = root.querySelector("#start-button");
  const pauseButton = root.querySelector("#pause-button");
  const resetButton = root.querySelector("#reset-button");
  const touchButtons = root.querySelectorAll("[data-dir]");

  let snake;
  let apple;
  let direction;
  let nextDirection;
  let score;
  let bestScore = Number(localStorage.getItem("snakeBestScore") || 0);
  let timer = null;
  let isPaused = false;

  function reset() {
    snake = [
      { x: 9, y: 10 },
      { x: 8, y: 10 },
      { x: 7, y: 10 },
    ];
    direction = { x: 1, y: 0 };
    nextDirection = direction;
    score = 0;
    apple = placeApple();
    isPaused = false;
    stopLoop();
    updateHud("Klar");
    draw();
  }

  function start() {
    if (timer) return;
    isPaused = false;
    canvas.focus();
    updateHud("Spiller");
    timer = window.setInterval(tick, Math.max(75, startSpeed - score * 2));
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

  function tick() {
    direction = nextDirection;
    const head = {
      x: snake[0].x + direction.x,
      y: snake[0].y + direction.y,
    };

    if (hitWall(head) || hitSnake(head)) {
      gameOver();
      return;
    }

    snake.unshift(head);
    if (head.x === apple.x && head.y === apple.y) {
      score += 10;
      apple = placeApple();
      restartLoopWithSpeed();
    } else {
      snake.pop();
    }

    updateHud(isPaused ? "Pause" : "Spiller");
    draw();
  }

  function restartLoopWithSpeed() {
    if (!timer) return;
    stopLoop();
    timer = window.setInterval(tick, Math.max(75, startSpeed - score * 2));
  }

  function gameOver() {
    stopLoop();
    if (score > bestScore) {
      bestScore = score;
      localStorage.setItem("snakeBestScore", String(bestScore));
    }
    updateHud("Game over");
    draw();
  }

  function updateHud(status) {
    scoreEl.textContent = score;
    bestEl.textContent = bestScore;
    statusEl.textContent = status;
  }

  function setDirection(key) {
    const next = directions[key];
    if (!next) return;
    const isReverse = next.x + direction.x === 0 && next.y + direction.y === 0;
    if (!isReverse) {
      nextDirection = next;
    }
  }

  function placeApple() {
    let candidate;
    do {
      candidate = {
        x: Math.floor(Math.random() * cells),
        y: Math.floor(Math.random() * cells),
      };
    } while (snake?.some((part) => part.x === candidate.x && part.y === candidate.y));
    return candidate;
  }

  function hitWall(point) {
    return point.x < 0 || point.y < 0 || point.x >= cells || point.y >= cells;
  }

  function hitSnake(point) {
    return snake.some((part) => part.x === point.x && part.y === point.y);
  }

  function draw() {
    ctx.fillStyle = "#101820";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
    for (let i = 0; i <= cells; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * size, 0);
      ctx.lineTo(i * size, canvas.height);
      ctx.moveTo(0, i * size);
      ctx.lineTo(canvas.width, i * size);
      ctx.stroke();
    }

    ctx.fillStyle = "#ff5a5f";
    drawCell(apple.x, apple.y, 7);

    snake.forEach((part, index) => {
      ctx.fillStyle = index === 0 ? "#49d49d" : "#2fbf86";
      drawCell(part.x, part.y, index === 0 ? 6 : 5);
    });
  }

  function drawCell(x, y, inset) {
    ctx.beginPath();
    ctx.roundRect(x * size + inset / 2, y * size + inset / 2, size - inset, size - inset, 5);
    ctx.fill();
  }

  const keyHandler = (event) => {
    if (directions[event.key]) {
      event.preventDefault();
      setDirection(event.key);
      if (!timer && !isPaused) start();
    }
  };

  window.addEventListener("keydown", keyHandler);
  startButton.addEventListener("click", start);
  pauseButton.addEventListener("click", pause);
  resetButton.addEventListener("click", reset);
  touchButtons.forEach((button) => {
    button.addEventListener("click", () => {
      setDirection(button.dataset.dir);
      if (!timer && !isPaused) start();
    });
  });

  reset();

  return () => {
    stopLoop();
    window.removeEventListener("keydown", keyHandler);
  };
}
