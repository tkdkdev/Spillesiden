export const SECTORS = [
  { name: "OUTER RIM", color: 0x75e8da, boss: "WARDEN", bossHp: 70 },
  { name: "RED SHIFT", color: 0xff897b, boss: "REVENANT", bossHp: 110 },
  { name: "LAST LIGHT", color: 0xf5d780, boss: "ECLIPSE", bossHp: 150 },
];
export const TOTAL_WAVES = 9;
export const STORAGE_KEY = "gamedeck.starfall.progress";
export const PICKUPS = {
  double: { label: "DOBBELTSKUD", color: 0x75e8da, mark: "II" },
  laser: { label: "LASER", color: 0xf5d780, mark: "L" },
  shield: { label: "SKJOLD", color: 0x9dbbff, mark: "S" },
  bomb: { label: "BOMBE", color: 0xff897b, mark: "B" },
  repair: { label: "REPARATION", color: 0xb4ed8b, mark: "+" },
};

export function createRun() {
  return { score: 0, wave: 1, lives: 4, bombs: 2, shield: 0, combo: 0,
    maxCombo: 0, kills: 0, time: 0, lastKill: -Infinity, invulnerableUntil: 0,
    weapon: "single", weaponUntil: 0 };
}

export function awardKill(run, points) {
  run.combo = run.time - run.lastKill < 3200 ? run.combo + 1 : 1;
  run.lastKill = run.time;
  run.maxCombo = Math.max(run.maxCombo, run.combo);
  run.kills += 1;
  const earned = points * Math.min(5, 1 + Math.floor(run.combo / 5));
  run.score += earned;
  return earned;
}

export function damagePlayer(run) {
  if (run.time < run.invulnerableUntil || run.lives <= 0) return "ignored";
  run.invulnerableUntil = run.time + 1600;
  if (run.shield > 0) {
    run.shield -= 1;
    return "shield";
  }
  run.lives -= 1;
  run.combo = 0;
  return run.lives === 0 ? "dead" : "hit";
}

export function collectPickup(run, type) {
  if (type === "double" || type === "laser") {
    run.weaponUntil = run.time + (run.weapon === type ? Math.min(24000, Math.max(0, run.weaponUntil - run.time) + 12000) : 12000);
    run.weapon = type;
  } else if (type === "shield") run.shield = Math.min(3, run.shield + 2);
  else if (type === "bomb") run.bombs = Math.min(3, run.bombs + 1);
  else if (type === "repair") run.lives = Math.min(5, run.lives + 1);
}

export function readProgress(value) {
  const data = value && typeof value === "object" ? value : {};
  const integer = (n, fallback) => Number.isFinite(n) ? Math.max(0, Math.floor(n)) : fallback;
  return { bestScore: integer(data.bestScore, 0), highestWave: Math.min(TOTAL_WAVES, Math.max(1, integer(data.highestWave, 1))),
    sound: data.sound !== false, music: data.music !== false };
}

export function formation(wave, width) {
  if (wave % 3 === 0) return [];
  const columns = wave === 1 ? 6 : 7;
  const rows = wave === 1 ? 3 : 4;
  const spacing = Math.min(74, (width - 100) / columns);
  const enemies = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const offset = column - (columns - 1) / 2;
      if (wave === 4 && row < 2 && Math.abs(offset) < 1) continue;
      if (wave === 7 && Math.abs(offset) > row + 1) continue;
      const kind = wave > 1 && row === 0 ? "guard" : (column + row) % 3 === 0 ? "wing" : "scout";
      enemies.push({ x: width / 2 + offset * spacing,
        y: 118 + row * 57 + (wave % 3 === 2 ? Math.abs(offset) * 16 : 0),
        kind, hp: kind === "guard" ? 3 : 1, points: kind === "guard" ? 180 : kind === "wing" ? 120 : 80 });
    }
  }
  return enemies;
}
