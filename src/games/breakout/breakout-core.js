export function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

export function rectsOverlap(a, b) {
  const aWidth = a.width ?? a.size;
  const aHeight = a.height ?? a.size;
  return (
    a.x < b.x + b.width &&
    a.x + aWidth > b.x &&
    a.y < b.y + b.height &&
    a.y + aHeight > b.y
  );
}

export function getPaddleBounce(ball, paddle, paddleVelocity = 0) {
  const speed = Math.min(Math.hypot(ball.dx, ball.dy) + 0.22, 9.2);
  const paddleCenter = paddle.x + paddle.width / 2;
  const ballCenter = ball.x + ball.size / 2;
  const impact = clamp((ballCenter - paddleCenter) / (paddle.width / 2), -1, 1);
  const influencedX = impact * speed * 0.88 + paddleVelocity * 0.16;
  const maxX = speed * 0.9;
  const dx = clamp(influencedX, -maxX, maxX);
  const dy = -Math.sqrt(Math.max(speed * speed - dx * dx, 20));
  return { dx, dy, impact, speed };
}

export function resolveBallBrickCollision(ball, brick, previous = ball) {
  const previousRight = previous.x + ball.size;
  const previousBottom = previous.y + ball.size;
  const brickRight = brick.x + brick.width;
  const brickBottom = brick.y + brick.height;

  if (previousBottom <= brick.y && ball.dy > 0) {
    return { axis: "y", x: ball.x, y: brick.y - ball.size - 0.01 };
  }
  if (previous.y >= brickBottom && ball.dy < 0) {
    return { axis: "y", x: ball.x, y: brickBottom + 0.01 };
  }
  if (previousRight <= brick.x && ball.dx > 0) {
    return { axis: "x", x: brick.x - ball.size - 0.01, y: ball.y };
  }
  if (previous.x >= brickRight && ball.dx < 0) {
    return { axis: "x", x: brickRight + 0.01, y: ball.y };
  }

  const overlapLeft = ball.x + ball.size - brick.x;
  const overlapRight = brick.x + brick.width - ball.x;
  const overlapTop = ball.y + ball.size - brick.y;
  const overlapBottom = brick.y + brick.height - ball.y;
  const minimum = Math.min(overlapLeft, overlapRight, overlapTop, overlapBottom);

  if (minimum === overlapLeft) {
    return { axis: "x", x: brick.x - ball.size - 0.01, y: ball.y };
  }
  if (minimum === overlapRight) {
    return { axis: "x", x: brick.x + brick.width + 0.01, y: ball.y };
  }
  if (minimum === overlapTop) {
    return { axis: "y", x: ball.x, y: brick.y - ball.size - 0.01 };
  }
  return { axis: "y", x: ball.x, y: brick.y + brick.height + 0.01 };
}

export function getComboMultiplier(combo) {
  return Math.min(5, 1 + Math.floor(Math.max(0, combo) / 4));
}

export function sanitizeProgress(value = {}, maxLevel = Number.MAX_SAFE_INTEGER) {
  const parsedScore = Number(value.bestScore);
  const parsedLevel = Number(value.highestLevel);
  return {
    bestScore: Number.isFinite(parsedScore) ? Math.max(0, Math.floor(parsedScore)) : 0,
    highestLevel: Number.isFinite(parsedLevel)
      ? clamp(Math.floor(parsedLevel), 1, Math.max(1, maxLevel))
      : 1,
    soundEnabled: value.soundEnabled !== false,
    musicEnabled: value.musicEnabled !== false,
  };
}
