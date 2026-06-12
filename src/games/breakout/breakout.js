const breakoutWidth = 760;
const breakoutHeight = 480;
const paddleHeight = 14;
const ballSize = 11;
const brickGap = 7;
const brickTop = 62;
const brickHeight = 24;
const brickColumns = 12;
const brickLeft = 28;
const brickWidth = (breakoutWidth - brickLeft * 2 - brickGap * (brickColumns - 1)) / brickColumns;

const brickTypes = {
  "1": { hp: 1, score: 50, color: "#35e6a8", accent: "#95ffd8", label: "normal" },
  "2": { hp: 2, score: 120, color: "#61dafb", accent: "#c8f4ff", label: "reinforced" },
  "3": { hp: 3, score: 220, color: "#ffd166", accent: "#fff0b3", label: "armored" },
  x: { hp: 1, score: 180, color: "#ff5a68", accent: "#ffd0d5", explosive: true, label: "blast" },
  m: { hp: Infinity, score: 0, color: "#7f8da3", accent: "#d4dae5", metal: true, label: "metal" },
};

const levels = [
  {
    name: "Soft Launch",
    ballSpeed: 4.8,
    paddleWidth: 128,
    rows: [
      "....1111....",
      "...111111...",
      "..11....11..",
      "...111111...",
    ],
    powerBricks: [
      { row: 1, column: 3, type: "wide" },
      { row: 1, column: 8, type: "slow" },
      { row: 3, column: 3, type: "laser" },
      { row: 3, column: 8, type: "multi" },
    ],
  },
  {
    name: "Twin Rails",
    ballSpeed: 5.1,
    paddleWidth: 120,
    rows: [
      ".111....111.",
      ".1221..1221.",
      "..11x..x11..",
      "...111111...",
      "....1111....",
    ],
    powerBricks: [
      { row: 1, column: 2, type: "multi" },
      { row: 1, column: 9, type: "wide" },
      { row: 3, column: 5, type: "laser" },
    ],
  },
  {
    name: "Signal Grid",
    ballSpeed: 5.45,
    paddleWidth: 114,
    rows: [
      "..22222222..",
      ".21x1111x12.",
      "11..m22m..11",
      ".1122332211.",
      "...111111...",
    ],
    powerBricks: [
      { row: 0, column: 4, type: "slow" },
      { row: 1, column: 3, type: "laser" },
      { row: 3, column: 5, type: "multi" },
    ],
  },
  {
    name: "Core Stack",
    ballSpeed: 5.85,
    paddleWidth: 108,
    rows: [
      "..33333333..",
      ".2x222222x2.",
      "11m11xx11m11",
      ".1123333211.",
      "...111111...",
      "....1mm1....",
    ],
    powerBricks: [
      { row: 1, column: 2, type: "laser" },
      { row: 1, column: 9, type: "wide" },
      { row: 3, column: 4, type: "multi" },
      { row: 4, column: 6, type: "slow" },
    ],
  },
  {
    name: "Final Cache",
    ballSpeed: 6.2,
    paddleWidth: 104,
    rows: [
      ".3x333333x3.",
      "22mm2222mm22",
      ".11x1mm1x11.",
      "..22333322..",
      ".1111111111.",
      "1m1x1111x1m1",
    ],
    powerBricks: [
      { row: 0, column: 1, type: "multi" },
      { row: 2, column: 3, type: "laser" },
      { row: 2, column: 8, type: "slow" },
      { row: 5, column: 3, type: "wide" },
    ],
  },
];

const powerUps = [
  { type: "wide", label: "Wide", symbol: "W", color: "#35e6a8" },
  { type: "laser", label: "Laser", symbol: "L", color: "#ff5a68" },
  { type: "multi", label: "Multi", symbol: "M", color: "#61dafb" },
  { type: "slow", label: "Slow", symbol: "S", color: "#ffd166" },
];

const powerUpByType = Object.fromEntries(powerUps.map((powerUp) => [powerUp.type, powerUp]));

