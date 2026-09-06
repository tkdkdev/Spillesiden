export function createAudio(settings) {
  let context;
  let master;
  let nextBeat = 0;
  let step = 0;
  let destroyed = false;
  const voices = new Set();

  function unlock() {
    if (destroyed) return;
    try {
      context ??= new window.AudioContext();
      if (!master) {
        master = context.createGain();
        master.gain.value = 0.32;
        const compressor = context.createDynamicsCompressor();
        master.connect(compressor);
        compressor.connect(context.destination);
      }
      if (context.state === "suspended") context.resume().catch(() => {});
    } catch { /* Sound support must not prevent a mission from starting. */ }
  }

  function tone(frequency, duration, volume, type = "triangle", ratio = 0.7) {
    if (!context || context.state !== "running" || !master || voices.size > 28) return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(30, frequency * ratio), now + duration);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    oscillator.connect(gain);
    gain.connect(master);
    voices.add(oscillator);
    oscillator.onended = () => { voices.delete(oscillator); oscillator.disconnect(); gain.disconnect(); };
    oscillator.start();
    oscillator.stop(now + duration + 0.01);
  }

  const effects = {
    shoot: () => tone(740, 0.045, 0.045, "triangle", 0.4),
    laser: () => tone(1150, 0.08, 0.055, "sawtooth", 0.28),
    hit: () => tone(320, 0.05, 0.06, "square"),
    explode: () => { tone(95, 0.21, 0.21, "sawtooth", 0.35); tone(220, 0.08, 0.09, "square", 0.2); },
    hurt: () => tone(145, 0.3, 0.2, "sawtooth", 0.25),
    pickup: () => { tone(660, 0.22, 0.1, "sine", 1.5); tone(990, 0.28, 0.055, "triangle", 1.33); },
    bomb: () => { tone(75, 0.65, 0.28, "sawtooth", 0.4); tone(170, 0.4, 0.12, "triangle", 0.3); },
    wave: () => { tone(440, 0.32, 0.07, "sine", 1.5); tone(660, 0.4, 0.05, "sine", 1.5); },
    warning: () => tone(180, 0.3, 0.12, "square", 1.02),
  };
  return {
    unlock,
    play(name) { if (settings.sound) effects[name]?.(); },
    tick(time, sector) {
      if (!settings.music || time < nextBeat) return;
      nextBeat = time + 230;
      const pattern = [0, 0, 7, 12, 0, 3, 10, 7];
      const root = [82.41, 98, 110][sector];
      tone(root * 2 ** (pattern[step % 8] / 12), 0.18, 0.045, "triangle", 1);
      if (step % 4 === 0) tone(90, 0.09, 0.05, "sine", 0.4);
      step++;
    },
    silence() { for (const voice of voices) { try { voice.stop(); } catch {} } nextBeat = 0; },
    destroy() { destroyed = true; this.silence(); context?.close().catch(() => {}); },
  };
}
