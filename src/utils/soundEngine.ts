let sharedCtx: AudioContext | null = null;
let globalSoundEnabled = true;

const ASCENDING_SCALE_HZ = [
  130.81, 146.83, 164.81, 174.61, 196.0, 220.0, 246.94,
  261.63, 293.66, 329.63, 349.23, 392.0, 440.0, 493.88,
  523.25, 587.33, 659.25, 698.46, 783.99, 880.0, 987.77, 1046.5,
];

export function setGlobalSoundEnabled(enabled: boolean): void {
  globalSoundEnabled = enabled;
}

export function isGlobalSoundEnabled(): boolean {
  return globalSoundEnabled;
}

function getCtx(): AudioContext | null {
  if (!globalSoundEnabled) return null;
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!sharedCtx) sharedCtx = new Ctx();
    if (sharedCtx.state === 'suspended') {
      sharedCtx.resume().catch(() => {});
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

export function playPop(): void {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.034);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.045);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  } catch {
    // ignore
  }
}

export function playCorrect(): void {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      const now = ctx.currentTime + i * 0.06;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.13, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.32);
    });
  } catch {
    // ignore
  }
}

export function playWrong(): void {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(145, now + 0.14);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.1, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  } catch {
    // ignore
  }
}

export function playScaleNote(stepIndex: number, totalSteps: number): void {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const maxIdx = ASCENDING_SCALE_HZ.length - 1;
    const count = Math.max(1, totalSteps);
    const startIdx = Math.max(0, maxIdx - count);
    const noteIdx =
      count <= ASCENDING_SCALE_HZ.length
        ? Math.min(maxIdx, startIdx + stepIndex)
        : Math.min(maxIdx, Math.round((stepIndex / Math.max(1, count - 1)) * maxIdx));

    const freq = ASCENDING_SCALE_HZ[noteIdx];
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.15, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.32);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.34);
  } catch {
    // ignore
  }
}

export function playCelebration(): void {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    chord.forEach((freq, i) => {
      const now = ctx.currentTime + i * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.13, now + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.48);
    });
  } catch {
    // ignore
  }
}

export function playTierFanfare(tier: 'S' | 'A' | 'B' | 'C'): void {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const sequences: Record<'S' | 'A' | 'B' | 'C', { notes: number[]; step: number; dur: number }> = {
      S: { notes: [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5], step: 0.068, dur: 0.52 },
      A: { notes: [523.25, 659.25, 783.99, 1046.5], step: 0.075, dur: 0.42 },
      B: { notes: [440.0, 523.25, 659.25], step: 0.085, dur: 0.36 },
      C: { notes: [392.0, 440.0], step: 0.11, dur: 0.32 },
    };
    const { notes, step, dur } = sequences[tier];
    notes.forEach((freq, i) => {
      const now = ctx.currentTime + i * step;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = tier === 'C' ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(tier === 'S' ? 0.14 : 0.11, now + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.04);
    });
  } catch {
    // ignore
  }
}
