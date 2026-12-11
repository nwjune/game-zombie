import type { SoundCueType } from '../../shared/zombieTypes';

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

function playTone(
  freq: number,
  durationSec: number,
  type: OscillatorType = 'sine',
  gainVal = 0.14,
  delaySec = 0
) {
  const ctx = getCtx();
  if (!ctx) return;

  const start = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  gain.gain.setValueAtTime(0.001, start);
  gain.gain.exponentialRampToValueAtTime(gainVal, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, start + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + durationSec + 0.02);
}

export function playSoundCue(cue: SoundCueType, muted: boolean): void {
  if (muted) return;
  try {
    switch (cue) {
      case 'join':
        playTone(587.33, 0.11, 'sine', 0.08, 0);
        playTone(880, 0.14, 'sine', 0.08, 0.08);
        break;
      case 'phase_start':
        playTone(440, 0.14, 'triangle', 0.14, 0);
        playTone(554.37, 0.14, 'triangle', 0.14, 0.12);
        playTone(659.25, 0.25, 'triangle', 0.16, 0.24);
        break;
      case 'tick_urgent':
        playTone(920, 0.08, 'square', 0.06, 0);
        break;
      case 'settle_alarm':
        playTone(523.25, 0.18, 'sawtooth', 0.1, 0);
        playTone(392, 0.22, 'sawtooth', 0.1, 0.18);
        playTone(523.25, 0.26, 'triangle', 0.12, 0.38);
        break;
      case 'cure':
        playTone(523.25, 0.12, 'sine', 0.12, 0);
        playTone(659.25, 0.12, 'sine', 0.12, 0.1);
        playTone(1046.5, 0.26, 'sine', 0.14, 0.2);
        break;
      case 'gameover':
        playTone(392, 0.2, 'triangle', 0.15, 0);
        playTone(523.25, 0.2, 'triangle', 0.15, 0.18);
        playTone(659.25, 0.2, 'triangle', 0.15, 0.36);
        playTone(783.99, 0.45, 'triangle', 0.18, 0.54);
        break;
    }
  } catch {
    // ignore WebAudio restriction errors before user gesture
  }
}
