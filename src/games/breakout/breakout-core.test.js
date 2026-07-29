import test from "node:test";
import assert from "node:assert/strict";
import {
  clamp,
  getComboMultiplier,
  getPaddleBounce,
  rectsOverlap,
  resolveBallBrickCollision,
  sanitizeProgress,
} from "./breakout-core.js";
import { brickTypes, levels, powerUps } from "./breakout-content.js";

test("clamp keeps values inside a range", () => {
  assert.equal(clamp(-2, 0, 10), 0);
  assert.equal(clamp(4, 0, 10), 4);
  assert.equal(clamp(14, 0, 10), 10);
});

test("rectsOverlap supports both rectangles and square balls", () => {
  assert.equal(rectsOverlap({ x: 5, y: 5, size: 10 }, { x: 14, y: 5, width: 8, height: 8 }), true);
  assert.equal(rectsOverlap({ x: 5, y: 5, size: 10 }, { x: 15, y: 5, width: 8, height: 8 }), false);
});

test("paddle bounce aims left, center, and right while always travelling upward", () => {
  const paddle = { x: 100, width: 100 };
  const ball = { x: 98, size: 10, dx: 3, dy: 5 };
  const left = getPaddleBounce(ball, paddle);
  const center = getPaddleBounce({ ...ball, x: 145 }, paddle);
  const right = getPaddleBounce({ ...ball, x: 192 }, paddle);

  assert.ok(left.dx < 0);
  assert.ok(Math.abs(center.dx) < 0.25);
  assert.ok(right.dx > 0);
  assert.ok(left.dy < 0 && center.dy < 0 && right.dy < 0);
});

test("brick collision resolves a ball outside the closest edge", () => {
  const brick = { x: 100, y: 100, width: 50, height: 20 };
  const collision = resolveBallBrickCollision({ x: 95, y: 104, size: 10, dx: 4, dy: 1 }, brick);
  assert.equal(collision.axis, "x");
  assert.ok(collision.x < brick.x - 9.99);
});

test("brick collision uses travel direction to resolve fast corner hits", () => {
  const brick = { x: 100, y: 100, width: 50, height: 20 };
  const ball = { x: 98, y: 97, size: 10, dx: 4, dy: 6 };
  const previous = { x: 94, y: 89 };
  const collision = resolveBallBrickCollision(ball, brick, previous);
  assert.equal(collision.axis, "y");
  assert.ok(collision.y < brick.y - 9.99);
});

test("combo multiplier ramps every four hits and caps at five", () => {
  assert.equal(getComboMultiplier(0), 1);
  assert.equal(getComboMultiplier(4), 2);
  assert.equal(getComboMultiplier(16), 5);
  assert.equal(getComboMultiplier(40), 5);
});

test("saved progress is sanitized and keeps opt-out settings", () => {
  assert.deepEqual(sanitizeProgress({ bestScore: -12, highestLevel: "3.8", soundEnabled: false }, 3), {
    bestScore: 0,
    highestLevel: 3,
    soundEnabled: false,
    musicEnabled: true,
  });
  assert.equal(sanitizeProgress({ bestScore: Infinity, highestLevel: Infinity }, 8).bestScore, 0);
  assert.equal(sanitizeProgress({ bestScore: Infinity, highestLevel: Infinity }, 8).highestLevel, 1);
});

test("all levels use valid twelve-column layouts and real power-up bricks", () => {
  const powerTypes = new Set(powerUps.map((powerUp) => powerUp.type));

  levels.forEach((level) => {
    level.rows.forEach((row) => {
      assert.equal(row.length, 12, `${level.name} contains a malformed row`);
      [...row].forEach((symbol) => {
        assert.ok(symbol === "." || brickTypes[symbol], `${level.name} contains unknown brick '${symbol}'`);
      });
    });

    level.powerBricks.forEach(({ row, column, type }) => {
      assert.ok(brickTypes[level.rows[row]?.[column]], `${level.name} places ${type} in an empty cell`);
      assert.ok(powerTypes.has(type), `${level.name} references unknown power-up ${type}`);
    });
  });
});

test("campaign difficulty increases without sudden speed spikes", () => {
  for (let index = 1; index < levels.length; index += 1) {
    assert.ok(levels[index].ballSpeed >= levels[index - 1].ballSpeed);
    assert.ok(levels[index].ballSpeed - levels[index - 1].ballSpeed <= 0.4);
    assert.ok(levels[index].paddleWidth <= levels[index - 1].paddleWidth);
  }
});
