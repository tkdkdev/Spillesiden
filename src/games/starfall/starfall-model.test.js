import test from "node:test";
import assert from "node:assert/strict";
import { awardKill, collectPickup, createRun, damagePlayer, formation, readProgress, SECTORS, TOTAL_WAVES } from "./starfall-model.js";

test("formation ships stay within mobile and desktop bounds and bosses stand alone", () => {
  for (const width of [400, 590, 1200, 2200]) {
    for (let wave = 1; wave <= TOTAL_WAVES; wave++) {
      const ships = formation(wave, width);
      if (wave % 3 === 0) assert.equal(ships.length, 0);
      else {
        assert.ok(ships.length >= 12);
        assert.equal(new Set(ships.map(({ x, y }) => `${x}:${y}`)).size, ships.length);
        ships.forEach((ship) => {
          assert.ok(ship.x > 28 && ship.x < width - 28);
          assert.ok(ship.y >= 100 && ship.y < 440);
          assert.ok(ship.hp > 0 && ship.points > 0);
        });
      }
    }
  }
  assert.equal(SECTORS.length * 3, TOTAL_WAVES);
});

test("the opening wave has fewer ships and no armor", () => {
  assert.ok(formation(1, 600).length < formation(2, 600).length);
  assert.ok(formation(1, 600).every((ship) => ship.hp === 1));
});

test("combo rewards consecutive kills, caps at five, and expires", () => {
  const run = createRun();
  for (let i = 0; i < 50; i++) { run.time += 100; assert.ok(awardKill(run, 80) <= 400); }
  assert.equal(run.maxCombo, 50);
  run.time += 3201;
  assert.equal(awardKill(run, 80), 80);
  assert.equal(run.combo, 1);
  assert.equal(run.maxCombo, 50);
});

test("invulnerability prevents overlapping bullets from costing multiple lives", () => {
  const run = createRun();
  assert.equal(damagePlayer(run), "hit");
  assert.equal(damagePlayer(run), "ignored");
  assert.equal(run.lives, 3);
  run.time = 1600;
  assert.equal(damagePlayer(run), "hit");
  assert.equal(run.lives, 2);
});

test("shields absorb a hit without reducing lives or combo", () => {
  const run = createRun();
  run.combo = 6;
  collectPickup(run, "shield");
  assert.equal(damagePlayer(run), "shield");
  assert.equal(run.shield, 1);
  assert.equal(run.lives, 4);
  assert.equal(run.combo, 6);
});

test("final damage ends a run once and cannot produce negative lives", () => {
  const run = createRun();
  run.lives = 1;
  assert.equal(damagePlayer(run), "dead");
  run.time += 5000;
  assert.equal(damagePlayer(run), "ignored");
  assert.equal(run.lives, 0);
});

test("matching weapon pickups extend duration, while new weapons replace it", () => {
  const run = createRun();
  run.time = 1000;
  collectPickup(run, "double");
  assert.equal(run.weaponUntil, 13000);
  run.time = 6000;
  collectPickup(run, "double");
  assert.equal(run.weaponUntil, 25000);
  collectPickup(run, "double");
  assert.equal(run.weaponUntil, 30000);
  collectPickup(run, "laser");
  assert.equal(run.weapon, "laser");
  assert.equal(run.weaponUntil, 18000);
});

test("resource pickups respect their caps", () => {
  const run = createRun();
  for (let i = 0; i < 20; i++) for (const type of ["repair", "bomb", "shield"]) collectPickup(run, type);
  assert.equal(run.lives, 5);
  assert.equal(run.bombs, 3);
  assert.equal(run.shield, 3);
});

test("corrupted progress is sanitized without losing sound preferences", () => {
  for (const value of [null, undefined, 42, "bad"]) assert.deepEqual(readProgress(value), readProgress());
  assert.deepEqual(readProgress({ bestScore: Infinity, highestWave: 200, sound: false, music: false }),
    { bestScore: 0, highestWave: 9, sound: false, music: false });
  assert.equal(readProgress({ bestScore: -20, highestWave: -3 }).highestWave, 1);
});
