import Phaser from "phaser";
import { ArrowLeft, ArrowRight, Bomb, Crosshair, Heart, Music2, Pause, Play, RotateCcw, Shield, Volume2, VolumeX, createElement } from "lucide";
import { StarfallScene } from "./starfall-scene.js";
import { createAudio } from "./starfall-audio.js";
import { readProgress, SECTORS, STORAGE_KEY, TOTAL_WAVES } from "./starfall-model.js";
import "./starfall.css";

export function mount(root) {
  let settings;
  try { settings = readProgress(JSON.parse(localStorage.getItem(STORAGE_KEY))); }
  catch { settings = readProgress(); }
  let scene;
  let disposed = false;
  const controller = new AbortController();
  const audio = createAudio(settings);
  const icon = (shape) => createElement(shape, { width: 20, height: 20, "aria-hidden": "true", "stroke-width": 1.7 }).outerHTML;
  const tool = (id, title, shape) => `<button type="button" id="sf-${id}" class="sf-tool" title="${title}" aria-label="${title}">${icon(shape)}</button>`;
  root.innerHTML = `
    <div class="sf-shell">
      <header class="sf-header">
        <a class="sf-home sf-tool" title="Tilbage til GameDeck" aria-label="Tilbage til GameDeck">${icon(ArrowLeft)}</a>
        <div class="sf-wordmark">STAR<span>FALL</span><small>GAMEDECK / ARCADE</small></div>
        <span class="sf-best">REKORD<strong id="sf-best">${settings.bestScore.toLocaleString("da-DK")}</strong></span>
      </header>
      <div class="sf-hud">
        <div class="sf-score"><small>SCORE</small><strong id="sf-score">0</strong><span id="sf-combo">×1</span></div>
        <div class="sf-sector"><small id="sf-sector">OUTER RIM</small><strong id="sf-wave">01 <span>/ 09</span></strong></div>
        <div class="sf-hull">${icon(Heart)}<strong id="sf-lives">4</strong><span class="sf-shields">${icon(Shield)}<b id="sf-shields">0</b></span></div>
      </div>
      <div class="sf-stage">
        <div class="sf-canvas"></div>
        <div class="sf-boss" hidden><div><span id="sf-boss-name"></span><small>CORE</small></div><progress id="sf-boss-health" max="100" value="100" aria-label="Bossens resterende energi"></progress></div>
        <div class="sf-overlay" data-state="loading">
          <p class="sf-kicker" id="sf-kicker">FLIGHT SYSTEM</p>
          <h2 id="sf-title">STARFALL</h2>
          <p id="sf-subtitle">Forbindelse til rumskibet…</p>
          <div id="sf-result" class="sf-result" hidden></div>
          <button type="button" id="sf-launch" disabled>${icon(Play)}<span>Start mission</span></button>
          <div class="sf-mission"><span>03 SEKTORER</span><i></i><span>09 BØLGER</span><i></i><span>01 PILOT</span></div>
        </div>
      </div>
      <footer class="sf-controls">
        <div class="sf-weapon">${icon(Crosshair)}<span><small>VÅBEN</small><strong id="sf-weapon">PULSE</strong></span><progress id="sf-weapon-time" value="0" max="12000" aria-label="Resterende tid på våbenbonus"></progress></div>
        <div class="sf-movement">${tool("left", "Flyt til venstre (← / A)", ArrowLeft)}${tool("right", "Flyt til højre (→ / D)", ArrowRight)}</div>
        <button type="button" id="sf-bomb" class="sf-bomb" title="Bombe (B / X)" aria-label="Brug bombe">${icon(Bomb)}<b id="sf-bombs">2</b></button>
        <div class="sf-actions">${tool("pause", "Pause (P)", Pause)}${tool("reset", "Ny mission (R)", RotateCcw)}${tool("sound", "Lydeffekter", Volume2)}${tool("music", "Musik", Music2)}</div>
      </footer>
      <div class="sf-signal"><span id="sf-status" role="status" aria-live="polite">SYSTEM ONLINE</span><span>SF-01 / INTERCEPTOR</span></div>
    </div>`;
  const el = (name) => root.querySelector(`#sf-${name}`);
  root.querySelector(".sf-home").href = window.location.pathname;
  const stage = root.querySelector(".sf-canvas");
  const overlay = root.querySelector(".sf-overlay");
  const focus = () => stage.querySelector("canvas")?.focus({ preventScroll: true });
  const text = (name, value) => { const node = el(name); if (node.textContent !== String(value)) node.textContent = String(value); };

  function save(run = scene?.run) {
    if (run) {
      settings.bestScore = Math.max(settings.bestScore, run.score);
      settings.highestWave = Math.max(settings.highestWave, run.wave);
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
      window.dispatchEvent(new CustomEvent("gamedeck:progress"));
    } catch { /* Storage is optional, including in private browsing. */ }
  }

  function showOverlay(state, run) {
    if (disposed) return;
    overlay.hidden = !state;
    if (!state) return;
    overlay.dataset.state = state;
    const views = {
      ready: ["SECTOR 01 / OUTER RIM", "STARFALL", "Der er kun én vej hjem. Gennem flåden.", "Start mission"],
      paused: ["MISSION SAT PÅ PAUSE", "STANDBY", "Dit rumskib venter.", "Fortsæt"],
      lost: ["SIGNAL MISTET", "FLYV IGEN", "Flåden er derude endnu.", "Ny mission"],
      won: ["ALLE SEKTORER SIKRET", "VELKOMMEN HJEM", "Du brød gennem hele flåden.", "Spil igen"],
    };
    const [kicker, title, subtitle, button] = views[state];
    text("kicker", kicker); text("title", title); text("subtitle", subtitle);
    el("launch").querySelector("span").textContent = button;
    el("launch").disabled = false;
    el("result").hidden = !run;
    if (run) el("result").innerHTML = `<span><small>SCORE</small><b>${run.score.toLocaleString("da-DK")}</b></span><span><small>BØLGE</small><b>${run.wave}/${TOTAL_WAVES}</b></span><span><small>BEDSTE COMBO</small><b>${run.maxCombo}</b></span>`;
    if (state !== "ready") el("launch").focus({ preventScroll: true });
  }

  function hud(run) {
    if (disposed) return;
    const sector = SECTORS[Math.floor((run.wave - 1) / 3)];
    text("score", run.score.toLocaleString("da-DK"));
    text("best", Math.max(settings.bestScore, run.score).toLocaleString("da-DK"));
    text("combo", `×${Math.min(5, 1 + Math.floor(run.combo / 5))}`);
    text("lives", run.lives); text("bombs", run.bombs); text("shields", run.shield);
    text("sector", sector.name);
    const wave = String(run.wave).padStart(2, "0");
    if (el("wave").dataset.wave !== wave) { el("wave").innerHTML = `${wave} <span>/ 09</span>`; el("wave").dataset.wave = wave; }
    const remaining = Math.max(0, run.weaponUntil - run.time);
    text("weapon", run.weapon === "single" ? "PULSE" : run.weapon === "laser" ? "LASER" : "DOBBELT");
    el("weapon-time").value = run.weapon === "single" ? 0 : Math.min(12000, remaining);
    el("weapon-time").title = `${Math.ceil(remaining / 1000)} sekunder`;
    el("bomb").disabled = run.bombs === 0 || run.mode !== "playing";
    el("pause").disabled = !["playing", "clearing", "paused"].includes(run.mode);
    const pauseLabel = run.mode === "paused" ? "Fortsæt (P)" : "Pause (P)";
    if (el("pause").title !== pauseLabel) {
      el("pause").title = pauseLabel;
      el("pause").setAttribute("aria-label", pauseLabel);
      el("pause").innerHTML = icon(run.mode === "paused" ? Play : Pause);
    }
    const boss = root.querySelector(".sf-boss");
    boss.hidden = !run.bossHp;
    if (run.bossHp) {
      text("boss-name", sector.boss);
      el("boss-health").max = run.bossMaxHp;
      el("boss-health").value = run.bossHp;
    }
    text("status", ({ ready: "SYSTEM ONLINE", playing: "MISSION AKTIV", paused: "STANDBY", clearing: "OMRÅDE SIKRET", lost: "SIGNAL MISTET", won: "MISSION FULDFØRT" })[run.mode]);
    if (import.meta.env.DEV) {
      root.dataset.starfall = JSON.stringify({ ...run, time: Math.round(run.time), playerX: Math.round(scene?.player?.x ?? 0),
        bullets: scene?.hostileShots.countActive(true) ?? 0 });
    }
  }

  const dimensions = () => {
    const height = stage.clientHeight < 280 ? 520 : 760;
    return { width: Math.round(height * stage.clientWidth / Math.max(1, stage.clientHeight)), height };
  };
  const gameScene = new StarfallScene({ ready(readyScene) {
    if (disposed) return;
    scene = readyScene;
    if (import.meta.env.DEV) root.starfallScene = scene;
    const canvas = stage.querySelector("canvas");
    canvas.tabIndex = 0;
    canvas.setAttribute("aria-label", "Starfall spillefelt. Flyt med piletaster eller A og D. Bombe med B. Pause med P.");
    canvas.setAttribute("role", "img");
    showOverlay("ready");
    scene.publish();
  }, overlay: showOverlay, hud, save, audio, focus });
  const game = new Phaser.Game({ type: Phaser.AUTO, parent: stage, ...dimensions(), backgroundColor: "#080f17",
    resolution: Math.min(window.devicePixelRatio || 1, 2), banner: false,
    physics: { default: "arcade", arcade: { gravity: { x: 0, y: 0 }, debug: false } },
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    input: { keyboard: false }, audio: { noAudio: true }, scene: gameScene });
  const resize = new ResizeObserver(() => {
    if (disposed || !scene) return;
    const { width, height } = dimensions();
    if (width !== scene.w || height !== scene.h) { game.scale.setGameSize(width, height); scene.resize(width, height); }
  });
  resize.observe(stage);
  const on = (target, event, handler) => target.addEventListener(event, handler, { signal: controller.signal });
  const pause = () => { if (scene?.mode === "paused") scene.resume(); else scene?.pause(); };
  on(el("launch"), "click", () => scene?.start());
  on(el("pause"), "click", pause);
  on(el("reset"), "click", () => scene?.start());
  on(el("bomb"), "click", () => { scene?.bomb(); focus(); });
  function soundButtons() {
    el("sound").innerHTML = icon(settings.sound ? Volume2 : VolumeX);
    el("sound").setAttribute("aria-pressed", String(settings.sound));
    el("music").setAttribute("aria-pressed", String(settings.music));
  }
  for (const type of ["sound", "music"]) on(el(type), "click", () => {
    settings[type] = !settings[type];
    audio.unlock(); audio.silence(); soundButtons(); save(); focus();
  });
  soundButtons();
  for (const direction of ["left", "right"]) {
    const button = el(direction);
    on(button, "pointerdown", (event) => {
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      if (scene) scene.direction[direction] = true;
      focus();
    });
    for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) on(button, event, () => { if (scene) scene.direction[direction] = false; });
  }
  on(window, "keydown", (event) => {
    if (!scene || event.target?.closest?.("input,select,textarea")) return;
    const key = event.key.toLowerCase();
    if (event.target?.closest?.("button,a") && !["p", "r", "b", "x"].includes(key)) return;
    if (!["arrowleft", "arrowright", "a", "d", "p", "b", "x", "r", " ", "enter"].includes(key)) return;
    event.preventDefault();
    if (["arrowleft", "a"].includes(key)) scene.direction.left = true;
    else if (["arrowright", "d"].includes(key)) scene.direction.right = true;
    else if (!event.repeat) {
      if (key === "p") pause();
      else if (key === "b" || key === "x") scene.bomb();
      else if (key === "r") scene.start();
      else if (["ready", "lost", "won", "paused"].includes(scene.mode)) scene.start();
    }
  });
  on(window, "keyup", (event) => {
    if (!scene) return;
    if (["ArrowLeft", "a", "A"].includes(event.key)) scene.direction.left = false;
    if (["ArrowRight", "d", "D"].includes(event.key)) scene.direction.right = false;
  });
  on(window, "blur", () => scene?.pause());
  on(document, "visibilitychange", () => { if (document.hidden) scene?.pause(); });
  on(window, "pagehide", () => save());
  on(window, "gamedeck:before-navigation", () => save());
  return () => {
    disposed = true;
    if (import.meta.env.DEV) delete root.starfallScene;
    save(); controller.abort(); resize.disconnect(); audio.destroy(); game.destroy(true);
  };
}
