import {
  clamp,
  getComboMultiplier,
  getPaddleBounce,
  rectsOverlap,
  resolveBallBrickCollision,
  sanitizeProgress,
} from "./breakout-core.js";
import { brickTypes, levels, musicPatterns, powerUpByType, powerUps } from "./breakout-content.js";

const breakoutWidth = 760;
const breakoutHeight = 480;
const breakoutStorageKey = "gamedeck.breakout.progress";
const paddleHeight = 14;
const ballSize = 11;
const brickGap = 7;
const brickTop = 62;
const brickHeight = 24;
const brickColumns = 12;
const brickLeft = 28;
const brickWidth = (breakoutWidth - brickLeft * 2 - brickGap * (brickColumns - 1)) / brickColumns;

export function mountBreakout(root) {
  root.innerHTML = `
    <div class="breakout-layout">
      <div class="breakout-panel">
        <div class="score-strip breakout-score">
          <span><small>Score</small><strong id="breakout-score">0</strong></span>
          <span><small>Bedste</small><strong id="breakout-best">0</strong></span>
          <span><small>Liv</small><strong id="breakout-lives">3</strong></span>
        </div>

        <div class="score-strip breakout-status-strip">
          <span><small>Level</small><strong id="breakout-level">1</strong></span>
          <span><small>Combo</small><strong id="breakout-combo">x1</strong></span>
          <span><small>Blokke</small><strong id="breakout-bricks">0</strong></span>
        </div>

        <div class="breakout-effects">
          <span><small>Power</small><strong id="breakout-bonus">-</strong></span>
          <span class="breakout-progress" aria-hidden="true"><i id="breakout-progress"></i></span>
        </div>

        <div class="game-status-label" id="breakout-status" role="status" aria-live="polite">Klar</div>

        <div class="controls-row">
          <button id="breakout-start" type="button">Start</button>
          <button id="breakout-pause" type="button">Pause</button>
          <button id="breakout-reset" type="button">Nulstil</button>
          <button id="breakout-mute" type="button" aria-pressed="false">Lyd til</button>
          <button id="breakout-music" type="button" aria-pressed="false">Musik til</button>
        </div>

        <div class="breakout-pad" aria-label="Breakout styring">
          <button data-action="left" type="button" aria-label="Flyt til venstre">←</button>
          <button data-action="fire" type="button" aria-label="Affyr bold eller laser">●</button>
          <button data-action="right" type="button" aria-label="Flyt til højre">→</button>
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
  const bestEl = root.querySelector("#breakout-best");
  const levelEl = root.querySelector("#breakout-level");
  const livesEl = root.querySelector("#breakout-lives");
  const statusEl = root.querySelector("#breakout-status");
  const comboEl = root.querySelector("#breakout-combo");
  const bonusEl = root.querySelector("#breakout-bonus");
  const bricksEl = root.querySelector("#breakout-bricks");
  const progressEl = root.querySelector("#breakout-progress");
  const startButton = root.querySelector("#breakout-start");
  const pauseButton = root.querySelector("#breakout-pause");
  const resetButton = root.querySelector("#breakout-reset");
  const muteButton = root.querySelector("#breakout-mute");
  const musicButton = root.querySelector("#breakout-music");
  const actionButtons = root.querySelectorAll("[data-action]");

  function configureCanvas() {
    const pixelRatio = clamp(window.devicePixelRatio || 1, 1, 3);
    const targetWidth = Math.round(breakoutWidth * pixelRatio);
    const targetHeight = Math.round(breakoutHeight * pixelRatio);
    if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
      canvas.width = targetWidth;
      canvas.height = targetHeight;
    }
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  }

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
  let isLevelClearing = false;
  let keys = {};
  let activeEffects;
  let breakableCount = 0;
  let breakableStart = 0;
  let messageTimer = 0;
  let instantBonusLabel = "-";
  let instantBonusUntil = 0;
  let levelClearAt = 0;
  let shakeUntil = 0;
  let shakeStrength = 0;
  let lastFrame = 0;
  let lastLaserAt = 0;
  let combo = 0;
  let maxCombo = 0;
  let levelStartLives = 3;
  let levelStartedAt = 0;
  let paddleVelocity = 0;
  let paddleHitUntil = 0;
  let previousPaddleX = 0;
  let nextMusicStepAt = 0;
  let musicStep = 0;
  let frozenAt = performance.now();
  let audioContext = null;
  let masterGain = null;
  let sfxGain = null;
  let musicGain = null;
  let compressor = null;
  let noiseBuffer = null;
  const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const savedProgress = readProgress();
  let bestScore = savedProgress.bestScore;
  let highestLevel = savedProgress.highestLevel;
  let soundEnabled = savedProgress.soundEnabled;
  let musicEnabled = savedProgress.musicEnabled;

  function reset() {
    stopLoop();
    frozenAt = 0;
    score = 0;
    lives = 3;
    levelIndex = 0;
    isPaused = false;
    isGameOver = false;
    isLevelClearing = false;
    combo = 0;
    maxCombo = 0;
    loadLevel();
    frozenAt = performance.now();
    updateAudioButtons();
    updateHud("Klar");
    draw();
  }

  function loadLevel() {
    const level = levels[levelIndex];
    highestLevel = Math.max(highestLevel, levelIndex + 1);
    paddle = {
      x: breakoutWidth / 2 - level.paddleWidth / 2,
      y: breakoutHeight - 42,
      width: level.paddleWidth,
      baseWidth: level.paddleWidth,
      speed: 7.8,
    };
    previousPaddleX = paddle.x;
    paddleVelocity = 0;
    balls = [createBall(1)];
    powerDrops = [];
    lasers = [];
    particles = [];
    popups = [];
    hitFlashes = [];
    activeEffects = {
      wideUntil: 0,
      laserUntil: 0,
      slowUntil: 0,
      stickyUntil: 0,
      fireballUntil: 0,
      shieldUntil: 0,
      fireballHits: 0,
      shieldCharges: 0,
    };
    instantBonusLabel = "-";
    instantBonusUntil = 0;
    levelClearAt = 0;
    isLevelClearing = false;
    bricks = buildBricks(level);
    breakableCount = countBreakableBricks();
    breakableStart = breakableCount;
    levelStartLives = lives;
    levelStartedAt = performance.now();
    combo = 0;
    maxCombo = 0;
    isBetweenBalls = true;
    updateHud(`Level ${levelIndex + 1}`);
    updateControlLabels();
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
          baseX: brickLeft + columnIndex * (brickWidth + brickGap),
          baseY: brickTop + rowIndex * (brickHeight + brickGap),
          phase: rowIndex * 0.7 + columnIndex * 0.42,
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
      stuckOffset: paddle.width / 2 - ballSize / 2,
      trail: [],
    };
  }

  function start() {
    if (animationFrame || isGameOver) return;
    canvas.focus();
    isPaused = false;
    thawGameClock();
    ensureAudio();
    updateHud(isBetweenBalls ? "Klar" : "Spiller");
    updateControlLabels();
    lastFrame = performance.now();
    animationFrame = window.requestAnimationFrame(loop);
  }

  function togglePause() {
    if (isGameOver) return;
    if (isPaused) {
      start();
      return;
    }
    if (!animationFrame) return;
    isPaused = true;
    freezeGameClock();
    stopLoop();
    updateHud("Pause");
    updateControlLabels();
  }

  function stopLoop() {
    if (animationFrame) window.cancelAnimationFrame(animationFrame);
    animationFrame = null;
  }

  function loop(timestamp) {
    const delta = Math.min((timestamp - lastFrame) / 16.67, 2);
    lastFrame = timestamp;
    animationFrame = null;
    update(delta);
    draw();
    if (!isPaused && !isGameOver && (!isBetweenBalls || hasDirectionalInput())) {
      animationFrame = window.requestAnimationFrame(loop);
    } else if (isBetweenBalls) {
      freezeGameClock();
    }
  }

  function update(delta) {
    const now = getGameTime();
    if (isLevelClearing) {
      updateEffects(delta);
      checkLevelProgress();
      updateHud(statusEl.textContent);
      return;
    }
    const input = Number(Boolean(keys.ArrowRight || keys.d)) - Number(Boolean(keys.ArrowLeft || keys.a));
    paddle.width = now < activeEffects.wideUntil ? 152 : paddle.baseWidth;
    paddle.x = clamp(paddle.x + input * paddle.speed * delta, 0, breakoutWidth - paddle.width);
    const measuredVelocity = (paddle.x - previousPaddleX) / Math.max(0.35, delta);
    paddleVelocity = paddleVelocity * 0.55 + measuredVelocity * 0.45;
    previousPaddleX = paddle.x;

    positionStuckBalls();

    if (isBetweenBalls) {
      updateHud(messageTimer > now ? statusEl.textContent : "Klar");
      return;
    }

    updateBricks(now);
    updateBalls(delta, now < activeEffects.slowUntil ? 0.78 : 1);
    if (isGameOver || isBetweenBalls) {
      updateEffects(delta);
      updateHud(statusEl.textContent);
      return;
    }
    updatePowerDrops(delta);
    updateLasers(delta);
    updateEffects(delta);
    checkLevelProgress();
    updateMusic();
    updateHud(messageTimer > now ? statusEl.textContent : isBetweenBalls ? "Klar" : "Spiller");
  }

  function hasDirectionalInput() {
    return Boolean(keys.ArrowLeft || keys.ArrowRight || keys.a || keys.d);
  }

  function startWaitingInputLoop() {
    if (animationFrame || isPaused || isGameOver) return;
    lastFrame = performance.now();
    animationFrame = window.requestAnimationFrame(loop);
  }

  function positionStuckBalls() {
    balls.forEach((ball) => {
      if (!ball.stuck) return;
      ball.x = clamp(
        paddle.x + (ball.stuckOffset ?? paddle.width / 2 - ball.size / 2),
        paddle.x,
        paddle.x + paddle.width - ball.size,
      );
      ball.y = paddle.y - ball.size - 2;
    });
  }

  function nudgeWaitingPaddle(direction) {
    paddle.x = clamp(paddle.x + direction * 13, 0, breakoutWidth - paddle.width);
    previousPaddleX = paddle.x;
    positionStuckBalls();
    updateHud("Klar");
    draw();
  }

  function updateBricks(now) {
    bricks.forEach((brick) => {
      if (!brick.moving) return;
      brick.x = brick.baseX + Math.sin(now * 0.0022 + brick.phase) * 5;
      brick.y = brick.baseY + Math.cos(now * 0.0017 + brick.phase) * 3;
    });
  }

  function updateBalls(delta, speedScale) {
    balls.forEach((ball) => {
      if (ball.stuck) return;

      ball.trail.push({ x: ball.x, y: ball.y });
      if (ball.trail.length > 7) ball.trail.shift();

      const travel = Math.max(Math.abs(ball.dx), Math.abs(ball.dy)) * delta * speedScale;
      const steps = clamp(Math.ceil(travel / (ball.size * 0.42)), 1, 10);
      const stepDelta = delta / steps;

      for (let step = 0; step < steps; step += 1) {
        const previousPosition = { x: ball.x, y: ball.y };
        ball.x += ball.dx * stepDelta * speedScale;
        ball.y += ball.dy * stepDelta * speedScale;

        if (ball.x <= 0 || ball.x + ball.size >= breakoutWidth) {
          ball.dx *= -1;
          ball.x = clamp(ball.x, 0, breakoutWidth - ball.size);
          playSound("wall");
        }

        if (ball.y <= 0) {
          ball.dy = Math.abs(ball.dy);
          ball.y = 0;
          playSound("wall");
        }

        if (
          getGameTime() < activeEffects.shieldUntil &&
          activeEffects.shieldCharges > 0 &&
          ball.dy > 0 &&
          ball.y + ball.size >= breakoutHeight - 13
        ) {
          ball.dy = -Math.abs(ball.dy);
          ball.y = breakoutHeight - 14 - ball.size;
          activeEffects.shieldCharges -= 1;
          if (activeEffects.shieldCharges <= 0) activeEffects.shieldUntil = 0;
          addShake(4, 150);
          spawnParticles(ball.x + ball.size / 2, breakoutHeight - 13, "#7ae7ff", 14, 3.4);
          playSound("shield");
        }

        handlePaddleCollision(ball);
        handleBrickCollision(ball, previousPosition);
        if (ball.stuck || ball.y >= breakoutHeight + 28) break;
      }
    });

    balls = balls.filter((ball) => ball.y < breakoutHeight + 28);
    if (balls.length === 0) loseLife();
  }

  function handlePaddleCollision(ball) {
    const hitsX = ball.x < paddle.x + paddle.width && ball.x + ball.size > paddle.x;
    const hitsY = ball.y < paddle.y + paddleHeight && ball.y + ball.size > paddle.y;
    if (!hitsX || !hitsY || ball.dy <= 0) return;

    const ballCenter = ball.x + ball.size / 2;

    if (getGameTime() < activeEffects.stickyUntil) {
      ball.stuck = true;
      ball.stuckOffset = clamp(ballCenter - paddle.x - ball.size / 2, 0, paddle.width - ball.size);
      ball.y = paddle.y - ball.size - 2;
      isBetweenBalls = balls.every((candidate) => candidate.stuck);
      showMessage("Sticky catch");
      playSound("sticky");
      return;
    }

    const bounce = getPaddleBounce(ball, paddle, paddleVelocity);
    ball.dx = bounce.dx;
    ball.dy = bounce.dy;
    ball.y = paddle.y - ball.size - 1;
    if (combo >= 4) {
      addPopup(`${combo} combo`, paddle.x + paddle.width / 2, paddle.y - 18, "#ffd166");
      playSound("combo");
    }
    combo = 0;
    paddleHitUntil = getGameTime() + 90;
    addShake(1.4, 80);
    playSound("paddle");
    spawnParticles(ball.x + ball.size / 2, ball.y + ball.size, "#f4f7fb", 5, 2.2);
  }

  function handleBrickCollision(ball, previousPosition) {
    for (const brick of [...bricks]) {
      if (!rectsOverlap(ball, brick)) continue;

      const fireballActive = getGameTime() < activeEffects.fireballUntil && !brick.metal;

      if (!fireballActive) {
        const resolution = resolveBallBrickCollision(ball, brick, previousPosition);
        ball.x = resolution.x;
        ball.y = resolution.y;
        if (resolution.axis === "x") ball.dx *= -1;
        else ball.dy *= -1;
      }

      hitBrick(brick, fireballActive);
      if (fireballActive) {
        activeEffects.fireballHits -= 1;
        if (activeEffects.fireballHits <= 0) activeEffects.fireballUntil = 0;
      }
      return;
    }
  }

  function hitBrick(brick, forceDestroy = false) {
    if (brick.metal) {
      addHitFeedback(brick, "#d4dae5", "BLOCK", 1.2);
      showMessage("Metal");
      playSound("metal");
      return;
    }

    brick.hp = forceDestroy ? 0 : brick.hp - 1;
    score += 10;
    addHitFeedback(brick, brick.color, "+10", 1.5);

    if (brick.hp > 0) {
      showMessage("Cracked");
      playSound("crack");
      return;
    }

    combo += 1;
    maxCombo = Math.max(maxCombo, combo);
    const multiplier = getComboMultiplier(combo);
    const breakScore = brick.score * multiplier;
    score += breakScore;
    bricks = bricks.filter((candidate) => candidate !== brick);
    breakableCount -= 1;
    addHitFeedback(
      brick,
      brick.powerUp?.color ?? brick.color,
      `+${breakScore}${multiplier > 1 ? ` x${multiplier}` : ""}`,
      brick.explosive ? 3.6 : 2.4,
    );
    if (combo > 0 && combo % 4 === 0) playSound("combo");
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
      combo += 1;
      maxCombo = Math.max(maxCombo, combo);
      const multiplier = getComboMultiplier(combo);
      const breakScore = brick.score * multiplier;
      score += breakScore;
      addHitFeedback(brick, "#ff5a68", `+${breakScore}`, 2.8);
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
      x: brick.x + brick.width / 2 - 26,
      y: brick.y + brick.height / 2,
      width: 52,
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
    const now = getGameTime();
    if (type === "wide") {
      activeEffects.wideUntil = extendEffect(activeEffects.wideUntil, now, 14000);
      showMessage("Wide paddle");
    }
    if (type === "laser") {
      activeEffects.laserUntil = extendEffect(activeEffects.laserUntil, now, 12000);
      showMessage("Laser armed");
    }
    if (type === "multi") {
      const activeBalls = balls.filter((ball) => !ball.stuck);
      const source = activeBalls[0] ?? balls[0];
      if (!source) return;
      const additions = [
        { ...source, trail: [], stuck: false, dx: -Math.abs(source.dx || 4.4), dy: -Math.abs(source.dy || 5.2) },
        { ...source, trail: [], stuck: false, dx: Math.abs(source.dx || 4.4), dy: -Math.abs(source.dy || 5.2) },
      ].slice(0, Math.max(0, 5 - balls.length));
      balls.push(...additions);
      isBetweenBalls = false;
      instantBonusLabel = "Multi";
      instantBonusUntil = now + 2600;
      showMessage("Multiball");
    }
    if (type === "slow") {
      activeEffects.slowUntil = extendEffect(activeEffects.slowUntil, now, 12000);
      showMessage("Slow motion");
    }
    if (type === "sticky") {
      activeEffects.stickyUntil = extendEffect(activeEffects.stickyUntil, now, 14000);
      showMessage("Sticky paddle");
    }
    if (type === "fireball") {
      activeEffects.fireballUntil = extendEffect(activeEffects.fireballUntil, now, 11000);
      activeEffects.fireballHits = Math.min(10, activeEffects.fireballHits + 6);
      showMessage("Fireball");
    }
    if (type === "shield") {
      activeEffects.shieldUntil = extendEffect(activeEffects.shieldUntil, now, 16000);
      activeEffects.shieldCharges = Math.min(3, activeEffects.shieldCharges + 2);
      showMessage("Shield active");
    }
    if (type === "life") {
      lives = Math.min(9, lives + 1);
      instantBonusLabel = "+1 life";
      instantBonusUntil = now + 2600;
      showMessage("Extra life");
      saveProgress();
    }
  }

  function extendEffect(currentUntil, now, duration) {
    return Math.min(Math.max(currentUntil, now) + duration, now + duration * 1.8);
  }

  function fireLaser() {
    const now = getGameTime();
    if (now >= activeEffects.laserUntil || now - lastLaserAt < 260) return;
    lastLaserAt = now;
    lasers.push(
      { x: paddle.x + 18, y: paddle.y - 18, width: 4, height: 18, dy: -10 },
      { x: paddle.x + paddle.width - 22, y: paddle.y - 18, width: 4, height: 18, dy: -10 },
    );
    playSound("laser");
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
    const stuckBalls = balls.filter((ball) => ball.stuck);
    if (stuckBalls.length === 0) {
      fireLaser();
      return;
    }
    stuckBalls.forEach((ball, index) => {
      const speed = levels[levelIndex].ballSpeed;
      const aim = clamp(
        ((ball.stuckOffset + ball.size / 2) / paddle.width - 0.5) * 1.55 +
          (keys.ArrowRight || keys.d ? 0.16 : 0) -
          (keys.ArrowLeft || keys.a ? 0.16 : 0),
        -0.82,
        0.82,
      );
      ball.stuck = false;
      ball.dx = aim === 0 ? (index % 2 === 0 ? 1 : -1) * speed * 0.18 : aim * speed;
      ball.dy = -Math.sqrt(Math.max(speed * speed - ball.dx * ball.dx, speed * speed * 0.32));
    });
    isBetweenBalls = balls.every((ball) => ball.stuck);
    playSound("launch");
    start();
  }

  function startOrLaunch() {
    if (isGameOver) {
      reset();
      launch();
      return;
    }
    if (balls.some((ball) => ball.stuck)) {
      launch();
      return;
    }
    if (isPaused) {
      start();
      return;
    }
    fireLaser();
    start();
  }

  function loseLife() {
    lives -= 1;
    combo = 0;
    if (lives <= 0) {
      isGameOver = true;
      stopLoop();
      saveProgress();
      updateHud("Game over");
      draw();
      return;
    }
    balls = [createBall(Math.random() > 0.5 ? 1 : -1)];
    powerDrops = [];
    lasers = [];
    isBetweenBalls = true;
    freezeGameClock();
    addShake(6, 230);
    playSound("life");
    showMessage("Nyt forsøg");
  }

  function checkLevelProgress() {
    if (breakableCount > 0) return;

    const now = getGameTime();
    if (!isLevelClearing) {
      isLevelClearing = true;
      levelClearAt = now + 1350;
      const dropBonus = powerDrops.length * 100;
      powerDrops.forEach((drop) => {
        addPopup("+100", drop.x + drop.width / 2, drop.y, drop.color);
      });
      powerDrops = [];
      lasers = [];
      const elapsedSeconds = Math.max(0, (now - levelStartedAt) / 1000);
      const clearBonus =
        300 +
        Math.max(0, Math.round(1200 - elapsedSeconds * 12)) +
        maxCombo * 25 +
        (lives === levelStartLives ? 600 : 0) +
        dropBonus;
      score += clearBonus;
      addPopup(`+${clearBonus} clear`, breakoutWidth / 2, breakoutHeight / 2 - 36, "#ffd166");
      spawnParticles(breakoutWidth / 2, breakoutHeight / 2, "#ffd166", 46, 5.3);
      addShake(5, 260);
      playSound("clear");
      saveProgress();
      showMessage("Level clear");
      return;
    }

    if (now < levelClearAt) return;

    if (levelIndex === levels.length - 1) {
      isGameOver = true;
      score += lives * 500;
      stopLoop();
      saveProgress();
      updateHud("Du vandt");
      spawnParticles(breakoutWidth / 2, breakoutHeight / 2, "#35e6a8", 80, 6);
      addShake(8, 420);
      playSound("win");
      draw();
      return;
    }

    levelIndex += 1;
    loadLevel();
    saveProgress();
    showMessage(levels[levelIndex].name);
  }

  function showMessage(message) {
    messageTimer = getGameTime() + 1400;
    statusEl.textContent = message;
  }

  function updateHud(status) {
    bestScore = Math.max(bestScore, score);
    setText(scoreEl, score);
    setText(bestEl, bestScore);
    setText(levelEl, `${levelIndex + 1}/${levels.length}`);
    setText(livesEl, lives);
    setText(statusEl, status);
    setText(comboEl, `x${getComboMultiplier(combo)} · ${combo}`);
    setText(bonusEl, getBonusLabel());
    setText(bricksEl, breakableCount);
    const progressWidth = `${breakableStart ? ((breakableStart - breakableCount) / breakableStart) * 100 : 100}%`;
    if (progressEl.style.width !== progressWidth) progressEl.style.width = progressWidth;
    if (import.meta.env.DEV) {
      setData(canvas, "balls", balls.length);
      setData(canvas, "paddleX", Math.round(paddle.x));
      setData(canvas, "paddleWidth", Math.round(paddle.width));
      setData(canvas, "fireballHits", activeEffects.fireballHits);
      setData(canvas, "shieldCharges", activeEffects.shieldCharges);
      setData(canvas, "lasers", lasers.length);
      setData(canvas, "levelState", isLevelClearing ? "clearing" : isGameOver ? "ended" : "playing");
    }
    updateControlLabels();
  }

  function setText(element, value) {
    const text = String(value);
    if (element.textContent !== text) element.textContent = text;
  }

  function setData(element, key, value) {
    const text = String(value);
    if (element.dataset[key] !== text) element.dataset[key] = text;
  }

  function updateControlLabels() {
    startButton.textContent = isGameOver ? "Spil igen" : balls?.some((ball) => ball.stuck) ? "Affyr" : "Start";
    pauseButton.textContent = isPaused ? "Fortsæt" : "Pause";
    pauseButton.disabled = isGameOver;
  }

  function readProgress() {
    try {
      return sanitizeProgress(JSON.parse(localStorage.getItem(breakoutStorageKey) ?? "{}"), levels.length);
    } catch {
      return sanitizeProgress();
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem(
        breakoutStorageKey,
        JSON.stringify({
          bestScore: Math.max(bestScore, score),
          highestLevel,
          soundEnabled,
          musicEnabled,
        }),
      );
      window.dispatchEvent(new CustomEvent("gamedeck:progress", { detail: { game: "breakout" } }));
    } catch {
      // Progress should never be allowed to interrupt gameplay.
    }
  }

  function toggleSound() {
    soundEnabled = !soundEnabled;
    updateAudioButtons();
    saveProgress();
    if (soundEnabled) playSound("power");
  }

  function toggleMusic() {
    musicEnabled = !musicEnabled;
    updateAudioButtons();
    saveProgress();
    if (musicEnabled) {
      ensureAudio();
      nextMusicStepAt = 0;
    }
  }

  function updateAudioButtons() {
    muteButton.textContent = soundEnabled ? "Lyd: Til" : "Lyd: Fra";
    muteButton.setAttribute("aria-pressed", String(!soundEnabled));
    musicButton.textContent = musicEnabled ? "Musik: Til" : "Musik: Fra";
    musicButton.setAttribute("aria-pressed", String(!musicEnabled));
  }

  function freezeGameClock() {
    if (!frozenAt) frozenAt = performance.now();
  }

  function getGameTime() {
    return frozenAt || performance.now();
  }

  function thawGameClock() {
    if (!frozenAt) return;
    const duration = performance.now() - frozenAt;
    frozenAt = 0;
    Object.keys(activeEffects ?? {}).forEach((key) => {
      if (key.endsWith("Until") && activeEffects[key] > 0) activeEffects[key] += duration;
    });
    if (messageTimer > 0) messageTimer += duration;
    if (instantBonusUntil > 0) instantBonusUntil += duration;
    if (levelClearAt > 0) levelClearAt += duration;
    if (shakeUntil > 0) shakeUntil += duration;
    if (lastLaserAt > 0) lastLaserAt += duration;
    levelStartedAt += duration;
    nextMusicStepAt = 0;
  }

  function countBreakableBricks() {
    return bricks.filter((brick) => !brick.metal).length;
  }

  function getBonusLabel() {
    const now = getGameTime();
    const active = [];
    const addTimed = (label, until, suffix = "") => {
      if (now < until) active.push(`${label} ${Math.max(1, Math.ceil((until - now) / 1000))}s${suffix}`);
    };
    addTimed("Wide", activeEffects.wideUntil);
    addTimed("Laser", activeEffects.laserUntil);
    addTimed("Slow", activeEffects.slowUntil);
    addTimed("Sticky", activeEffects.stickyUntil);
    addTimed("Fire", activeEffects.fireballUntil, `/${activeEffects.fireballHits}`);
    addTimed("Shield", activeEffects.shieldUntil, `/${activeEffects.shieldCharges}`);
    if (now < instantBonusUntil) active.push(instantBonusLabel);
    return active.length ? active.join(" + ") : "-";
  }

  function addHitFeedback(brick, color, text, shake) {
    const centerX = brick.x + brick.width / 2;
    const centerY = brick.y + brick.height / 2;
    hitFlashes.push({ x: brick.x, y: brick.y, width: brick.width, height: brick.height, color, life: 1 });
    const particleStyle = brick.metal ? "spark" : brick.explosive ? "ember" : brick.maxHp >= 3 ? "shard" : "chip";
    spawnParticles(
      centerX,
      centerY,
      color,
      brick.explosive ? 24 : 10,
      brick.explosive ? 4.8 : 2.8,
      particleStyle,
    );
    addPopup(text, centerX, brick.y - 4, color);
    addShake(shake, 120);
  }

  function spawnParticles(x, y, color, count, speed, style = "orb") {
    const available = Math.max(0, 420 - particles.length);
    for (let index = 0; index < Math.min(count, available); index += 1) {
      const angle = Math.random() * Math.PI * 2;
      const velocity = (Math.random() * 0.7 + 0.35) * speed;
      particles.push({
        x,
        y,
        dx: Math.cos(angle) * velocity,
        dy: Math.sin(angle) * velocity,
        size: Math.random() * 3 + 2,
        color,
        style,
        rotation: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 0.24,
        life: 1,
      });
    }
  }

  function addPopup(text, x, y, color) {
    popups.push({ text, x, y, color, life: 1 });
  }

  function addShake(strength, duration) {
    if (prefersReducedMotion) return;
    shakeStrength = Math.max(shakeStrength, strength);
    shakeUntil = Math.max(shakeUntil, getGameTime() + duration);
  }

  function updateEffects(delta) {
    particles.forEach((particle) => {
      particle.x += particle.dx * delta;
      particle.y += particle.dy * delta;
      particle.dy += 0.045 * delta;
      particle.rotation += particle.spin * delta;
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

    if (getGameTime() >= shakeUntil) shakeStrength = 0;
  }

  function draw() {
    const visualNow = performance.now();
    const now = getGameTime();
    const shake = now < shakeUntil ? shakeStrength * ((shakeUntil - now) / 300) : 0;
    const shakeX = shake ? (Math.random() - 0.5) * shake : 0;
    const shakeY = shake ? (Math.random() - 0.5) * shake : 0;

    ctx.save();
    ctx.translate(shakeX, shakeY);
    drawBackground(visualNow);
    drawArenaEffects(now);
    bricks.forEach(drawBrick);
    hitFlashes.forEach(drawHitFlash);
    powerDrops.forEach(drawPowerDrop);
    lasers.forEach(drawLaser);
    drawShield();
    drawPaddle();
    balls.forEach(drawBall);
    particles.forEach(drawParticle);
    popups.forEach(drawPopup);
    if (isBetweenBalls && !isGameOver) {
      drawCenterText(levels[levelIndex].name, `${levels[levelIndex].tagline} · Tryk Space`);
    }
    if (levelClearAt && now < levelClearAt) drawCenterText("Level clear", "Bonus secured");
    if (isGameOver) {
      drawCenterText(
        statusEl.textContent === "Du vandt" ? "Cache cleared" : "Game over",
        "Tryk Start for et nyt spil",
      );
    }
    ctx.restore();
  }

  function drawBackground(now) {
    const palette = levels[levelIndex].palette;
    const gradient = ctx.createLinearGradient(0, 0, breakoutWidth, breakoutHeight);
    gradient.addColorStop(0, palette[0]);
    gradient.addColorStop(0.55, palette[1]);
    gradient.addColorStop(1, palette[2]);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, breakoutWidth, breakoutHeight);

    const pulse = prefersReducedMotion ? 0.08 : 0.08 + Math.sin(now * 0.0012) * 0.025;
    const glow = ctx.createRadialGradient(
      breakoutWidth * 0.5,
      breakoutHeight * 0.2,
      10,
      breakoutWidth * 0.5,
      breakoutHeight * 0.2,
      breakoutWidth * 0.62,
    );
    glow.addColorStop(0, `rgba(97, 218, 251, ${pulse})`);
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, breakoutWidth, breakoutHeight);

    drawLevelMotif(now);

    ctx.strokeStyle = "rgba(255,255,255,0.045)";
    ctx.lineWidth = 1;
    const gridOffset = prefersReducedMotion ? 0 : (now * 0.008) % 28;
    for (let x = -28 + gridOffset; x <= breakoutWidth; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, breakoutHeight);
      ctx.stroke();
    }
    for (let y = -28 + gridOffset; y <= breakoutHeight; y += 28) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(breakoutWidth, y);
      ctx.stroke();
    }

    ctx.fillStyle = "rgba(255,255,255,0.72)";
    ctx.font = "800 13px system-ui, sans-serif";
    ctx.fillText(levels[levelIndex].name.toUpperCase(), 28, 34);

    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.fillRect(28, 44, breakoutWidth - 56, 2);
    ctx.fillStyle = "#35e6a8";
    ctx.fillRect(28, 44, (breakoutWidth - 56) * (1 - breakableCount / Math.max(1, breakableStart)), 2);

    const vignette = ctx.createRadialGradient(
      breakoutWidth / 2,
      breakoutHeight / 2,
      breakoutHeight * 0.28,
      breakoutWidth / 2,
      breakoutHeight / 2,
      breakoutWidth * 0.68,
    );
    vignette.addColorStop(0, "rgba(0,0,0,0)");
    vignette.addColorStop(1, "rgba(0,0,0,0.42)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, breakoutWidth, breakoutHeight);
  }

  function drawLevelMotif(now) {
    const motion = prefersReducedMotion ? 0 : now * 0.012;
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.055)";
    ctx.fillStyle = "rgba(255,255,255,0.025)";
    ctx.lineWidth = 2;

    if (levelIndex % 4 === 0) {
      for (let radius = 80; radius <= 320; radius += 70) {
        ctx.beginPath();
        ctx.arc(breakoutWidth / 2, 240, radius + Math.sin(motion * 0.02) * 4, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (levelIndex % 4 === 1) {
      for (let x = 86; x < breakoutWidth; x += 146) {
        ctx.fillRect(x + Math.sin(motion * 0.015) * 8, 0, 26, breakoutHeight);
      }
    } else if (levelIndex % 4 === 2) {
      for (let offset = -breakoutHeight; offset < breakoutWidth; offset += 92) {
        ctx.beginPath();
        ctx.moveTo(offset + (motion % 92), breakoutHeight);
        ctx.lineTo(offset + breakoutHeight + (motion % 92), 0);
        ctx.stroke();
      }
    } else {
      const coreX = breakoutWidth / 2;
      const coreY = 238;
      for (let side = 0; side < 6; side += 1) {
        const angle = (Math.PI * 2 * side) / 6 + motion * 0.002;
        ctx.beginPath();
        ctx.moveTo(coreX, coreY);
        ctx.lineTo(coreX + Math.cos(angle) * 360, coreY + Math.sin(angle) * 360);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawArenaEffects(now) {
    const active = [
      ["W", "#35e6a8", activeEffects.wideUntil, ""],
      ["L", "#ff5a68", activeEffects.laserUntil, ""],
      ["S", "#ffd166", activeEffects.slowUntil, ""],
      ["G", "#c98cff", activeEffects.stickyUntil, ""],
      ["F", "#ff8a3d", activeEffects.fireballUntil, activeEffects.fireballHits],
      ["B", "#7ae7ff", activeEffects.shieldUntil, activeEffects.shieldCharges],
    ].filter(([, , until]) => now < until);

    active.forEach(([symbol, color, until, charges], index) => {
      const x = breakoutWidth - 30 - index * 32;
      const seconds = Math.max(1, Math.ceil((until - now) / 1000));
      ctx.save();
      ctx.fillStyle = "rgba(5,10,15,0.72)";
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x - 12, 18, 25, 25, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.font = "900 10px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(symbol, x, 29);
      ctx.fillStyle = "rgba(244,247,251,0.78)";
      ctx.font = "800 7px system-ui, sans-serif";
      ctx.fillText(charges || seconds, x, 39);
      ctx.restore();
    });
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
      ctx.strokeStyle = "rgba(255,255,255,0.88)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(brick.x + brick.width / 2, brick.y + brick.height / 2, 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(brick.x + brick.width / 2 - 9, brick.y + brick.height / 2);
      ctx.lineTo(brick.x + brick.width / 2 + 9, brick.y + brick.height / 2);
      ctx.moveTo(brick.x + brick.width / 2, brick.y + brick.height / 2 - 8);
      ctx.lineTo(brick.x + brick.width / 2, brick.y + brick.height / 2 + 8);
      ctx.stroke();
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
      ctx.fillStyle = "rgba(255,255,255,0.62)";
      ctx.beginPath();
      ctx.arc(brick.x + 8, brick.y + 7, 1.8, 0, Math.PI * 2);
      ctx.arc(brick.x + brick.width - 8, brick.y + brick.height - 7, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (brick.moving) {
      ctx.strokeStyle = "rgba(255,255,255,0.72)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(brick.x + 12, brick.y + brick.height / 2);
      ctx.lineTo(brick.x + 20, brick.y + 7);
      ctx.lineTo(brick.x + 20, brick.y + brick.height - 7);
      ctx.moveTo(brick.x + brick.width - 12, brick.y + brick.height / 2);
      ctx.lineTo(brick.x + brick.width - 20, brick.y + 7);
      ctx.lineTo(brick.x + brick.width - 20, brick.y + brick.height - 7);
      ctx.stroke();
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
      ctx.strokeStyle = "rgba(7, 12, 18, 0.62)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(brick.x + brick.width * 0.62, brick.y + 3);
      ctx.lineTo(brick.x + brick.width * 0.5, brick.y + brick.height * 0.48);
      ctx.lineTo(brick.x + brick.width * 0.68, brick.y + brick.height - 3);
      if (brick.hp === 1 && brick.maxHp >= 3) {
        ctx.moveTo(brick.x + brick.width * 0.5, brick.y + brick.height * 0.48);
        ctx.lineTo(brick.x + brick.width * 0.32, brick.y + brick.height - 4);
      }
      ctx.stroke();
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
      "#c98cff": "#70469a",
    };
    return shades[color] ?? color;
  }

  function drawPaddle() {
    const now = getGameTime();
    const laserActive = now < activeEffects.laserUntil;
    const stickyActive = now < activeEffects.stickyUntil;
    const paddleColor = laserActive ? "#ff5a68" : stickyActive ? "#c98cff" : "#35e6a8";
    const recoil = now < paddleHitUntil ? Math.max(0, (paddleHitUntil - now) / 90) : 0;
    const renderY = paddle.y + recoil * 2;
    const renderHeight = paddleHeight - recoil * 3;
    ctx.fillStyle = paddleColor;
    ctx.shadowColor = paddleColor;
    ctx.shadowBlur = laserActive || stickyActive ? 18 : 8;
    ctx.beginPath();
    ctx.roundRect(paddle.x, renderY, paddle.width, renderHeight, 8);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(255,255,255,0.34)";
    ctx.fillRect(paddle.x + 12, renderY + 3, paddle.width - 24, 2);

    if (laserActive) {
      ctx.fillStyle = "#f4f7fb";
      ctx.fillRect(paddle.x + 16, renderY - 5, 8, 7);
      ctx.fillRect(paddle.x + paddle.width - 24, renderY - 5, 8, 7);
    }

    if (stickyActive) {
      ctx.fillStyle = "rgba(255,255,255,0.82)";
      for (let x = paddle.x + 14; x < paddle.x + paddle.width - 10; x += 18) {
        ctx.beginPath();
        ctx.arc(x, renderY + renderHeight / 2, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawBall(ball) {
    const fireballActive = getGameTime() < activeEffects.fireballUntil;
    ctx.save();
    ball.trail.forEach((point, index) => {
      const life = (index + 1) / ball.trail.length;
      ctx.globalAlpha = life * (fireballActive ? 0.34 : 0.16);
      ctx.fillStyle = fireballActive ? "#ff8a3d" : "#9defff";
      ctx.beginPath();
      ctx.arc(
        point.x + ball.size / 2,
        point.y + ball.size / 2,
        Math.max(1, ball.size * 0.38 * life),
        0,
        Math.PI * 2,
      );
      ctx.fill();
    });
    ctx.globalAlpha = 1;
    if (fireballActive && !ball.stuck) {
      const gradient = ctx.createLinearGradient(ball.x - ball.dx * 3, ball.y - ball.dy * 3, ball.x, ball.y);
      gradient.addColorStop(0, "rgba(255,90,50,0)");
      gradient.addColorStop(1, "rgba(255,138,61,0.72)");
      ctx.strokeStyle = gradient;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(ball.x - ball.dx * 3, ball.y - ball.dy * 3);
      ctx.lineTo(ball.x + ball.size / 2, ball.y + ball.size / 2);
      ctx.stroke();
      ctx.shadowColor = "#ff8a3d";
      ctx.shadowBlur = 18;
    }
    ctx.fillStyle = fireballActive ? "#fff1c7" : "#f4f7fb";
    ctx.beginPath();
    ctx.roundRect(ball.x, ball.y, ball.size, ball.size, 5);
    ctx.fill();
    ctx.restore();
  }

  function drawShield() {
    if (getGameTime() >= activeEffects.shieldUntil) return;
    ctx.save();
    ctx.strokeStyle = "#7ae7ff";
    ctx.shadowColor = "#7ae7ff";
    ctx.shadowBlur = 18;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(34, breakoutHeight - 12);
    ctx.lineTo(breakoutWidth - 34, breakoutHeight - 12);
    ctx.stroke();
    ctx.restore();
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
    ctx.strokeStyle = particle.color;
    ctx.shadowColor = particle.color;
    ctx.shadowBlur = 8;
    ctx.translate(particle.x, particle.y);
    ctx.rotate(particle.rotation);
    if (particle.style === "spark") {
      ctx.lineWidth = Math.max(1, particle.life * 1.7);
      ctx.beginPath();
      ctx.moveTo(-particle.size * 1.8, 0);
      ctx.lineTo(particle.size * 1.8, 0);
      ctx.stroke();
    } else if (particle.style === "shard" || particle.style === "chip") {
      const scale = particle.style === "shard" ? 1.5 : 1;
      ctx.fillRect(
        -particle.size * scale,
        -particle.size * 0.45,
        particle.size * scale * 2 * particle.life,
        particle.size * 0.9,
      );
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, particle.size * particle.life, 0, Math.PI * 2);
      ctx.fill();
    }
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

  function drawCenterText(text, subtitle = "") {
    ctx.fillStyle = "rgba(8, 11, 16, 0.66)";
    ctx.beginPath();
    ctx.roundRect(220, 202, 320, subtitle ? 72 : 48, 8);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.stroke();
    ctx.fillStyle = "#f4f7fb";
    ctx.font = "900 20px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(text, breakoutWidth / 2, subtitle ? 232 : 233);
    if (subtitle) {
      ctx.fillStyle = "rgba(244,247,251,0.7)";
      ctx.font = "700 12px system-ui, sans-serif";
      ctx.fillText(subtitle, breakoutWidth / 2, 254);
    }
    ctx.textAlign = "left";
  }

  function ensureAudio() {
    if ((!soundEnabled && !musicEnabled) || audioContext) {
      if (audioContext?.state === "suspended") audioContext.resume().catch(() => {});
      return audioContext;
    }
    try {
      const AudioContextClass = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContextClass) return null;
      audioContext = new AudioContextClass();
      compressor = audioContext.createDynamicsCompressor();
      compressor.threshold.value = -18;
      compressor.knee.value = 16;
      compressor.ratio.value = 8;
      masterGain = audioContext.createGain();
      masterGain.gain.value = 0.72;
      sfxGain = audioContext.createGain();
      sfxGain.gain.value = 0.62;
      musicGain = audioContext.createGain();
      musicGain.gain.value = 0.1;
      sfxGain.connect(masterGain);
      musicGain.connect(masterGain);
      masterGain.connect(compressor);
      compressor.connect(audioContext.destination);

      noiseBuffer = audioContext.createBuffer(1, Math.floor(audioContext.sampleRate * 0.35), audioContext.sampleRate);
      const noiseData = noiseBuffer.getChannelData(0);
      for (let index = 0; index < noiseData.length; index += 1) {
        noiseData[index] = Math.random() * 2 - 1;
      }
      return audioContext;
    } catch {
      return null;
    }
  }

  function playTone(
    frequency,
    duration,
    type = "triangle",
    volume = 0.04,
    delay = 0,
    destination = sfxGain,
    endRatio = 0.76,
  ) {
    if (!audioContext || !destination) return;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const startAt = audioContext.currentTime + delay;
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, startAt);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(45, frequency * endRatio), startAt + duration);
    gain.gain.setValueAtTime(0.001, startAt);
    gain.gain.exponentialRampToValueAtTime(volume, startAt + Math.min(0.012, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.001, startAt + duration);
    oscillator.connect(gain);
    gain.connect(destination);
    oscillator.start(startAt);
    oscillator.stop(startAt + duration + 0.02);
  }

  function playNoise(duration = 0.12, volume = 0.035, cutoff = 900) {
    if (!audioContext || !noiseBuffer || !sfxGain) return;
    const source = audioContext.createBufferSource();
    const filter = audioContext.createBiquadFilter();
    const gain = audioContext.createGain();
    const now = audioContext.currentTime;
    source.buffer = noiseBuffer;
    filter.type = "lowpass";
    filter.frequency.value = cutoff;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(sfxGain);
    source.start(now);
    source.stop(now + duration);
  }

  function playSound(type) {
    if (!soundEnabled || !ensureAudio()) return;
    const sounds = {
      wall: () => playTone(230, 0.035, "square", 0.018),
      paddle: () => {
        playTone(330, 0.055, "triangle", 0.035);
        playTone(520, 0.045, "sine", 0.018, 0.012);
      },
      metal: () => {
        playTone(145, 0.09, "square", 0.035);
        playNoise(0.055, 0.02, 2400);
      },
      crack: () => {
        playTone(250, 0.065, "square", 0.032);
        playNoise(0.05, 0.018, 1400);
      },
      break: () => {
        playTone(540, 0.075, "triangle", 0.04);
        playTone(760, 0.05, "sine", 0.018, 0.02);
      },
      blast: () => {
        playTone(105, 0.2, "sawtooth", 0.055);
        playNoise(0.18, 0.05, 650);
      },
      drop: () => playTone(680, 0.11, "sine", 0.035, 0, sfxGain, 1.22),
      power: () => {
        playTone(620, 0.12, "sine", 0.045, 0, sfxGain, 1.16);
        playTone(930, 0.15, "triangle", 0.04, 0.07, sfxGain, 1.08);
      },
      laser: () => playTone(1040, 0.055, "square", 0.022),
      launch: () => {
        playTone(380, 0.1, "triangle", 0.035);
        playTone(580, 0.09, "sine", 0.024, 0.05);
      },
      life: () => {
        playTone(180, 0.2, "sawtooth", 0.05);
        playNoise(0.12, 0.025, 500);
      },
      clear: () => [523, 659, 784].forEach((note, index) => playTone(note, 0.2, "sine", 0.04, index * 0.09)),
      win: () => [523, 659, 784, 1047].forEach((note, index) => playTone(note, 0.3, "triangle", 0.045, index * 0.1)),
      sticky: () => playTone(290, 0.13, "sine", 0.04, 0, sfxGain, 0.56),
      shield: () => {
        playTone(470, 0.14, "triangle", 0.04, 0, sfxGain, 1.06);
        playTone(940, 0.12, "sine", 0.025, 0.025, sfxGain, 0.92);
      },
      combo: () => {
        const multiplier = getComboMultiplier(combo);
        playTone(520 + multiplier * 90, 0.1, "triangle", 0.042);
        playTone(780 + multiplier * 110, 0.11, "sine", 0.024, 0.045);
      },
    };
    (sounds[type] ?? sounds.wall)();
  }

  function updateMusic() {
    if (!musicEnabled || isPaused || isGameOver || isBetweenBalls || !ensureAudio() || !musicGain) return;
    const now = audioContext.currentTime;
    if (!nextMusicStepAt || nextMusicStepAt < now - 0.5) nextMusicStepAt = now + 0.02;
    if (now + 0.04 < nextMusicStepAt) return;

    const roots = [110, 123.47, 130.81, 146.83, 164.81];
    const pattern = musicPatterns[levelIndex];
    const root = roots[levelIndex % roots.length];
    const semitone = pattern[musicStep % pattern.length];
    const frequency = root * 2 ** (semitone / 12);
    playTone(frequency, 0.16, "triangle", 0.12, Math.max(0, nextMusicStepAt - now), musicGain);
    if (musicStep % 4 === 2) {
      playTone(frequency * 2, 0.08, "sine", 0.045, Math.max(0, nextMusicStepAt - now), musicGain);
    }
    const interval = Math.max(0.17, 0.285 - levelIndex * 0.009 - getComboMultiplier(combo) * 0.008);
    nextMusicStepAt += interval;
    musicStep += 1;
  }

  function setTouchAction(action, isPressed) {
    if (action === "left") keys.ArrowLeft = isPressed;
    if (action === "right") keys.ArrowRight = isPressed;
    if (action === "fire" && isPressed) startOrLaunch();
    if (isPressed && action !== "fire" && !animationFrame && !isPaused && !isGameOver) {
      if (balls.every((ball) => ball.stuck)) {
        nudgeWaitingPaddle(action === "left" ? -1 : 1);
        startWaitingInputLoop();
      }
      else start();
    }
  }

  const keyDownHandler = (event) => {
    if (
      event.target instanceof Element &&
      event.target !== canvas &&
      event.target.closest("button, a, input, select, textarea")
    ) {
      return;
    }
    if (import.meta.env.DEV && /^[1-8]$/.test(event.key) && !event.repeat) {
      event.preventDefault();
      activatePower(powerUps[Number(event.key) - 1].type);
      updateHud(`QA: ${powerUps[Number(event.key) - 1].label}`);
      draw();
      return;
    }
    if (["ArrowLeft", "ArrowRight", "a", "d"].includes(event.key)) {
      event.preventDefault();
      keys[event.key] = true;
      if (!animationFrame && !isPaused && !isGameOver) {
        if (balls.every((ball) => ball.stuck)) {
          nudgeWaitingPaddle(event.key === "ArrowLeft" || event.key === "a" ? -1 : 1);
          startWaitingInputLoop();
        }
        else start();
      }
    }
    if (event.key === " " || event.key === "ArrowUp") {
      event.preventDefault();
      startOrLaunch();
    }
    if (event.key.toLowerCase() === "p" && !event.repeat) {
      event.preventDefault();
      togglePause();
    }
    if (event.key.toLowerCase() === "r" && !event.repeat) {
      event.preventDefault();
      reset();
    }
    if (event.key.toLowerCase() === "m" && !event.repeat) {
      event.preventDefault();
      toggleSound();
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
    if (balls.every((ball) => ball.stuck)) {
      positionStuckBalls();
      updateHud("Klar");
      draw();
    }
  };

  canvas.addEventListener("pointermove", pointerMoveHandler);
  const pointerDownHandler = () => {
    canvas.focus();
    startOrLaunch();
  };
  const startClickHandler = () => startOrLaunch();
  const pauseClickHandler = () => togglePause();
  const resetClickHandler = () => {
    reset();
    canvas.focus();
  };
  const muteClickHandler = () => toggleSound();
  const musicClickHandler = () => toggleMusic();
  const visibilityHandler = () => {
    keys = {};
    if (document.hidden && animationFrame && !isPaused) togglePause();
  };
  const blurHandler = () => {
    keys = {};
    if (animationFrame && !isPaused && !isGameOver) togglePause();
  };
  const beforeNavigationHandler = () => saveProgress();
  const pageHideHandler = () => saveProgress();
  const resizeHandler = () => {
    configureCanvas();
    draw();
  };
  const touchHandlers = [];

  canvas.addEventListener("pointerdown", pointerDownHandler);
  window.addEventListener("keydown", keyDownHandler);
  window.addEventListener("keyup", keyUpHandler);
  startButton.addEventListener("click", startClickHandler);
  pauseButton.addEventListener("click", pauseClickHandler);
  resetButton.addEventListener("click", resetClickHandler);
  muteButton.addEventListener("click", muteClickHandler);
  musicButton.addEventListener("click", musicClickHandler);
  document.addEventListener("visibilitychange", visibilityHandler);
  window.addEventListener("blur", blurHandler);
  window.addEventListener("gamedeck:before-navigation", beforeNavigationHandler);
  window.addEventListener("pagehide", pageHideHandler);
  window.addEventListener("resize", resizeHandler);
  actionButtons.forEach((button) => {
    const pointerDown = () => setTouchAction(button.dataset.action, true);
    const pointerUp = () => setTouchAction(button.dataset.action, false);
    const pointerLeave = () => setTouchAction(button.dataset.action, false);
    const pointerCancel = () => setTouchAction(button.dataset.action, false);
    touchHandlers.push({ button, pointerDown, pointerUp, pointerLeave, pointerCancel });
    button.addEventListener("pointerdown", pointerDown);
    button.addEventListener("pointerup", pointerUp);
    button.addEventListener("pointerleave", pointerLeave);
    button.addEventListener("pointercancel", pointerCancel);
  });

  configureCanvas();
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
    muteButton.removeEventListener("click", muteClickHandler);
    musicButton.removeEventListener("click", musicClickHandler);
    document.removeEventListener("visibilitychange", visibilityHandler);
    window.removeEventListener("blur", blurHandler);
    window.removeEventListener("gamedeck:before-navigation", beforeNavigationHandler);
    window.removeEventListener("pagehide", pageHideHandler);
    window.removeEventListener("resize", resizeHandler);
    touchHandlers.forEach(({ button, pointerDown, pointerUp, pointerLeave, pointerCancel }) => {
      button.removeEventListener("pointerdown", pointerDown);
      button.removeEventListener("pointerup", pointerUp);
      button.removeEventListener("pointerleave", pointerLeave);
      button.removeEventListener("pointercancel", pointerCancel);
    });
    saveProgress();
    audioContext?.close().catch(() => {});
  };
}
