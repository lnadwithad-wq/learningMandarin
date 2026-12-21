/**
 * 2-Tier Chinese Audio & TTS Controller
 * - Tier 1: Static MP3 tracks (resolved via import.meta.env.BASE_URL)
 * - Tier 2: On-demand Chinese TTS (zh-CN) respecting global playback speed
 */

export type AudioSpeed = 0.75 | 1 | 1.25;

let currentSpeed: AudioSpeed = 1;
let cachedZhVoice: SpeechSynthesisVoice | null = null;

export function setGlobalAudioSpeed(speed: AudioSpeed): void {
  currentSpeed = speed;
}

export function getGlobalAudioSpeed(): AudioSpeed {
  return currentSpeed;
}

export function resolveAssetUrl(relativePath: string): string {
  const clean = relativePath.replace(/^\/+/, '');
  const base = import.meta.env.BASE_URL || './';
  return `${base}${clean}`;
}

function pickBestChineseVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return cachedZhVoice;

  const preferred = [
    /Microsoft Xiaoxiao/i,
    /Microsoft Yunxi/i,
    /Ting-Ting/i,
    /Tingting/i,
    /Google 普通话/i,
    /zh-CN/i,
    /zh_CN/i,
    /^zh/i,
  ];
  for (const rx of preferred) {
    const hit = voices.find((v) => rx.test(v.name) || rx.test(v.lang));
    if (hit) {
      cachedZhVoice = hit;
      return hit;
    }
  }
  return null;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  window.speechSynthesis.onvoiceschanged = () => {
    pickBestChineseVoice();
  };
}

export function stopChineseTts(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export function speakChinese(text: string, speedOverride?: number): void {
  if (!text || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'zh-CN';
    const voice = pickBestChineseVoice();
    if (voice) utter.voice = voice;
    utter.rate = speedOverride ?? currentSpeed;
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore
  }
}
