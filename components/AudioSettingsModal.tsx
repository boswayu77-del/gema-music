'use client';

import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  AudioWaveform,
  Info,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  CROSSFADE_OPTIONS,
  EQ_BANDS,
  EQ_PRESETS,
  isEqActive,
} from '@/lib/audio-eq';
import { usePlayer } from './PlayerContext';

export default function AudioSettingsModal() {
  const {
    audioSettingsOpen,
    closeAudioSettings,
    audioEngine,
    eqSettings,
    crossfadeSeconds,
    setEqPreset,
    setEqBandGain,
    resetEq,
    setCrossfadeSeconds,
  } = usePlayer();

  useEffect(() => {
    if (!audioSettingsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeAudioSettings();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [audioSettingsOpen, closeAudioSettings]);

  if (!audioSettingsOpen || typeof document === 'undefined') return null;

  const eqModified = isEqActive(eqSettings);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Equalizer dan Crossfade Audio"
      data-testid="audio-settings-modal"
      className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
      onClick={closeAudioSettings}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-[#16161D]/96 border border-white/[0.14] shadow-[0_28px_80px_rgba(0,0,0,0.8)] p-6 space-y-6"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#FA243C]/18 border border-[#FA243C]/30 flex items-center justify-center text-[#FA243C] shrink-0">
              <SlidersHorizontal className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-white tracking-tight">
                Audio & Equalizer
              </h2>
              <p className="text-xs text-white/55">
                Atur karakter suara 5-band dan transisi antar lagu
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeAudioSettings}
            aria-label="Tutup pengaturan audio"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-white/75 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Presets */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-white/60">
              Preset Equalizer
            </h3>
            {eqModified && (
              <button
                type="button"
                onClick={resetEq}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#FA243C] hover:text-[#FF5568] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                Reset
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {EQ_PRESETS.map((preset) => {
              const active = eqSettings.preset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setEqPreset(preset.id)}
                  className={`px-3 py-2.5 rounded-xl text-left transition-colors border cursor-pointer ${
                    active
                      ? 'bg-[#FA243C] border-[#FA243C] text-white shadow-[0_8px_22px_rgba(250,36,60,0.3)]'
                      : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/[0.08] text-white/80 hover:text-white'
                  }`}
                >
                  <p className="text-xs font-semibold truncate">{preset.label}</p>
                  <p
                    className={`mt-0.5 text-[11px] truncate ${
                      active ? 'text-white/85' : 'text-white/45'
                    }`}
                  >
                    {preset.description}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* 5-Band Interactive Sliders */}
        <section className="rounded-2xl bg-white/[0.04] border border-white/[0.08] p-4 space-y-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-white/75">
              Frekuensi 5-Band
            </span>
            <span className="font-mono text-white/45 tabular-nums">
              {eqSettings.preset === 'custom' ? 'Kustom' : EQ_PRESETS.find((p) => p.id === eqSettings.preset)?.label}
            </span>
          </div>

          <div className="space-y-3">
            {EQ_BANDS.map((band, idx) => {
              const val = eqSettings.bands[idx] ?? 0;
              const pct = ((val + 12) / 24) * 100;
              return (
                <div
                  key={band.frequency}
                  className="grid grid-cols-[64px_1fr_48px] items-center gap-3"
                >
                  <div>
                    <p className="text-xs font-semibold text-white/90 tabular-nums">
                      {band.shortLabel}
                    </p>
                    <p className="text-[10px] text-white/45">{band.label}</p>
                  </div>

                  <div className="relative h-7 flex items-center">
                    <div className="w-full h-1.5 rounded-full bg-white/[0.14] overflow-hidden relative">
                      {/* Center 0dB marker */}
                      <span
                        aria-hidden="true"
                        className="absolute left-1/2 top-0 bottom-0 w-px bg-white/30"
                      />
                      <div
                        className="h-full bg-[#FA243C] rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <input
                      type="range"
                      min={-12}
                      max={12}
                      step={0.5}
                      value={val}
                      onChange={(e) =>
                        setEqBandGain(idx, Number(e.target.value))
                      }
                      aria-label={`Gain ${band.label} ${band.shortLabel}`}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                  </div>

                  <span
                    className={`text-xs font-mono tabular-nums text-right ${
                      val !== 0 ? 'text-white font-semibold' : 'text-white/45'
                    }`}
                  >
                    {val > 0 ? `+${val}` : val} dB
                  </span>
                </div>
              );
            })}
          </div>

          {audioEngine === 'yt' && (
            <div className="pt-2 border-t border-white/[0.08] flex items-start gap-2 text-[11px] text-white/55 leading-relaxed">
              <Info className="w-3.5 h-3.5 text-white/45 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Filter 5-band aktif otomatis saat aliran audio langsung berjalan.
                Crossfade di bawah tetap bekerja di semua mode pemutar.
              </span>
            </div>
          )}
        </section>

        {/* Crossfade Setting */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AudioWaveform className="w-4 h-4 text-[#FA243C]" aria-hidden="true" />
              <h3 className="text-sm font-bold text-white">Crossfade</h3>
            </div>
            <span className="text-xs font-mono tabular-nums text-white/55">
              {crossfadeSeconds === 0 ? 'Mati' : `${crossfadeSeconds} detik`}
            </span>
          </div>
          <p className="text-xs text-white/55 leading-relaxed">
            Memperhalus pergantian lagu dengan menurunkan volume di akhir lagu
            dan menaikkannya perlahan di awal lagu berikutnya.
          </p>

          <div className="grid grid-cols-5 gap-2">
            {CROSSFADE_OPTIONS.map((sec) => {
              const active = crossfadeSeconds === sec;
              return (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setCrossfadeSeconds(sec)}
                  className={`py-2.5 rounded-xl text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                    active
                      ? 'bg-white text-[#0B0B0E]'
                      : 'bg-white/[0.06] hover:bg-white/[0.12] text-white/75 hover:text-white border border-white/[0.07]'
                  }`}
                >
                  {sec === 0 ? 'Mati' : `${sec}d`}
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>,
    document.body
  );
}
