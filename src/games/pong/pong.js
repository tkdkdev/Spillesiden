const pongWidth = 760;
const pongHeight = 420;
const paddleWidth = 12;
const paddleHeight = 84;
const ballSize = 12;
const winningScore = 7;

export function mountPong(root) {
  root.innerHTML = `
    <div class="pong-layout">
      <div class="pong-panel">
        <div class="score-strip pong-score">
          <span><small>Dig</small><strong id="pong-player-score">0</strong></span>
          <span><small>Computer</small><strong id="pong-ai-score">0</strong></span>
          <span><small>Status</small><strong id="pong-status">Klar</strong></span>
        </div>

        <div class="controls-row">
          <button id="pong-start" type="button">Start</button>
          <button id="pong-pause" type="button">Pause</button>
          <button id="pong-reset" type="button">Nulstil</button>
        </div>

        <div class="pong-pad" aria-label="Pong styring">
          <button data-action="up" type="button">↑</button>
          <button data-action="down" type="button">↓</button>
        </div>
      </div>

      <div class="pong-board-wrap">
        <canvas id="pong-board" width="${pongWidth}" height="${pongHeight}" tabindex="0" aria-label="Pong spilleplade"></canvas>
      </div>
    </div>
  `;

  const canvas = root.querySelector("#pong-board");
  const ctx = canvas.getContext("2d");
  const playerScoreEl = root.querySelector("#pong-player-score");
  const aiScoreEl = root.querySelector("#pong-ai-score");
  const statusEl = root.querySelector("#pong-status");
  const startButton = root.querySelector("#pong-start");
  const pauseButton = root.querySelector("#pong-pause");
  const resetButton = root.querySelector("#pong-reset");
  const actionButtons = root.querySelectorAll("[data-action]");

  let player;
  let ai;
  let ball;
  let playerScore;
  let aiScore;
  let animationFrame = null;
  let isPaused = false;
  let isGameOver = false;
  let keys = {};

  function reset() {
    player = { x: 28, y: pongHeight / 2 - paddleHeight / 2, dy: 0 };
    ai = { x: pongWidth - 40, y: pongHeight / 2 - paddleHeight / 2 };
    playerScore = 0;
    aiScore = 0;
    isPaused = false;
    isGameOver = false;
    resetBall(Math.random() > 0.5 ? 1 : -1);
    stopLoop();
    updateHud("Klar");
    draw();
  }

  function start() {
    if (animationFrame || isGameOver) return;
    isPaused = false;
    canvas.focus();
    updateHud("Spiller");
    animationFrame = window.requestAnimationFrame(loop);
  }

  function pause() {
    if (!animationFrame) return;
    isPaused = true;
    stopLoop();
    updateHud("Pause");
  }

  function stopLoop() {
    window.cancelAnimationFrame(animationFrame);
    animationFrame = null;
  }

  function loop() {
    update();
    draw();
    if (!isPaused && !isGameOver) {
      animationFrame = window.requestAnimationFrame(loop);
    }
  }

  function update() {
    const input = Number(Boolean(keys.ArrowDown || keys.s)) - Number(Boolean(keys.ArrowUp || keys.w));
    player.dy = input * 6.2;
    player.y = clamp(player.y + player.dy, 0, pongHeight - paddleHeight);

    const aiCenter = ai.y + paddleHeight / 2;
    const target = ball.y + ballSize / 2;
    const aiSpeed = 4.2 + Math.min(1.8, Math.max(playerScore, aiScore) * 0.25);
    ai.y = clamp(ai.y + clamp(target - aiCenter, -aiSpeed, aiSpeed), 0, pongHeight - paddleHeight);

    ball.x += ball.dx;
    ball.y += ball.dy;

    if (ball.y <= 0 || ball.y + ballSize >= pongHeight) {
      ball.dy *= -1;
      ball.y = clamp(ball.y, 0, pongHeight - ballSize);
    }

    handlePaddleCollision(player, 1);
    handlePaddleCollision(ai, -1);

    if (ball.x + ballSize < 0) {
      aiScore += 1;
      afterPoint(-1);
    }

    if (ball.x > pongWidth) {
      playerScore += 1;
      afterPoint(1);
    }
  }

  function handlePaddleCollision(paddle, direction) {
    const hitsX =
      ball.x < paddle.x + paddleWidth &&
      ball.x + ballSize > paddle.x;
    const hitsY =
      ball.y < paddle.y + paddleHeight &&
      ball.y + ballSize > paddle.y;

    if (!hitsX || !hitsY) return;

    const paddleCenter = paddle.y + paddleHeight / 2;
    const ballCenter = ball.y + ballSize / 2;
    const offset = (ballCenter - paddleCenter) / (paddleHeight / 2);
    ball.dx = direction * Math.min(Math.abs(ball.dx) + 0.35, 9);
    ball.dy = offset * 5.4;
    ball.x = direction > 0 ? paddle.x + paddleWidth : paddle.x - ballSize;
  }

  function afterPoint(direction) {
    updateHud(playerScore >= winningScore || aiScore >= winningScore ? "Game over" : "Spiller");
    if (playerScore >= winningScore || aiScore >= winningScore) {
      isGameOver = true;
      stopLoop();
      draw();
      return;
    }
    resetBall(direction);
  }

  function resetBall(direction) {
    ball = {
      x: pongWidth / 2 - ballSize / 2,
      y: pongHeight / 2 - ballSize / 2,
      dx: direction * 5,
      dy: (Math.random() * 3.5 + 1.5) * (Math.random() > 0.5 ? 1 : -1),
    };
  }

  function updateHud(status) {
    playerScoreEl.textContent = playerScore;
    aiScoreEl.textContent = aiScore;
    statusEl.textContent = status;
  }

  function draw() {
    ctx.fillStyle = "#101820";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
    ctx.setLineDash([10, 12]);
    ctx.beginPath();
    ctx.moveTo(pongWidth / 2, 18);
    ctx.lineTo(pongWidth / 2, pongHeight - 18);
    ctx.stroke();
    ctx.setLineDash([]);

    drawPaddle(player, "#49d49d");
    drawPaddle(ai, "#ffcb47");

    ctx.fillStyle = "#eff6ff";
    ctx.beginPath();
    ctx.roundRect(ball.x, ball.y, ballSize, ballSize, 4);
    ctx.fill();
  }

  function drawPaddle(paddle, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(paddle.x, paddle.y, paddleWidth, paddleHeight, 6);
    ctx.fill();
  }

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function setTouchDirection(action, isPressed) {
    if (action === "up") keys.ArrowUp = isPressed;
    if (action === "down") keys.ArrowDown = isPressed;
    if (isPressed && !animationFrame && !isPaused && !isGameOver) start();
  }

  const keyDownHandler = (event) => {
    if (["ArrowUp", "ArrowDown", "w", "s"].includes(event.key)) {
      event.preventDefault();
      keys[event.key] = true;
      if (!animationFrame && !isPaused && !isGameOver) start();
    }
  };

  const keyUpHandler = (event) => {
    if (["ArrowUp", "ArrowDown", "w", "s"].includes(event.key)) {
      keys[event.key] = false;
    }
  };

  window.addEventListener("keydown", keyDownHandler);
  window.addEventListener("keyup", keyUpHandler);
  startButton.addEventListener("click", start);
  pauseButton.addEventListener("click", pause);
  resetButton.addEventListener("click", reset);
  actionButtons.forEach((button) => {
    button.addEventListener("pointerdown", () => setTouchDirection(button.dataset.action, true));
    button.addEventListener("pointerup", () => setTouchDirection(button.dataset.action, false));
    button.addEventListener("pointerleave", () => setTouchDirection(button.dataset.action, false));
    button.addEventListener("click", () => {
      const direction = button.dataset.action === "up" ? -1 : 1;
      player.y = clamp(player.y + direction * 28, 0, pongHeight - paddleHeight);
      draw();
    });
  });

  reset();

  return () => {
    stopLoop();
    window.removeEventListener("keydown", keyDownHandler);
    window.removeEventListener("keyup", keyUpHandler);
  };
}
