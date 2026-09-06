import Phaser from "phaser";
import { awardKill, collectPickup, createRun, damagePlayer, formation, PICKUPS, SECTORS, TOTAL_WAVES } from "./starfall-model.js";
import { shipKinds, shipSvg } from "./starfall-art.js";

export class StarfallScene extends Phaser.Scene {
  constructor(bridge) {
    super("Starfall");
    this.bridge = bridge;
    this.run = createRun();
    this.mode = "ready";
    this.direction = { left: false, right: false };
    this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  preload() {
    shipKinds.forEach((kind) => this.load.image(kind, `data:image/svg+xml;charset=utf-8,${encodeURIComponent(shipSvg(kind))}`));
  }

  create() {
    this.w = this.scale.width;
    this.h = this.scale.height;
    const graphic = this.make.graphics({ x: 0, y: 0 });
    graphic.fillStyle(0xffffff).fillRoundedRect(0, 0, 6, 28, 3).generateTexture("shot", 6, 28);
    graphic.clear().fillStyle(0xffffff).fillCircle(6, 6, 5).generateTexture("orb", 12, 12);
    graphic.clear().fillStyle(0xffffff).fillRect(0, 0, 4, 4).generateTexture("spark", 4, 4);
    graphic.clear().fillStyle(0xffffff).fillRoundedRect(0, 0, 34, 34, 7).generateTexture("pickup", 34, 34);
    graphic.destroy();
    this.background = this.add.graphics().setDepth(-10);
    this.stars = Array.from({ length: 110 }, (_, i) => ({ x: Phaser.Math.FloatBetween(0, this.w),
      y: Phaser.Math.FloatBetween(0, this.h), speed: 12 + i % 4 * 17, size: i % 9 === 0 ? 2 : 1 }));
    this.enemies = this.physics.add.group({ maxSize: 64, allowGravity: false });
    this.shots = this.physics.add.group({ maxSize: 80, allowGravity: false });
    this.hostileShots = this.physics.add.group({ maxSize: 120, allowGravity: false });
    this.drops = this.physics.add.group({ maxSize: 12, allowGravity: false });
    this.player = this.physics.add.image(this.w / 2, this.h - 85, "player").setDisplaySize(78, 78).setDepth(5);
    this.player.body.setSize(104, 136).setOffset(76, 60);
    this.player.setCollideWorldBounds(true);
    this.shieldRing = this.add.circle(this.player.x, this.player.y, 38).setStrokeStyle(2, 0x9dbbff, 0.8).setDepth(4).setVisible(false);
    this.engineTrail = this.add.particles(0, 0, "spark", { emitting: false, lifespan: 260, speedY: { min: 40, max: 100 },
      speedX: { min: -12, max: 12 }, scale: { start: 1.5, end: 0 }, alpha: { start: 0.9, end: 0 }, tint: 0x75e8da, maxParticles: 80 }).setDepth(3);
    this.fragments = this.add.particles(0, 0, "spark", { emitting: false, lifespan: 500, speed: { min: 40, max: 180 },
      scale: { start: 1.8, end: 0 }, alpha: { start: 1, end: 0 }, tint: [0xff897b, 0xf5d780, 0xeaf1ed], maxParticles: 280 }).setDepth(8);
    this.beamArt = this.add.graphics().setDepth(2);
    this.beamBody = this.physics.add.image(0, 0, "spark").setVisible(false);
    this.beamBody.disableBody(true, true);
    this.physics.add.overlap(this.player, this.beamBody, () => { if (this.mode === "playing") this.hurt(); });
    this.physics.add.overlap(this.shots, this.enemies, (shot, enemy) => this.hitEnemy(shot, enemy));
    this.physics.add.overlap(this.player, this.hostileShots, (_, shot) => {
      if (this.mode !== "playing") return;
      shot.disableBody(true, true);
      this.hurt();
    });
    this.physics.add.overlap(this.player, this.enemies, (_, enemy) => {
      if (this.mode !== "playing") return;
      if (enemy.kind !== "boss") this.removeEnemy(enemy, false);
      this.hurt();
    });
    this.physics.add.overlap(this.player, this.drops, (_, drop) => {
      if (this.mode !== "playing" && this.mode !== "clearing") return;
      collectPickup(this.run, drop.pickupType);
      this.toast(PICKUPS[drop.pickupType].label, PICKUPS[drop.pickupType].color);
      this.retireDrop(drop);
      this.bridge.audio.play("pickup");
    });
    this.input.on("pointerdown", (pointer) => {
      this.drag = { x: pointer.x, playerX: this.player.x };
      this.bridge.focus();
    });
    this.input.on("pointermove", (pointer) => {
      if (this.mode !== "playing") return;
      if (pointer.wasTouch && !pointer.isDown) return;
      this.targetX = pointer.wasTouch && this.drag ? this.drag.playerX + (pointer.x - this.drag.x) : pointer.x;
    });
    this.input.on("pointerup", () => { this.drag = null; });
    this.input.on("gameout", () => { this.drag = null; });
    this.prepareWave();
    this.bridge.ready(this);
    this.events.once("shutdown", () => { this.bridge.audio.silence(); });
  }

  pool(group, texture, x, y, size, tint = 0xffffff) {
    const sprite = group.get(x, y, texture);
    if (!sprite) return null;
    sprite.setTexture(texture).enableBody(true, x, y, true, true).setDisplaySize(size, size).setTint(tint).setAlpha(1).setAngle(0);
    sprite.body.setVelocity(0, 0).setAcceleration(0, 0);
    return sprite;
  }

  prepareWave() {
    this.enemies.clear(true, true);
    this.shots.clear(true, true);
    this.hostileShots.clear(true, true);
    this.drops.getChildren().forEach((drop) => drop.caption?.destroy());
    this.drops.clear(true, true);
    this.boss = null;
    this.beam = null;
    this.beamArt.clear();
    this.beamBody.disableBody(true, true);
    this.nextBeam = this.run.time + 6200;
    this.waveStarted = this.run.time;
    this.nextShot = this.run.time + 200;
    this.nextEnemyShot = this.run.time + 2000;
    this.nextDive = this.run.time + 4200;
    this.nextTrail = 0;
    this.killedInWave = 0;
    this.targetX = this.w / 2;
    this.player.body.reset(this.w / 2, this.h - 85);
    this.run.invulnerableUntil = this.run.time + 1500;
    if (this.run.wave % 3 === 0) {
      const sector = SECTORS[this.sector];
      this.boss = this.pool(this.enemies, "boss", this.w / 2, 140, 218);
      Object.assign(this.boss, { kind: "boss", hp: sector.bossHp, maxHp: sector.bossHp, points: 2500, dive: null });
      this.boss.body.setSize(220, 200).setOffset(18, 24);
      this.boss.setTint([0xffffff, 0xffc2b3, 0xf5d780][this.sector]);
      this.nextEnemyShot = this.run.time + 2600;
    } else {
      formation(this.run.wave, this.w).forEach((data, i) => {
        const enemy = this.pool(this.enemies, data.kind, data.x, data.y, data.kind === "guard" ? 68 : 62);
        Object.assign(enemy, data, { baseX: data.x, baseY: data.y, phase: i * 0.6, dive: null });
        enemy.body.setSize(170, 180).setOffset(44, 40);
        enemy.setVisible(this.mode !== "ready" || this.h > 520);
      });
    }
    this.publish();
  }

  get sector() { return Math.floor((this.run.wave - 1) / 3); }

  start() {
    if (this.mode === "paused") { this.resume(); return; }
    this.bridge.save(this.run);
    this.run = createRun();
    this.mode = "playing";
    this.physics.resume();
    this.tweens.resumeAll();
    this.direction = { left: false, right: false };
    this.player.setAlpha(1);
    this.prepareWave();
    this.bridge.overlay(null);
    this.bridge.audio.unlock();
    this.bridge.audio.play("wave");
    this.toast("SECTOR 01 / OUTER RIM", 0x75e8da);
    this.bridge.focus();
  }

  pause() {
    if (this.mode !== "playing" && this.mode !== "clearing") return;
    this.resumeMode = this.mode;
    this.mode = "paused";
    this.physics.pause();
    this.tweens.pauseAll();
    this.direction = { left: false, right: false };
    this.drag = null;
    this.targetX = this.player.x;
    this.bridge.audio.silence();
    this.bridge.overlay("paused");
    this.publish();
  }

  resume() {
    if (this.mode !== "paused") return;
    this.mode = this.resumeMode;
    this.physics.resume();
    this.tweens.resumeAll();
    this.bridge.overlay(null);
    this.bridge.focus();
    this.publish();
  }

  fire() {
    const laser = this.run.weapon === "laser";
    const offsets = this.run.weapon === "double" ? [-15, 15] : [0];
    offsets.forEach((offset) => {
      const shot = this.pool(this.shots, "shot", this.player.x + offset, this.player.y - 28, 6, laser ? 0xf5d780 : 0x75e8da);
      if (!shot) return;
      shot.setDisplaySize(laser ? 8 : 4, laser ? 48 : 26).setDepth(4);
      shot.body.setSize(6, 28);
      shot.setVelocityY(laser ? -820 : -690);
      shot.damage = laser ? 3 : 1;
    });
    this.nextShot = this.run.time + (laser ? 250 : 175);
    this.bridge.audio.play(laser ? "laser" : "shoot");
  }

  enemyFire(enemy, angle, speed) {
    const shot = this.pool(this.hostileShots, "orb", enemy.x, enemy.y + 24, 16, 0xff897b);
    if (!shot) return;
    shot.setDepth(6);
    shot.body.setCircle(4, 2, 2);
    shot.setVelocity(Math.sin(angle) * speed, Math.cos(angle) * speed);
  }

  hitEnemy(shot, enemy) {
    if (this.mode !== "playing" || !shot.active || !enemy.active) return;
    shot.disableBody(true, true);
    if (enemy.kind === "boss" && Math.abs(shot.x - enemy.x) > 29) {
      this.fragments.explode(2, shot.x, shot.y);
      return;
    }
    enemy.hp -= shot.damage;
    enemy.setTint(0xffffff);
    enemy.flashUntil = this.run.time + 70;
    this.fragments.explode(3, shot.x, shot.y);
    if (enemy.hp <= 0) this.removeEnemy(enemy, true);
    else this.bridge.audio.play("hit");
  }

  removeEnemy(enemy, scored) {
    if (!enemy.active) return;
    const { x, y, kind } = enemy;
    enemy.disableBody(true, true);
    this.fragments.explode(kind === "boss" ? 65 : 16, x, y);
    if (!this.reducedMotion) this.cameras.main.shake(kind === "boss" ? 350 : 70, kind === "boss" ? 0.007 : 0.0015);
    this.bridge.audio.play("explode");
    if (scored) {
      const points = awardKill(this.run, enemy.points);
      this.floatText(`+${points}`, x, y, 0xf5d780);
      this.killedInWave++;
      if (kind !== "boss" && this.killedInWave % 5 === 0) {
        const cycle = ["double", "shield", "laser", "bomb", "repair"];
        this.drop(cycle[(Math.floor(this.killedInWave / 5) - 1 + this.run.wave - 1) % cycle.length], x, y);
      }
    }
  }

  drop(type, x, y) {
    const power = PICKUPS[type];
    const drop = this.pool(this.drops, "pickup", x, y, 34, power.color);
    if (!drop) return;
    drop.pickupType = type;
    drop.body.setSize(34, 34);
    drop.setVelocityY(125).setDepth(7);
    drop.caption?.destroy();
    drop.caption = this.add.text(x, y, power.mark, { fontFamily: "system-ui", fontSize: "19px", color: "#101820", fontStyle: "bold" }).setOrigin(0.5).setDepth(8);
  }

  retireDrop(drop) {
    drop.disableBody(true, true);
    drop.caption?.destroy();
    drop.caption = null;
  }

  hurt() {
    const result = damagePlayer(this.run);
    if (result === "ignored") return;
    if (result === "shield") this.toast("SKJOLD ABSORBERET", 0x9dbbff);
    else {
      this.bridge.audio.play("hurt");
      this.fragments.explode(26, this.player.x, this.player.y);
      if (!this.reducedMotion) this.cameras.main.shake(240, 0.006);
    }
    this.publish();
    if (result === "dead") this.finish(false);
  }

  bomb() {
    if (this.mode !== "playing" || this.run.bombs <= 0) return;
    this.run.bombs--;
    this.hostileShots.getChildren().forEach((shot) => shot.disableBody(true, true));
    this.beam = null;
    this.beamArt.clear();
    this.beamBody.disableBody(true, true);
    this.nextBeam = this.run.time + 5000;
    this.run.invulnerableUntil = Math.max(this.run.invulnerableUntil, this.run.time + 900);
    this.enemies.getChildren().filter((enemy) => enemy.active).forEach((enemy) => {
      enemy.hp -= enemy.kind === "boss" ? 16 : 3;
      if (enemy.hp <= 0) this.removeEnemy(enemy, true);
    });
    const ring = this.add.circle(this.player.x, this.player.y, 20).setStrokeStyle(4, 0x75e8da).setDepth(9);
    this.tweens.add({ targets: ring, radius: this.w * 1.4, alpha: 0, duration: this.reducedMotion ? 150 : 650, onComplete: () => ring.destroy() });
    this.bridge.audio.play("bomb");
    this.publish();
  }

  finish(won) {
    this.mode = won ? "won" : "lost";
    if (won) this.run.score += this.run.lives * 1000;
    this.physics.pause();
    this.beamArt.clear();
    this.beamBody.disableBody(true, true);
    this.bridge.audio.silence();
    this.bridge.audio.play(won ? "wave" : "hurt");
    this.bridge.save(this.run);
    this.publish();
    this.bridge.overlay(this.mode, this.run);
  }

  floatText(text, x, y, color) {
    const label = this.add.text(x, y, text, { fontFamily: "system-ui", fontSize: "16px", fontStyle: "bold", color: `#${color.toString(16).padStart(6, "0")}` }).setOrigin(0.5).setDepth(10);
    this.tweens.add({ targets: label, y: y - 34, alpha: 0, duration: 650, onComplete: () => label.destroy() });
  }

  toast(text, color) {
    this.notice?.destroy();
    this.notice = this.add.text(this.w / 2, this.h - 155, text, { fontFamily: "system-ui", fontSize: "18px", fontStyle: "bold", color: `#${color.toString(16).padStart(6, "0")}`, backgroundColor: "#0b141e", padding: { x: 12, y: 8 } }).setOrigin(0.5).setDepth(12);
    this.tweens.add({ targets: this.notice, alpha: 0, delay: 1400, duration: 300 });
  }

  publish() {
    this.bridge.hud({ ...this.run, mode: this.mode, enemies: this.enemies.countActive(true),
      bossHp: this.boss?.active ? this.boss.hp : 0, bossMaxHp: this.boss?.maxHp ?? 0 });
    this.nextHud = this.run.time + 100;
  }

  resize(width, height) {
    if (!this.player) return;
    const ratio = width / this.w;
    this.w = width;
    this.h = height;
    this.physics.world.setBounds(0, 0, width, height);
    this.player.body.reset(Phaser.Math.Clamp(this.player.x * ratio, 30, width - 30), height - 85);
    this.targetX = this.player.x;
    this.enemies.getChildren().forEach((enemy) => {
      enemy.baseX *= ratio;
      enemy.x *= ratio;
      if (enemy.dive) enemy.dive.x *= ratio;
    });
    this.stars.forEach((star) => { star.x *= ratio; });
    if (this.beam) this.beam.x *= ratio;
    if (this.notice?.active) this.notice.setPosition(width / 2, height - 155);
  }

  drawSpace(delta) {
    const g = this.background;
    g.clear().fillStyle(0x080f17).fillRect(0, 0, this.w, this.h);
    this.stars.forEach((star) => {
      if (!this.reducedMotion && this.mode !== "paused") star.y = (star.y + star.speed * delta / 1000) % this.h;
      g.fillStyle(star.size === 2 ? 0xbce6dc : 0x668292, star.size === 2 ? 0.7 : 0.42).fillRect(star.x, star.y, star.size, star.size);
    });
    g.lineStyle(1, SECTORS[this.sector].color, 0.16);
    g.lineBetween(22, 24, 22, this.h - 30).lineBetween(this.w - 22, 24, this.w - 22, this.h - 30);
    for (let y = 40; y < this.h; y += 60) {
      g.lineBetween(22, y, 27, y).lineBetween(this.w - 22, y, this.w - 27, y);
    }
    g.lineStyle(1, 0x75e8da, 0.1).lineBetween(28, this.h - 132, this.w - 28, this.h - 132);
  }

  updateBeam(now) {
    this.beamArt.clear();
    if (!this.boss?.active || this.sector === 0) return;
    if (!this.beam && now >= this.nextBeam) {
      this.beam = { x: this.player.x, fireAt: now + 1300, endAt: now + 1800 };
      this.nextBeam = now + (this.sector === 2 ? 4200 : 5600);
      this.bridge.audio.play("warning");
    }
    const beam = this.beam;
    if (!beam) return;
    if (now >= beam.endAt) {
      this.beam = null;
      this.beamBody.disableBody(true, true);
      return;
    }
    const firing = now >= beam.fireAt;
    const g = this.beamArt;
    g.fillStyle(0xff897b, firing ? 0.65 : 0.1).fillRect(beam.x - 28, 45, 56, this.h - 45);
    g.lineStyle(firing ? 3 : 1, firing ? 0xfff0c4 : 0xff897b, firing ? 1 : 0.55);
    g.strokeRect(beam.x - 28, 45, 56, this.h - 45);
    if (firing) {
      g.fillStyle(0xffedc4, 0.9).fillRect(beam.x - 5, 45, 10, this.h - 45);
      if (!this.beamBody.active) {
        this.beamBody.enableBody(true, beam.x, (this.h + 45) / 2, true, false);
        this.beamBody.setDisplaySize(50, this.h - 45);
        this.beamBody.body.setSize(4, 4);
        this.bridge.audio.play("laser");
      }
    }
  }

  update(_, rawDelta) {
    const delta = Math.min(rawDelta, 40);
    this.drawSpace(delta);
    if (this.mode !== "playing" && this.mode !== "clearing") return;
    this.run.time += delta;
    const now = this.run.time;
    if (this.run.weapon !== "single" && now >= this.run.weaponUntil) this.run.weapon = "single";
    if (now - this.run.lastKill >= 3200) this.run.combo = 0;
    this.player.setAlpha(now < this.run.invulnerableUntil ? (Math.floor(now / 90) % 2 ? 0.4 : 1) : 1);
    this.shieldRing.setPosition(this.player.x, this.player.y).setVisible(this.run.shield > 0);
    const direction = Number(this.direction.right) - Number(this.direction.left);
    if (direction) {
      this.player.setVelocityX(direction * 480);
      this.targetX = this.player.x;
    } else {
      const target = Phaser.Math.Clamp(this.targetX, 32, this.w - 32);
      this.player.setVelocityX(Phaser.Math.Clamp((target - this.player.x) * 15, -650, 650));
    }
    this.player.setAngle(Phaser.Math.Linear(this.player.angle, this.player.body.velocity.x / 60, 0.15));
    if (now > this.nextTrail && !this.reducedMotion) {
      this.engineTrail.explode(2, this.player.x, this.player.y + 31);
      this.nextTrail = now + 40;
    }
    [this.shots, this.hostileShots].forEach((group) => group.getChildren().forEach((shot) => {
      if (shot.active && (shot.y < -60 || shot.y > this.h + 40 || shot.x < -30 || shot.x > this.w + 30)) shot.disableBody(true, true);
    }));
    this.drops.getChildren().forEach((drop) => {
      if (!drop.active) return;
      if (this.mode === "clearing") this.physics.moveToObject(drop, this.player, Math.max(800, this.w / 1.8));
      drop.caption?.setPosition(drop.x, drop.y);
      if (drop.y > this.h + 25) this.retireDrop(drop);
    });
    if (this.mode === "clearing") {
      if (now >= this.clearAt) {
        if (this.run.wave === TOTAL_WAVES) { this.finish(true); return; }
        this.run.wave++;
        if (this.run.wave % 3 === 1) {
          this.run.lives = Math.min(5, this.run.lives + 1);
          this.run.bombs = Math.min(3, this.run.bombs + 1);
        }
        this.prepareWave();
        this.mode = "playing";
        this.bridge.save(this.run);
        this.toast(this.boss ? SECTORS[this.sector].boss : `BØLGE ${this.run.wave} / ${SECTORS[this.sector].name}`, SECTORS[this.sector].color);
        this.bridge.audio.play(this.boss ? "warning" : "wave");
      }
      if (now >= this.nextHud) this.publish();
      return;
    }
    if (now >= this.nextShot) this.fire();
    const active = this.enemies.getChildren().filter((enemy) => enemy.active);
    if (active.length === 0) {
      this.mode = "clearing";
      this.clearAt = now + 2400;
      this.hostileShots.getChildren().forEach((shot) => shot.disableBody(true, true));
      this.beam = null;
      this.beamArt.clear();
      this.beamBody.disableBody(true, true);
      this.run.score += 400 + this.run.wave * 100;
      this.toast("OMRÅDE SIKRET", 0x75e8da);
      this.bridge.audio.play("wave");
      this.bridge.save(this.run);
      return;
    }
    active.forEach((enemy) => {
      if (enemy.flashUntil && now > enemy.flashUntil) { enemy.clearTint(); enemy.flashUntil = 0; }
      if (enemy.kind === "boss") {
        enemy.body.reset(this.w / 2 + Math.sin(now * 0.0007) * (this.w * 0.3), 150 + Math.sin(now * 0.0015) * 18);
        enemy.setTint(this.nextEnemyShot - now < 650 ? 0xffc0a0 : [0xffffff, 0xffc2b3, 0xf5d780][this.sector]);
      } else if (enemy.dive) {
        const t = (now - enemy.dive.start) / 2700;
        if (t >= 1) {
          enemy.dive = null;
          enemy.setAngle(0);
        } else {
          enemy.body.reset(Phaser.Math.Clamp(enemy.dive.x + Math.sin(t * Math.PI * 2) * this.w * 0.16, 28, this.w - 28), enemy.baseY + t * (this.h + 60));
          enemy.setAngle(Math.cos(t * Math.PI * 2) * -22);
        }
      } else {
        enemy.body.reset(enemy.baseX + Math.sin(now * 0.001 + enemy.phase * 0.12) * 24,
          enemy.baseY + Math.sin(now * 0.0016 + enemy.phase) * 9);
      }
    });
    if (now >= this.nextDive && !this.boss) {
      const eligible = active.filter((enemy) => enemy.kind === "wing" && !enemy.dive);
      const diver = eligible[Math.floor(Math.random() * eligible.length)];
      if (diver) diver.dive = { start: now, x: diver.x };
      this.nextDive = now + Math.max(1900, 5000 - this.run.wave * 330);
    }
    if (now >= this.nextEnemyShot) {
      if (this.boss) {
        const phaseTwo = this.boss.hp < this.boss.maxHp * 0.5;
        const count = 5 + this.sector * 2 + (phaseTwo ? 2 : 0);
        const aim = Math.atan2(this.player.x - this.boss.x, this.player.y - this.boss.y);
        for (let i = 0; i < count; i++) this.enemyFire(this.boss, aim + (i - (count - 1) / 2) * 0.19, 170 + this.sector * 20);
        this.boss.clearTint();
        this.nextEnemyShot = now + (phaseTwo ? 1350 : 1900);
      } else {
        const shooters = Phaser.Utils.Array.Shuffle([...active]).slice(0, Math.min(3, 1 + this.sector));
        shooters.forEach((enemy) => this.enemyFire(enemy, Math.atan2(this.player.x - enemy.x, this.player.y - enemy.y), 150 + this.run.wave * 9));
        this.nextEnemyShot = now + Math.max(750, 1550 - this.run.wave * 85);
      }
    }
    this.updateBeam(now);
    this.bridge.audio.tick(now, this.sector);
    if (now >= this.nextHud) this.publish();
  }
}
