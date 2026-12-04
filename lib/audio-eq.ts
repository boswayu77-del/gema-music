import type { CrossfadeSeconds, EqPresetId, EqSettings } from './types';

export interface EqBandDefinition {
  frequency: number;
  label: string;
  shortLabel: string;
  type: BiquadFilterType;
}

export const EQ_BANDS: readonly EqBandDefinition[] = [
  { frequency: 60, label: 'Sub Bass', shortLabel: '60Hz', type: 'lowshelf' },
  { frequency: 230, label: 'Bass', shortLabel: '230Hz', type: 'peaking' },
  { frequency: 910, label: 'Mid', shortLabel: '910Hz', type: 'peaking' },
  { frequency: 3600, label: 'Vokal', shortLabel: '3.6kHz', type: 'peaking' },
  { frequency: 14000, label: 'Treble', shortLabel: '14kHz', type: 'highshelf' },
] as const;

export interface EqPresetDefinition {
  id: Exclude<EqPresetId, 'custom'>;
  label: string;
  description: string;
  bands: [number, number, number, number, number];
}

export const EQ_PRESETS: readonly EqPresetDefinition[] = [
  {
    id: 'flat',
    label: 'Datar (Flat)',
    description: 'Respons audio asli tanpa perubahan',
    bands: [0, 0, 0, 0, 0],
  },
  {
    id: 'bass',
    label: 'Bass Boost',
    description: 'Dentuman frekuensi rendah lebih dalam',
    bands: [6, 4.5, 0, -1, 1.5],
  },
  {
    id: 'vocal',
    label: 'Vokal Jernih',
    description: 'Menonjolkan suara vokal & kejernihan lirik',
    bands: [-2, -1, 2.5, 4.5, 2],
  },
  {
    id: 'acoustic',
    label: 'Akustik',
    description: 'Hangat & natural untuk gitar dan piano',
    bands: [2, 1.5, 1, 2.5, 3],
  },
  {
    id: 'late_night',
    label: 'Malam Santai',
    description: 'Lembut & nyaman di volume pelan',
    bands: [3, 2, -1.5, -1, -2],
  },
  {
    id: 'electronic',
    label: 'Elektronik',
    description: 'Punchy bass dan kilau treble tinggi',
    bands: [5, 2.5, -1, 2, 4.5],
  },
] as const;

export const CROSSFADE_OPTIONS: readonly CrossfadeSeconds[] = [0, 3, 5, 8, 12];

export const DEFAULT_EQ_SETTINGS: EqSettings = {
  preset: 'flat',
  bands: [0, 0, 0, 0, 0],
};

export function clampEqGain(db: number): number {
  if (!Number.isFinite(db)) return 0;
  return Math.max(-12, Math.min(12, Math.round(db * 2) / 2));
}

export function applyEqPreset(presetId: Exclude<EqPresetId, 'custom'>): EqSettings {
  const found = EQ_PRESETS.find((p) => p.id === presetId) || EQ_PRESETS[0];
  return {
    preset: found.id,
    bands: [...found.bands] as [number, number, number, number, number],
  };
}

export function updateEqBand(
  current: EqSettings,
  bandIndex: number,
  db: number
): EqSettings {
  if (bandIndex < 0 || bandIndex >= 5) return current;
  const nextBands = [...current.bands] as [number, number, number, number, number];
  nextBands[bandIndex] = clampEqGain(db);
  return {
    preset: 'custom',
    bands: nextBands,
  };
}

export function isEqActive(settings: EqSettings): boolean {
  return settings.bands.some((db) => Math.abs(db) >= 0.25);
}

export function sanitizeEqSettings(raw: unknown): EqSettings {
  if (!raw || typeof raw !== 'object') return DEFAULT_EQ_SETTINGS;
  const obj = raw as Partial<EqSettings>;
  const bandsRaw = Array.isArray(obj.bands) ? obj.bands : null;
  if (!bandsRaw || bandsRaw.length !== 5) return DEFAULT_EQ_SETTINGS;

  const bands: [number, number, number, number, number] = [
    clampEqGain(Number(bandsRaw[0])),
    clampEqGain(Number(bandsRaw[1])),
    clampEqGain(Number(bandsRaw[2])),
    clampEqGain(Number(bandsRaw[3])),
    clampEqGain(Number(bandsRaw[4])),
  ];

  const validPresets: EqPresetId[] = [
    'flat',
    'bass',
    'vocal',
    'acoustic',
    'late_night',
    'electronic',
    'custom',
  ];
  const preset: EqPresetId = validPresets.includes(obj.preset as EqPresetId)
    ? (obj.preset as EqPresetId)
    : 'custom';

  return { preset, bands };
}

export function sanitizeCrossfade(raw: unknown): CrossfadeSeconds {
  const num = Number(raw);
  if (num === 3 || num === 5 || num === 8 || num === 12) return num;
  return 0;
}

/**
 * Computes a smooth Apple Music-style volume multiplier for crossfade transitions:
 * - Gently ramps in during the first `min(2.5, crossfadeSeconds)` seconds of a track.
 * - Smoothly fades out across the last `crossfadeSeconds` seconds of a track.
 * Works identically on both HTML5 <audio> and YouTube IFrame engines.
 */
export function computeCrossfadeGain(
  currentTime: number,
  duration: number,
  crossfadeSeconds: CrossfadeSeconds
): number {
  if (crossfadeSeconds <= 0) return 1;
  if (!Number.isFinite(currentTime) || !Number.isFinite(duration)) return 1;
  if (duration <= crossfadeSeconds * 2 + 2) return 1;

  const fadeInWindow = Math.min(2.5, crossfadeSeconds);
  const remaining = duration - currentTime;

  if (currentTime >= 0 && currentTime < fadeInWindow) {
    const ratio = currentTime / fadeInWindow;
    // Equal-power-like ease-out curve from 0.15 -> 1.0
    return Math.min(1, Math.max(0.15, 0.15 + 0.85 * Math.sin((ratio * Math.PI) / 2)));
  }

  if (remaining > 0 && remaining <= crossfadeSeconds) {
    const ratio = remaining / crossfadeSeconds;
    // Smooth cosine fade down to 0.06 so track transition feels seamless
    return Math.min(1, Math.max(0.06, 0.06 + 0.94 * Math.sin((ratio * Math.PI) / 2)));
  }

  return 1;
}
