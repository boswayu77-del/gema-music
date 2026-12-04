'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Download, X } from 'lucide-react';
import { usePlayer } from './PlayerContext';
import ArtworkImage from './ArtworkImage';

const CARD_THEMES = [
  { id: 'crimson', label: 'Crimson', colors: ['#6B1628', '#25101D', '#0D0C12'] },
  { id: 'midnight', label: 'Tengah Malam', colors: ['#1D325E', '#131D36', '#0B0D14'] },
  { id: 'emerald', label: 'Hutan', colors: ['#18473F', '#102624', '#0B0F10'] },
  { id: 'violet', label: 'Senja', colors: ['#482366', '#211433', '#0D0B12'] },
] as const;

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export default function LyricsShareModal() {
  const { currentTrack, lyrics, lyricsShareOpen, closeLyricsShare, showToast } =
    usePlayer();

  const vocalLines = useMemo(
    () => (lyrics?.lines || []).filter((l) => !l.isInterlude && l.text.trim()),
    [lyrics]
  );

  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    vocalLines.slice(0, 3).map((l) => l.id)
  );
  const [themeId, setThemeId] =
    useState<(typeof CARD_THEMES)[number]['id']>('crimson');

  useEffect(() => {
    if (!lyricsShareOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeLyricsShare();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lyricsShareOpen, closeLyricsShare]);

  if (typeof document === 'undefined' || !lyricsShareOpen || !currentTrack) {
    return null;
  }

  const effectiveSelected = vocalLines.filter((l) =>
    selectedIds.includes(l.id)
  );
  const activeLines =
    effectiveSelected.length > 0 ? effectiveSelected : vocalLines.slice(0, 2);
  const theme =
    CARD_THEMES.find((t) => t.id === themeId) || CARD_THEMES[0];

  const toggleLine = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        if (prev.length <= 1) return prev;
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  const handleCopyText = () => {
    const quote = activeLines.map((l) => l.text).join('\n');
    const text = `"${quote}"\n— ${currentTrack.title} · ${currentTrack.artist} (GemaMusic)`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => showToast('Kutipan lirik disalin'))
        .catch(() => showToast('Gagal menyalin kutipan'));
    }
  };

  const handleDownloadCard = () => {
    const size = 1080;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Rich Apple Music gradient backdrop
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, theme.colors[0]);
    grad.addColorStop(0.55, theme.colors[1]);
    grad.addColorStop(1, theme.colors[2]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Subtle radial light bloom
    const glow = ctx.createRadialGradient(220, 200, 40, 220, 200, 680);
    glow.addColorStop(0, 'rgba(255,255,255,0.14)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, size, size);

    // Glass frame inset
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 2;
    ctx.strokeRect(48, 48, size - 96, size - 96);

    // Selected lyric lines
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 54px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textBaseline = 'top';

    const maxTextWidth = size - 192;
    let y = 160;
    for (const line of activeLines) {
      const wrapped = wrapCanvasText(ctx, line.text, maxTextWidth);
      for (const row of wrapped) {
        if (y > 760) break;
        ctx.fillText(row, 96, y);
        y += 72;
      }
      y += 22;
    }

    // Bottom metadata footer
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(96, 864, size - 192, 1.5);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 34px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(currentTrack.title.slice(0, 40), 96, 896);

    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = '500 26px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(currentTrack.artist.slice(0, 46), 96, 944);

    ctx.fillStyle = '#FA243C';
    ctx.font = '700 26px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('GemaMusic', size - 96, 922);

    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.download = `gemamusic-lirik-${currentTrack.videoId}.png`;
    link.href = dataUrl;
    link.click();
    showToast('Kartu lirik diunduh sebagai PNG');
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
      role="presentation"
      onClick={closeLyricsShare}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Bagikan kartu kutipan lirik"
        data-testid="lyrics-share-modal"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-3xl bg-[#16161D]/98 border border-white/[0.13] shadow-[0_32px_90px_rgba(0,0,0,0.8)] overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.08] shrink-0">
          <div>
            <h2 className="text-base font-bold text-white tracking-tight">
              Bagikan Kartu Lirik
            </h2>
            <p className="text-xs text-white/50 mt-0.5">
              Pilih hingga 4 baris lirik untuk membuat kartu estetik
            </p>
          </div>
          <button
            type="button"
            onClick={closeLyricsShare}
            aria-label="Tutup bagikan lirik"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full text-white/60 hover:text-white hover:bg-white/[0.1] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* Left: Live Card Preview */}
          <div className="md:col-span-6 space-y-4">
            <div
              className="aspect-square w-full rounded-2xl p-6 flex flex-col justify-between border border-white/[0.14] shadow-2xl"
              style={{
                background: `linear-gradient(135deg, ${theme.colors[0]}, ${theme.colors[1]} 58%, ${theme.colors[2]})`,
              }}
            >
              <div className="space-y-2.5 overflow-hidden">
                {activeLines.map((line) => (
                  <p
                    key={line.id}
                    className="text-lg sm:text-xl font-bold text-white leading-snug tracking-tight"
                  >
                    {line.text}
                  </p>
                ))}
              </div>

              <div className="pt-4 border-t border-white/[0.14] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <ArtworkImage
                    src={currentTrack.thumbnail}
                    alt={currentTrack.title}
                    seed={currentTrack.videoId}
                    sizes="44px"
                    className="w-10 h-10 shrink-0"
                    roundedClassName="rounded-lg"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">
                      {currentTrack.title}
                    </p>
                    <p className="text-[11px] text-white/65 truncate">
                      {currentTrack.artist}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-bold text-[#FA243C] shrink-0">
                  GemaMusic
                </span>
              </div>
            </div>

            {/* Theme swatches */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-white/55">Nuansa Kartu</span>
              <div className="flex items-center gap-2">
                {CARD_THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setThemeId(t.id)}
                    aria-label={`Pilih tema ${t.label}`}
                    className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
                      themeId === t.id
                        ? 'border-white scale-110'
                        : 'border-white/25 hover:scale-105'
                    }`}
                    style={{
                      background: `linear-gradient(135deg, ${t.colors[0]}, ${t.colors[2]})`,
                    }}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Right: Selectable Lyric Lines */}
          <div className="md:col-span-6 flex flex-col min-h-0">
            <p className="text-xs font-semibold text-white/55 mb-2.5">
              Ketuk baris lirik ({activeLines.length}/4 dipilih)
            </p>
            <div className="flex-1 max-h-[310px] overflow-y-auto space-y-1.5 pr-1">
              {vocalLines.map((line) => {
                const chosen = activeLines.some((l) => l.id === line.id);
                return (
                  <button
                    key={line.id}
                    type="button"
                    onClick={() => toggleLine(line.id)}
                    className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-left text-sm font-medium transition-colors cursor-pointer ${
                      chosen
                        ? 'bg-[#FA243C]/20 border border-[#FA243C]/50 text-white'
                        : 'bg-white/[0.04] hover:bg-white/[0.08] border border-transparent text-white/75'
                    }`}
                  >
                    <span className="line-clamp-2">{line.text}</span>
                    {chosen && (
                      <Check
                        className="w-4 h-4 text-[#FA243C] shrink-0"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-5 pt-4 border-t border-white/[0.08] flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleDownloadCard}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#FA243C] hover:bg-[#FF374F] text-xs sm:text-sm font-semibold text-white transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                Unduh Kartu PNG
              </button>
              <button
                type="button"
                onClick={handleCopyText}
                className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-white/[0.1] hover:bg-white/[0.16] text-xs sm:text-sm font-semibold text-white transition-colors cursor-pointer"
              >
                <Copy className="w-4 h-4" aria-hidden="true" />
                Salin Teks
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
