import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
const url = process.env.STARFALL_URL || 'http://127.0.0.1:5174/Spillesiden/?game=starfall';
const scene = (fn) => page.evaluate(fn);
const state = () => page.locator('.game-root').evaluate(el => JSON.parse(el.dataset.starfall));
try {
  await page.goto(url);
  await page.waitForFunction(() => !!document.querySelector('.game-root')?.starfallScene);
  await page.getByRole('button', { name: 'Start mission', exact: true }).click();
  await page.waitForTimeout(900);
  assert.equal((await state()).mode, 'playing');
  assert.ok(await scene(() => document.querySelector('.game-root').starfallScene.shots.countActive(true) > 0));
  const pixels = await scene(() => new Promise(resolve => {
    document.querySelector('.game-root').starfallScene.game.renderer.snapshot(image => {
      const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height;
      const ctx = canvas.getContext('2d'); ctx.drawImage(image, 0, 0);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let bright = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i] + data[i+1] + data[i+2] > 300) bright++;
      resolve({ bright, total:canvas.width*canvas.height });
    });
  }));
  assert.ok(pixels.bright > 2000 && pixels.bright < pixels.total / 2, 'ships and stars render on the dark playfield');
  const frameA = await page.locator('.sf-canvas').screenshot();
  await page.waitForTimeout(200);
  assert.notDeepEqual(await page.locator('.sf-canvas').screenshot(), frameA, 'gameplay visibly moves');
  const x = (await state()).playerX;
  await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(260); await page.keyboard.up('ArrowLeft');
  assert.ok((await state()).playerX < x - 40);
  await page.keyboard.press('p');
  const frozen = (await state()).time;
  await page.waitForTimeout(350);
  assert.equal((await state()).time, frozen);
  await page.keyboard.press('p');
  await page.waitForTimeout(200);
  assert.ok((await state()).time > frozen);
  const beforeBomb = await state();
  await page.getByRole('button', { name: 'Brug bombe', exact: true }).click();
  await page.waitForTimeout(200);
  assert.equal((await state()).bombs, beforeBomb.bombs - 1);
  assert.ok((await state()).enemies < beforeBomb.enemies);
  await page.waitForTimeout(2700);
  assert.equal((await state()).wave, 2);
  console.log('PASS: launch, autofire, keyboard steering, pause clock, bomb and wave transition');

  for (const type of ['double', 'laser', 'shield', 'bomb', 'repair']) {
    await scene(() => {
      const s = document.querySelector('.game-root').starfallScene;
      s.run.lives = 3; s.run.bombs = 1; s.run.shield = 0; s.nextEnemyShot = Infinity; s.nextDive = Infinity;
    });
    await page.evaluate(type => {
      const s = document.querySelector('.game-root').starfallScene;
      s.drop(type, s.player.x, s.player.y - 10);
    }, type);
    await page.waitForTimeout(250);
    const result = await state();
    if (['double', 'laser'].includes(type)) assert.equal(result.weapon, type);
    if (type === 'shield') assert.equal(result.shield, 2);
    if (type === 'bomb') assert.equal(result.bombs, 2);
    if (type === 'repair') assert.equal(result.lives, 4);
  }
  console.log('PASS: all five power-ups collected through Arcade Physics');
  await scene(() => {
    const s = document.querySelector('.game-root').starfallScene;
    s.run.shield = 2; s.run.invulnerableUntil = 0;
    const shot = s.pool(s.hostileShots, 'orb', s.player.x, s.player.y, 12); shot.body.setSize(12, 12);
  });
  await page.waitForTimeout(200);
  assert.equal((await state()).shield, 1);
  assert.equal((await state()).lives, 4);
  console.log('PASS: projectile collision consumes shield, not hull');

  await scene(() => {
    const s = document.querySelector('.game-root').starfallScene;
    s.run.wave = 6; s.prepareWave(); s.nextShot = Infinity; s.nextEnemyShot = Infinity;
    s.run.shield = 0; s.run.lives = 4; s.run.invulnerableUntil = 0;
    s.beam = {x:s.player.x, fireAt:s.run.time + 650, endAt:s.run.time + 1100};
  });
  await page.waitForTimeout(250);
  assert.equal((await state()).lives, 4);
  await page.waitForTimeout(600);
  assert.equal((await state()).lives, 3);
  await page.getByRole('button', { name: 'Brug bombe', exact: true }).click();
  assert.equal(await scene(() => document.querySelector('.game-root').starfallScene.beamBody.active), false);
  console.log('PASS: beam telegraph is harmless, live beam damages hull, bomb cancels beam');

  await scene(() => {
    const s = document.querySelector('.game-root').starfallScene;
    s.run.wave = 3; s.prepareWave(); s.nextShot = Infinity; s.nextEnemyShot = Infinity;
  });
  const bossBefore = await scene(() => document.querySelector('.game-root').starfallScene.boss.hp);
  await scene(() => {
    const s = document.querySelector('.game-root').starfallScene;
    const shot = s.pool(s.shots, 'shot', s.boss.x + 55, s.boss.y, 6); shot.damage = 3;
  });
  await page.waitForTimeout(150);
  assert.equal(await scene(() => document.querySelector('.game-root').starfallScene.boss.hp), bossBefore);
  await scene(() => {
    const s = document.querySelector('.game-root').starfallScene;
    const shot = s.pool(s.shots, 'shot', s.boss.x, s.boss.y, 6); shot.damage = 3;
  });
  await page.waitForTimeout(150);
  assert.equal(await scene(() => document.querySelector('.game-root').starfallScene.boss.hp), bossBefore - 3);
  console.log('PASS: boss armor blocks wing hits; core accepts damage');
  await page.screenshot({ path: '/tmp/starfall-boss.png' });
  for (let wave = 3; wave <= 9; wave++) {
    await scene(() => {
      const s = document.querySelector('.game-root').starfallScene;
      s.enemies.getChildren().filter(e => e.active).forEach(e => s.removeEnemy(e, true));
    });
    await page.waitForTimeout(2700);
    const s = await state();
    assert.equal(s.wave, Math.min(9, wave + 1));
    assert.equal(s.mode, wave === 9 ? 'won' : 'playing');
  }
  const winScore = (await state()).score;
  await page.waitForTimeout(300);
  assert.equal((await state()).score, winScore);
  assert.ok(JSON.parse(await page.evaluate(() => localStorage.getItem('gamedeck.starfall.progress'))).bestScore >= winScore);
  console.log('PASS: all nine waves, all bosses, victory bonus once, persistence');
  await page.getByRole('button', { name: 'Spil igen', exact: true }).click();
  assert.equal((await state()).wave, 1);
  assert.equal((await state()).score, 0);
  await scene(() => {
    const s = document.querySelector('.game-root').starfallScene;
    s.run.lives = 1; s.run.shield = 0; s.run.invulnerableUntil = 0; s.hurt();
  });
  assert.equal((await state()).mode, 'lost');
  console.log('PASS: restart resets campaign and final hit opens game-over screen');

  for (const [width, height] of [[1440,900], [375,667], [320,568], [844,390]]) {
    await page.setViewportSize({width, height});
    await page.reload();
    await page.waitForFunction(() => !!document.querySelector('.game-root')?.starfallScene);
    await page.waitForTimeout(250);
    const size = await page.evaluate(() => ({ vw:innerWidth, vh:innerHeight, sw:document.documentElement.scrollWidth,
      sh:document.documentElement.scrollHeight, bottom:document.querySelector('.sf-controls').getBoundingClientRect().bottom,
      canvas:document.querySelector('canvas').getBoundingClientRect().toJSON() }));
    assert.ok(size.sw <= width, `horizontal overflow at ${width}: ${JSON.stringify(size)}`);
    assert.ok(size.sh <= height, `vertical overflow at ${width}: ${JSON.stringify(size)}`);
    assert.ok(size.bottom <= height, `controls offscreen at ${width}: ${JSON.stringify(size)}`);
    assert.ok(size.canvas.width > 200 && size.canvas.height > 180);
    await page.screenshot({path:`/tmp/starfall-${width}.png`});
    console.log('PASS viewport', width, height, JSON.stringify(size));
  }
  await page.setViewportSize({width:375, height:667});
  await page.reload();
  await page.waitForFunction(() => !!document.querySelector('.game-root')?.starfallScene);
  await page.getByRole('button', {name:'Start mission', exact:true}).click();
  const mobileBefore = await state();
  const left = await page.locator('#sf-left').boundingBox();
  await page.mouse.move(left.x + 20, left.y + 20); await page.mouse.down();
  await page.waitForTimeout(250); await page.mouse.up();
  assert.ok((await state()).playerX < mobileBefore.playerX - 40);
  await scene(() => {
    const s = document.querySelector('.game-root').starfallScene;
    s.run.score = 200000;
  });
  await page.locator('#sf-reset').click();
  assert.ok(JSON.parse(await page.evaluate(() => localStorage.getItem('gamedeck.starfall.progress'))).bestScore >= 200000);
  await page.locator('#sf-music').click();
  assert.equal(await page.locator('#sf-music').getAttribute('aria-pressed'), 'false');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  assert.equal((await state()).mode, 'paused');
  await page.getByRole('link', {name:'Tilbage til GameDeck'}).click();
  await page.waitForSelector('.home-page');
  assert.ok(await page.locator('.preview-starfall img').evaluate(img => img.complete && img.naturalWidth > 0));
  await page.getByRole('button', {name:'Starfall', exact:true}).click();
  await page.waitForFunction(() => !!document.querySelector('.game-root')?.starfallScene);
  assert.equal((await state()).mode, 'ready');
  assert.equal(await page.locator('#sf-music').getAttribute('aria-pressed'), 'false');
  console.log('PASS: mobile buttons, saving before restart, music preference, blur pause, library preview and remount');
  assert.deepEqual(errors, []);
  console.log('PASS: no browser exceptions or console errors');
} finally { await browser.close(); }