export function mountBreakout(root) {
  root.innerHTML = `
    <div class="breakout-layout">
      <div class="breakout-panel">
        <div class="score-strip breakout-score">
          <span><small>Score</small><strong id="breakout-score">0</strong></span>
          <span><small>Level</small><strong id="breakout-level">1</strong></span>
          <span><small>Liv</small><strong id="breakout-lives">3</strong></span>
        </div>

        <div class="score-strip breakout-status-strip">
          <span><small>Status</small><strong id="breakout-status">Klar</strong></span>
          <span><small>Bonus</small><strong id="breakout-bonus">-</strong></span>
          <span><small>Blokke</small><strong id="breakout-bricks">0</strong></span>
        </div>

        <div class="controls-row">
          <button id="breakout-start" type="button">Start</button>
          <button id="breakout-pause" type="button">Pause</button>
          <button id="breakout-reset" type="button">Nulstil</button>
        </div>

        <div class="breakout-pad" aria-label="Breakout styring">
          <button data-action="left" type="button">←</button>
          <button data-action="fire" type="button">●</button>
          <button data-action="right" type="button">→</button>
        </div>
      </div>

      <div class="breakout-board-wrap">
        <canvas id="breakout-board" width="${breakoutWidth}" height="${breakoutHeight}" tabindex="0" aria-label="Breakout spilleplade"></canvas>
      </div>
    </div>
  `;

  const canvas = root.querySelector("#breakout-board");
  const ctx = canvas.getContext("2d");
  const scoreEl = root.querySelector("#breakout-score");
  const levelEl = root.querySelector("#breakout-level");
  const livesEl = root.querySelector("#breakout-lives");
  const statusEl = root.querySelector("#breakout-status");
  const bonusEl = root.querySelector("#breakout-bonus");
  const bricksEl = root.querySelector("#breakout-bricks");
  const startButton = root.querySelector("#breakout-start");
  const pauseButton = root.querySelector("#breakout-pause");
  const resetButton = root.querySelector("#breakout-reset");
  const actionButtons = root.querySelectorAll("[data-action]");

  let score;
  let lives;
  let levelIndex;
  let paddle;
  let balls;
  let bricks;
  let powerDrops;
  let lasers;
  let particles;
  let popups;
  let hitFlashes;
  let animationFrame = null;
  let isPaused = false;
  let isGameOver = false;
  let isBetweenBalls = true;
  let keys = {};
  let activeEffects;
  let breakableCount = 0;
  let messageTimer = 0;
  let instantBonusLabel = "-";
  let instantBonusUntil = 0;
  let levelClearAt = 0;
  let shakeUntil = 0;
  let shakeStrength = 0;
  let lastFrame = 0;
  let lastLaserAt = 0;
  let audioContext = null;

  function reset() {
    score = 0;
    lives = 3;
    levelIndex = 0;
    isPaused = false;
    isGameOver = false;
    loadLevel();
    stopLoop();
    updateHud("Klar");
    draw();
  }

  function loadLevel() {
    const level = levels[levelIndex];
    paddle = {
      x: breakoutWidth / 2 - level.paddleWidth / 2,
      y: breakoutHeight - 42,
      width: level.paddleWidth,
      baseWidth: level.paddleWidth,
      speed: 7.8,
    };
    balls = [createBall(1)];
    powerDrops = [];
    lasers = [];
    particles = [];
    popups = [];
    hitFlashes = [];
    activeEffects = { wideUntil: 0, laserUntil: 0, slowUntil: 0 };
    instantBonusLabel = "-";
    instantBonusUntil = 0;
    levelClearAt = 0;
    bricks = buildBricks(level);
    breakableCount = countBreakableBricks();
    isBetweenBalls = true;
    updateHud(`Level ${levelIndex + 1}`);
  }

  function buildBricks(level) {
    const built = [];
    const powerMap = new Map(
      (level.powerBricks ?? []).map((powerBrick) => [
        `${powerBrick.row}:${powerBrick.column}`,
        powerUpByType[powerBrick.type],
      ]),
    );

    level.rows.forEach((row, rowIndex) => {
      [...row].forEach((symbol, columnIndex) => {
        const type = brickTypes[symbol];
        if (!type) return;
        built.push({
          ...type,
          maxHp: type.hp,
          x: brickLeft + columnIndex * (brickWidth + brickGap),
          y: brickTop + rowIndex * (brickHeight + brickGap),
          width: brickWidth,
          height: brickHeight,
          powerUp: powerMap.get(`${rowIndex}:${columnIndex}`),
        });
      });
    });
    return built;
  }

  function createBall(direction) {
    const speed = levels[levelIndex].ballSpeed;
    return {
      x: paddle.x + paddle.width / 2 - ballSize / 2,
      y: paddle.y - ballSize - 2,
      dx: direction * speed * 0.74,
      dy: -speed,
      size: ballSize,
      stuck: true,
    };
  }

  function start() {
    if (animationFrame || isGameOver) return;
    canvas.focus();
    isPaused = false;
    updateHud(isBetweenBalls ? "Klar" : "Spiller");
    lastFrame = performance.now();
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

  function loop(timestamp) {
    const delta = Math.min((timestamp - lastFrame) / 16.67, 2);
    lastFrame = timestamp;
    update(delta);
    draw();
    if (!isPaused && !isGameOver) {
      animationFrame = window.requestAnimationFrame(loop);
    }
  }

  function update(delta) {
    const now = performance.now();
    const input = Number(Boolean(keys.ArrowRight || keys.d)) - Number(Boolean(keys.ArrowLeft || keys.a));
    paddle.width = now < activeEffects.wideUntil ? 152 : paddle.baseWidth;
    paddle.x = clamp(paddle.x + input * paddle.speed * delta, 0, breakoutWidth - paddle.width);

    balls.forEach((ball) => {
      if (ball.stuck) {
        ball.x = paddle.x + paddle.width / 2 - ball.size / 2;
        ball.y = paddle.y - ball.size - 2;
      }
    });

    updateBalls(delta, now < activeEffects.slowUntil ? 0.78 : 1);
    updatePowerDrops(delta);
    autoFireLaser(now);
    updateLasers(delta);
    updateEffects(delta);
    checkLevelProgress();
    updateHud(messageTimer > now ? statusEl.textContent : isBetweenBalls ? "Klar" : "Spiller");
  }

  function updateBalls(delta, speedScale) {
    balls.forEach((ball) => {
      if (ball.stuck) return;

      ball.x += ball.dx * delta * speedScale;
      ball.y += ball.dy * delta * speedScale;

      if (ball.x <= 0 || ball.x + ball.size >= breakoutWidth) {
        ball.dx *= -1;
        ball.x = clamp(ball.x, 0, breakoutWidth - ball.size);
        playSound("wall");
      }

      if (ball.y <= 0) {
        ball.dy *= -1;
        ball.y = 0;
        playSound("wall");
      }

      handlePaddleCollision(ball);
      handleBrickCollision(ball);
    });

    balls = balls.filter((ball) => ball.y < breakoutHeight + 28);
    if (balls.length === 0) loseLife();
  }

  function handlePaddleCollision(ball) {
    const hitsX = ball.x < paddle.x + paddle.width && ball.x + ball.size > paddle.x;
    const hitsY = ball.y < paddle.y + paddleHeight && ball.y + ball.size > paddle.y;
    if (!hitsX || !hitsY || ball.dy <= 0) return;

    const paddleCenter = paddle.x + paddle.width / 2;
    const ballCenter = ball.x + ball.size / 2;
    const offset = (ballCenter - paddleCenter) / (paddle.width / 2);
    const speed = Math.min(Math.hypot(ball.dx, ball.dy) + 0.22, 8.7);
    ball.dx = offset * speed * 0.9;
    ball.dy = -Math.sqrt(Math.max(speed * speed - ball.dx * ball.dx, 18));
    ball.y = paddle.y - ball.size - 1;
    addShake(1.4, 80);
    playSound("paddle");
    spawnParticles(ball.x + ball.size / 2, ball.y + ball.size, "#f4f7fb", 5, 2.2);
  }

  function handleBrickCollision(ball) {
    for (const brick of [...bricks]) {
      if (!rectsOverlap(ball, brick)) continue;

      const overlapLeft = ball.x + ball.size - brick.x;
      const overlapRight = brick.x + brick.width - ball.x;
      const overlapTop = ball.y + ball.size - brick.y;
      const overlapBottom = brick.y + brick.height - ball.y;
      const minOverlap = Math.min(overlapLeft, overlapRight, overlapTop, overlapBottom);

      if (minOverlap === overlapLeft || minOverlap === overlapRight) ball.dx *= -1;
      else ball.dy *= -1;

      hitBrick(brick);
      return;
    }
  }

  function hitBrick(brick) {
    if (brick.metal) {
      score += 5;
      addHitFeedback(brick, "#d4dae5", "+5", 1.2);
      showMessage("Metal");
      playSound("metal");
      return;
    }

    brick.hp -= 1;
    score += 10;
    addHitFeedback(brick, brick.color, "+10", 1.5);

    if (brick.hp > 0) {
      showMessage("Cracked");
      playSound("crack");
      return;
    }

    score += brick.score;
    bricks = bricks.filter((candidate) => candidate !== brick);
    breakableCount -= 1;
    addHitFeedback(brick, brick.powerUp?.color ?? brick.color, `+${brick.score}`, brick.explosive ? 3.6 : 2.4);
    playSound(brick.explosive ? "blast" : "break");
    maybeDropPower(brick);
    if (brick.explosive) blastAround(brick);
  }

  function blastAround(origin) {
    const blastRadius = brickWidth * 1.55;
    const targets = new Set(bricks.filter(
      (brick) =>
        !brick.metal &&
        Math.hypot(brick.x - origin.x, brick.y - origin.y) < blastRadius,
    ));
    targets.forEach((brick) => {
      score += brick.score;
      addHitFeedback(brick, "#ff5a68", `+${brick.score}`, 2.8);
      maybeDropPower(brick);
    });
    bricks = bricks.filter((candidate) => !targets.has(candidate));
    breakableCount -= targets.size;
    addShake(7, 220);
    playSound("blast");
    showMessage("Blast");
  }

  function maybeDropPower(brick) {
    if (!brick.powerUp) return;
    dropPower(brick, brick.powerUp);
  }

  function dropPower(brick, power) {
    powerDrops.push({
      ...power,
      x: brick.x + brick.width / 2 - 21,
      y: brick.y + brick.height / 2,
      width: 42,
      height: 22,
      dy: 1.85,
    });
    spawnParticles(brick.x + brick.width / 2, brick.y + brick.height / 2, power.color, 16, 3.2);
    addPopup(power.label, brick.x + brick.width / 2, brick.y - 4, power.color);
    playSound("drop");
  }

  function updatePowerDrops(delta) {
    powerDrops.forEach((drop) => {
      drop.y += drop.dy * delta;
      if (rectsOverlap(drop, { x: paddle.x, y: paddle.y, width: paddle.width, height: paddleHeight })) {
        activatePower(drop.type);
        drop.collected = true;
        spawnParticles(drop.x + drop.width / 2, drop.y + drop.height / 2, drop.color, 22, 4.1);
        addPopup(drop.label, paddle.x + paddle.width / 2, paddle.y - 12, drop.color);
        addShake(3.2, 140);
        playSound("power");
      }
    });
    powerDrops = powerDrops.filter((drop) => !drop.collected && drop.y < breakoutHeight + 22);
  }

  function activatePower(type) {
    const now = performance.now();
    if (type === "wide") {
      activeEffects.wideUntil = now + 14000;
      showMessage("Wide paddle");
    }
    if (type === "laser") {
      activeEffects.laserUntil = now + 12000;
      showMessage("Laser armed");
    }
    if (type === "multi") {
      const activeBalls = balls.filter((ball) => !ball.stuck);
      const source = activeBalls[0] ?? balls[0];
      balls.push(
        { ...source, stuck: false, dx: -Math.abs(source.dx || 4.4), dy: -Math.abs(source.dy || 5.2) },
        { ...source, stuck: false, dx: Math.abs(source.dx || 4.4), dy: -Math.abs(source.dy || 5.2) },
      );
      isBetweenBalls = false;
      instantBonusLabel = "Multi";
      instantBonusUntil = now + 2600;
      showMessage("Multiball");
    }
    if (type === "slow") {
      activeEffects.slowUntil = now + 12000;
      showMessage("Slow motion");
    }
  }

  function fireLaser() {
    const now = performance.now();
    if (now >= activeEffects.laserUntil || now - lastLaserAt < 260) return;
    lastLaserAt = now;
    lasers.push(
      { x: paddle.x + 18, y: paddle.y - 18, width: 4, height: 18, dy: -10 },
      { x: paddle.x + paddle.width - 22, y: paddle.y - 18, width: 4, height: 18, dy: -10 },
    );
    playSound("laser");
  }

  function autoFireLaser(now) {
    if (now >= activeEffects.laserUntil || isBetweenBalls || isPaused || isGameOver) return;
    if (now - lastLaserAt < 640) return;
    fireLaser();
  }

  function updateLasers(delta) {
    lasers.forEach((laser) => {
      laser.y += laser.dy * delta;
      const brick = bricks.find((candidate) => rectsOverlap(laser, candidate));
      if (brick) {
        laser.used = true;
        spawnParticles(laser.x, laser.y, "#ff5a68", 6, 2.6);
        hitBrick(brick);
      }
    });
    lasers = lasers.filter((laser) => !laser.used && laser.y + laser.height > 0);
  }

  function launch() {
    if (!isBetweenBalls) {
      fireLaser();
      return;
    }
    balls.forEach((ball, index) => {
      const speed = levels[levelIndex].ballSpeed;
      ball.stuck = false;
      ball.dx = (index % 2 === 0 ? 1 : -1) * speed * 0.74;
      ball.dy = -speed;
    });
    isBetweenBalls = false;
    playSound("launch");
    start();
  }

  function startOrLaunch() {
    if (isBetweenBalls) {
      launch();
      return;
    }
    start();
  }

  function loseLife() {
    lives -= 1;
    if (lives <= 0) {
      isGameOver = true;
      stopLoop();
      updateHud("Game over");
      draw();
      return;
    }
    balls = [createBall(Math.random() > 0.5 ? 1 : -1)];
    powerDrops = [];
    lasers = [];
    isBetweenBalls = true;
    addShake(6, 230);
    playSound("life");
    showMessage("Nyt forsøg");
  }

  function checkLevelProgress() {
    if (breakableCount > 0) return;
    if (powerDrops.length > 0) {
      showMessage("Catch bonus");
      return;
    }

    const now = performance.now();
    if (!levelClearAt) {
      levelClearAt = now + 1200;
      score += 300;
      addPopup("+300 clear", breakoutWidth / 2, breakoutHeight / 2 - 36, "#ffd166");
      spawnParticles(breakoutWidth / 2, breakoutHeight / 2, "#ffd166", 46, 5.3);
      addShake(5, 260);
      playSound("clear");
      showMessage("Level clear");
      return;
    }

    if (now < levelClearAt) return;

    if (levelIndex === levels.length - 1) {
      isGameOver = true;
      score += lives * 500;
      stopLoop();
      updateHud("Du vandt");
      spawnParticles(breakoutWidth / 2, breakoutHeight / 2, "#35e6a8", 80, 6);
      addShake(8, 420);
      playSound("win");
      draw();
      return;
    }

    levelIndex += 1;
    loadLevel();
    showMessage(levels[levelIndex].name);
  }

  function showMessage(message) {
    messageTimer = performance.now() + 1400;
    statusEl.textContent = message;
  }

  function updateHud(status) {
    scoreEl.textContent = score;
    levelEl.textContent = `${levelIndex + 1}/${levels.length}`;
    livesEl.textContent = lives;
    statusEl.textContent = status;
    bonusEl.textContent = getBonusLabel();
    bricksEl.textContent = breakableCount;
  }

  function countBreakableBricks() {
    return bricks.filter((brick) => !brick.metal).length;
  }

  function getBonusLabel() {
    const now = performance.now();
    const active = [];
    if (now < activeEffects.wideUntil) active.push("Wide");
    if (now < activeEffects.laserUntil) active.push("Laser");
    if (now < activeEffects.slowUntil) active.push("Slow");
    if (now < instantBonusUntil) active.push(instantBonusLabel);
    return active.length ? active.join(" + ") : "-";
  }

  function addHitFeedback(brick, color, text, shake) {
    const centerX = brick.x + brick.width / 2;
    const centerY = brick.y + brick.height / 2;
    hitFlashes.push({ x: brick.x, y: brick.y, width: brick.width, height: brick.height, color, life: 1 });
    spawnParticles(centerX, centerY, color, brick.explosive ? 24 : 10, brick.explosive ? 4.8 : 2.8);
    addPopup(text, centerX, brick.y - 4, color);
    addShake(shake, 120);
  }

  function spawnParticles(x, y, color, count, speed) {
    for (let index = 0; index < count; index += 1) {
      const angle = Math.random() * Math.PI * 2;
      const velocity = (Math.random() * 0.7 + 0.35) * speed;
      particles.push({
        x,
        y,
        dx: Math.cos(angle) * velocity,
        dy: Math.sin(angle) * velocity,
        size: Math.random() * 3 + 2,
        color,
        life: 1,
      });
    }
  }

  function addPopup(text, x, y, color) {
    popups.push({ text, x, y, color, life: 1 });
  }

  function addShake(strength, duration) {
    shakeStrength = Math.max(shakeStrength, strength);
    shakeUntil = Math.max(shakeUntil, performance.now() + duration);
  }

  function updateEffects(delta) {
    particles.forEach((particle) => {
      particle.x += particle.dx * delta;
      particle.y += particle.dy * delta;
      particle.dy += 0.045 * delta;
      particle.life -= 0.035 * delta;
    });
    particles = particles.filter((particle) => particle.life > 0);

    popups.forEach((popup) => {
      popup.y -= 0.55 * delta;
      popup.life -= 0.022 * delta;
    });
    popups = popups.filter((popup) => popup.life > 0);

    hitFlashes.forEach((flash) => {
      flash.life -= 0.08 * delta;
    });
    hitFlashes = hitFlashes.filter((flash) => flash.life > 0);

    if (performance.now() >= shakeUntil) shakeStrength = 0;
  }

  function draw() {
    const now = performance.now();
    const shake = now < shakeUntil ? shakeStrength * ((shakeUntil - now) / 300) : 0;
    const shakeX = shake ? (Math.random() - 0.5) * shake : 0;
    const shakeY = shake ? (Math.random() - 0.5) * shake : 0;

    ctx.save();
    ctx.translate(shakeX, shakeY);
    drawBackground();
    bricks.forEach(drawBrick);
    hitFlashes.forEach(drawHitFlash);
    powerDrops.forEach(drawPowerDrop);
    lasers.forEach(drawLaser);
    drawPaddle();
    balls.forEach(drawBall);
    particles.forEach(drawParticle);
    popups.forEach(drawPopup);
    if (isBetweenBalls && !isGameOver) drawCenterText("Tryk Space eller Start");
    if (levelClearAt && performance.now() < levelClearAt) drawCenterText("Level clear");
    if (isGameOver) drawCenterText(statusEl.textContent === "Du vandt" ? "Du vandt!" : "Game over");
    ctx.restore();
  }

  function drawBackground() {
    const gradient = ctx.createLinearGradient(0, 0, breakoutWidth, breakoutHeight);
    gradient.addColorStop(0, "#0a1018");
    gradient.addColorStop(0.55, "#111b26");
    gradient.addColorStop(1, "#17131f");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, breakoutWidth, breakoutHeight);

    ctx.strokeStyle = "rgba(255,255,255,0.045)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= breakoutWidth; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, breakoutHeight);
      ctx.stroke();
    }
    for (let y = 0; y <= breakoutHeight; y += 28) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(breakoutWidth, y);
      ctx.stroke();
    }

    ctx.fillStyle = "rgba(255,255,255,0.72)";
    ctx.font = "800 13px system-ui, sans-serif";
    ctx.fillText(levels[levelIndex].name.toUpperCase(), 28, 34);
  }

  function drawBrick(brick) {
    ctx.save();
    const gradient = ctx.createLinearGradient(brick.x, brick.y, brick.x, brick.y + brick.height);
    gradient.addColorStop(0, brick.accent);
    gradient.addColorStop(0.18, brick.color);
    gradient.addColorStop(1, shadeBrick(brick.color));

    ctx.shadowColor = brick.powerUp ? brick.powerUp.color : "transparent";
    ctx.shadowBlur = brick.powerUp ? 12 : 0;
    ctx.fillStyle = gradient;
    ctx.globalAlpha = brick.metal ? 0.86 : 1;
    ctx.beginPath();
    ctx.roundRect(brick.x, brick.y, brick.width, brick.height, 6);
    ctx.fill();

    ctx.strokeStyle = brick.metal ? "rgba(255,255,255,0.38)" : "rgba(255,255,255,0.25)";
    ctx.stroke();

    drawBrickDetails(brick);

    if (brick.explosive) {
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.beginPath();
      ctx.arc(brick.x + brick.width / 2, brick.y + brick.height / 2, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    if (brick.powerUp) drawPowerBrickMarker(brick);
    ctx.restore();
  }

  function drawBrickDetails(brick) {
    ctx.save();
    ctx.shadowBlur = 0;

    if (brick.metal) {
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.lineWidth = 1;
      for (let offset = -brick.height; offset < brick.width; offset += 12) {
        ctx.beginPath();
        ctx.moveTo(brick.x + offset, brick.y + brick.height);
        ctx.lineTo(brick.x + offset + brick.height, brick.y);
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(7, 12, 18, 0.36)";
      ctx.fillRect(brick.x + 8, brick.y + brick.height / 2 - 1, brick.width - 16, 2);
      ctx.restore();
      return;
    }

    if (brick.maxHp >= 2) {
      ctx.fillStyle = "rgba(7, 12, 18, 0.24)";
      ctx.fillRect(brick.x + 8, brick.y + 6, brick.width - 16, 3);
      ctx.fillRect(brick.x + 8, brick.y + brick.height - 9, brick.width - 16, 3);
    }

    if (brick.maxHp >= 3) {
      ctx.strokeStyle = "rgba(7, 12, 18, 0.32)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(brick.x + 12, brick.y + brick.height - 5);
      ctx.lineTo(brick.x + brick.width - 12, brick.y + 5);
      ctx.stroke();
    }

    if (brick.hp < brick.maxHp) {
      ctx.fillStyle = "rgba(7, 12, 18, 0.48)";
      ctx.beginPath();
      ctx.roundRect(brick.x + brick.width - 20, brick.y + 5, 12, 14, 4);
      ctx.fill();
      ctx.fillStyle = "#f4f7fb";
      ctx.font = "900 10px system-ui, sans-serif";
      ctx.fillText(String(brick.hp), brick.x + brick.width - 16, brick.y + 16);
    }

    ctx.restore();
  }

  function drawPowerBrickMarker(brick) {
    const centerX = brick.x + brick.width / 2;
    const centerY = brick.y + brick.height / 2;

    ctx.save();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(7, 12, 18, 0.58)";
    ctx.beginPath();
    ctx.roundRect(centerX - 15, centerY - 8, 30, 16, 7);
    ctx.fill();

    ctx.fillStyle = brick.powerUp.color;
    ctx.beginPath();
    ctx.arc(centerX - 7, centerY, 4, 0, Math.PI * 2);
    ctx.arc(centerX + 7, centerY, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#f4f7fb";
    ctx.font = "900 9px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(brick.powerUp.symbol, centerX, centerY + 3);
    ctx.textAlign = "left";
    ctx.restore();
  }

  function shadeBrick(color) {
    const shades = {
      "#35e6a8": "#168864",
      "#61dafb": "#267a94",
      "#ffd166": "#a46c16",
      "#ff5a68": "#9e2633",
      "#7f8da3": "#485262",
    };
    return shades[color] ?? color;
  }

  function drawPaddle() {
    const laserActive = performance.now() < activeEffects.laserUntil;
    ctx.fillStyle = laserActive ? "#ff5a68" : "#35e6a8";
    ctx.shadowColor = laserActive ? "rgba(255, 90, 104, 0.72)" : "rgba(53, 230, 168, 0.42)";
    ctx.shadowBlur = laserActive ? 18 : 8;
    ctx.beginPath();
    ctx.roundRect(paddle.x, paddle.y, paddle.width, paddleHeight, 8);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(255,255,255,0.34)";
    ctx.fillRect(paddle.x + 12, paddle.y + 3, paddle.width - 24, 2);

    if (laserActive) {
      ctx.fillStyle = "#f4f7fb";
      ctx.fillRect(paddle.x + 16, paddle.y - 5, 8, 7);
      ctx.fillRect(paddle.x + paddle.width - 24, paddle.y - 5, 8, 7);
    }
  }

  function drawBall(ball) {
    ctx.fillStyle = "#f4f7fb";
    ctx.beginPath();
    ctx.roundRect(ball.x, ball.y, ball.size, ball.size, 5);
    ctx.fill();
  }

  function drawPowerDrop(drop) {
    ctx.save();
    ctx.shadowColor = drop.color;
    ctx.shadowBlur = 16;
    ctx.fillStyle = drop.color;
    ctx.beginPath();
    ctx.roundRect(drop.x, drop.y, drop.width, drop.height, 7);
    ctx.fill();
    ctx.fillStyle = "#07110d";
    ctx.font = "900 11px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(drop.symbol, drop.x + drop.width / 2, drop.y + 15);
    ctx.textAlign = "left";
    ctx.restore();
  }

  function drawHitFlash(flash) {
    ctx.save();
    ctx.globalAlpha = flash.life * 0.55;
    ctx.strokeStyle = flash.color;
    ctx.lineWidth = 3;
    ctx.shadowColor = flash.color;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.roundRect(flash.x - 2, flash.y - 2, flash.width + 4, flash.height + 4, 7);
    ctx.stroke();
    ctx.restore();
  }

  function drawParticle(particle) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, particle.life);
    ctx.fillStyle = particle.color;
    ctx.shadowColor = particle.color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size * particle.life, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPopup(popup) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, popup.life);
    ctx.fillStyle = popup.color;
    ctx.shadowColor = popup.color;
    ctx.shadowBlur = 10;
    ctx.font = "900 15px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(popup.text, popup.x, popup.y);
    ctx.textAlign = "left";
    ctx.restore();
  }

  function drawLaser(laser) {
    ctx.fillStyle = "#ff5a68";
    ctx.shadowColor = "#ff5a68";
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.roundRect(laser.x, laser.y, laser.width, laser.height, 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  function drawCenterText(text) {
    ctx.fillStyle = "rgba(8, 11, 16, 0.66)";
    ctx.beginPath();
    ctx.roundRect(250, 216, 260, 44, 8);
    ctx.fill();
    ctx.fillStyle = "#f4f7fb";
    ctx.font = "900 18px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(text, breakoutWidth / 2, 244);
    ctx.textAlign = "left";
  }

  function playSound(type) {
    try {
      audioContext ??= new AudioContext();
      if (audioContext.state === "suspended") audioContext.resume();

      const sounds = {
        wall: [220, 0.035, "square", 0.025],
        paddle: [360, 0.05, "triangle", 0.035],
        metal: [160, 0.07, "sawtooth", 0.04],
        crack: [260, 0.055, "square", 0.035],
        break: [520, 0.075, "triangle", 0.045],
        blast: [95, 0.16, "sawtooth", 0.07],
        drop: [680, 0.08, "sine", 0.04],
        power: [820, 0.13, "sine", 0.06],
        laser: [980, 0.045, "square", 0.025],
        launch: [420, 0.09, "triangle", 0.04],
        life: [120, 0.16, "sawtooth", 0.055],
        clear: [720, 0.18, "sine", 0.065],
        win: [880, 0.32, "triangle", 0.07],
      };
      const [frequency, duration, wave, volume] = sounds[type] ?? sounds.wall;
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      const now = audioContext.currentTime;

      oscillator.type = wave;
      oscillator.frequency.setValueAtTime(frequency, now);
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(40, frequency * 0.72), now + duration);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start(now);
      oscillator.stop(now + duration);
    } catch {
      // Audio is a nice-to-have; browser autoplay restrictions should never break gameplay.
    }
  }

  function rectsOverlap(a, b) {
    return a.x < b.x + b.width && a.x + (a.width ?? a.size) > b.x && a.y < b.y + b.height && a.y + (a.height ?? a.size) > b.y;
  }

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function setTouchAction(action, isPressed) {
    if (action === "left") keys.ArrowLeft = isPressed;
    if (action === "right") keys.ArrowRight = isPressed;
    if (action === "fire" && isPressed) launch();
    if (isPressed && !animationFrame && !isPaused && !isGameOver) start();
  }

  const keyDownHandler = (event) => {
    if (["ArrowLeft", "ArrowRight", "a", "d"].includes(event.key)) {
      event.preventDefault();
      keys[event.key] = true;
      if (!animationFrame && !isPaused && !isGameOver) start();
    }
    if (event.key === " " || event.key === "ArrowUp") {
      event.preventDefault();
      launch();
    }
  };

  const keyUpHandler = (event) => {
    if (["ArrowLeft", "ArrowRight", "a", "d"].includes(event.key)) {
      keys[event.key] = false;
    }
  };

  const pointerMoveHandler = (event) => {
    const rect = canvas.getBoundingClientRect();
    const scale = breakoutWidth / rect.width;
    paddle.x = clamp((event.clientX - rect.left) * scale - paddle.width / 2, 0, breakoutWidth - paddle.width);
    if (!animationFrame && !isPaused && !isGameOver) start();
  };

  canvas.addEventListener("pointermove", pointerMoveHandler);
  const pointerDownHandler = () => {
    canvas.focus();
    launch();
  };
  const startClickHandler = () => startOrLaunch();
  const pauseClickHandler = () => pause();
  const resetClickHandler = () => reset();
  const touchHandlers = [];

  canvas.addEventListener("pointerdown", pointerDownHandler);
  window.addEventListener("keydown", keyDownHandler);
  window.addEventListener("keyup", keyUpHandler);
  startButton.addEventListener("click", startClickHandler);
  pauseButton.addEventListener("click", pauseClickHandler);
  resetButton.addEventListener("click", resetClickHandler);
  actionButtons.forEach((button) => {
    const pointerDown = () => setTouchAction(button.dataset.action, true);
    const pointerUp = () => setTouchAction(button.dataset.action, false);
    const pointerLeave = () => setTouchAction(button.dataset.action, false);
    touchHandlers.push({ button, pointerDown, pointerUp, pointerLeave });
    button.addEventListener("pointerdown", pointerDown);
    button.addEventListener("pointerup", pointerUp);
    button.addEventListener("pointerleave", pointerLeave);
  });

  reset();

  return () => {
    stopLoop();
    canvas.removeEventListener("pointermove", pointerMoveHandler);
    canvas.removeEventListener("pointerdown", pointerDownHandler);
    window.removeEventListener("keydown", keyDownHandler);
    window.removeEventListener("keyup", keyUpHandler);
    startButton.removeEventListener("click", startClickHandler);
    pauseButton.removeEventListener("click", pauseClickHandler);
    resetButton.removeEventListener("click", resetClickHandler);
    touchHandlers.forEach(({ button, pointerDown, pointerUp, pointerLeave }) => {
      button.removeEventListener("pointerdown", pointerDown);
      button.removeEventListener("pointerup", pointerUp);
      button.removeEventListener("pointerleave", pointerLeave);
    });
  };
}
