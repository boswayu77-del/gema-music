'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Bell,
  Check,
  ChevronDown,
  Code2,
  Copy,
  Download,
  FileCode,
  FileText,
  FolderTree,
  Lock,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Smartphone,
  Terminal,
  X,
} from 'lucide-react';
import type {
  FlutterPluginManifest,
  PluginSourceFile,
} from '@/lib/flutter-plugin-files';
import { usePlayer, usePlayerTime } from '../PlayerContext';
import ArtworkImage from '../ArtworkImage';

interface FlutterPluginViewProps {
  onBack: () => void;
}

const DEMO_TRACKS = [
  {
    id: 'demo-1',
    title: 'Hati-Hati di Jalan',
    artist: 'Tulus',
    album: 'Manusia',
    duration: 242,
    thumbnail: 'https://picsum.photos/seed/gema-island-1/400/400',
  },
  {
    id: 'demo-2',
    title: 'Birds of a Feather',
    artist: 'Billie Eilish',
    album: 'HIT ME HARD AND SOFT',
    duration: 210,
    thumbnail: 'https://picsum.photos/seed/gema-island-2/400/400',
  },
  {
    id: 'demo-3',
    title: 'Sial',
    artist: 'Mahalini',
    album: 'Fábula',
    duration: 243,
    thumbnail: 'https://picsum.photos/seed/gema-island-3/400/400',
  },
];

const INSTALL_CMD =
  'flutter pub add gema_dynamic_island_player --path=./packages/gema_dynamic_island_player';

const PUBSPEC_SNIPPET = `dependencies:
  gema_dynamic_island_player:
    path: ./packages/gema_dynamic_island_player`;

function formatTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function WaveformBars({ active }: { active: boolean }) {
  return (
    <div className="flex items-end gap-[2.5px] h-4" aria-hidden="true">
      {[0, 1, 2, 3].map((idx) => (
        <motion.span
          key={idx}
          className="w-[2.5px] rounded-full bg-[#FA243C]"
          animate={
            active
              ? {
                  height: ['28%', '96%', '42%', '86%', '30%'],
                }
              : { height: '28%' }
          }
          transition={
            active
              ? {
                  duration: 0.9 + idx * 0.14,
                  repeat: Infinity,
                  ease: 'easeInOut',
                  delay: idx * 0.12,
                }
              : { duration: 0.2 }
          }
        />
      ))}
    </div>
  );
}

export default function FlutterPluginView({ onBack }: FlutterPluginViewProps) {
  const {
    currentTrack,
    isPlaying,
    togglePlayPause,
    nextTrack,
    prevTrack,
    seekTo,
  } = usePlayer();
  const { currentTime, duration } = usePlayerTime();

  const [manifest, setManifest] = useState<FlutterPluginManifest | null>(null);
  const [loadingManifest, setLoadingManifest] = useState(true);
  const [selectedPath, setSelectedPath] = useState<string>(
    'lib/src/ui/gema_dynamic_island.dart'
  );
  const [categoryFilter, setCategoryFilter] = useState<
    'all' | 'dart' | 'kotlin' | 'config' | 'docs'
  >('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Interactive Dynamic Island preview state (syncs with live GemaMusic track if playing)
  const [islandExpanded, setIslandExpanded] = useState(true);
  const [demoIndex, setDemoIndex] = useState(0);
  const [demoPlaying, setDemoPlaying] = useState(true);
  const [demoTime, setDemoTime] = useState(64);

  const usingRealTrack = Boolean(currentTrack);
  const activeDemo = DEMO_TRACKS[demoIndex];

  const previewTitle = usingRealTrack
    ? currentTrack!.title
    : activeDemo.title;
  const previewArtist = usingRealTrack
    ? currentTrack!.artist
    : activeDemo.artist;
  const previewAlbum = usingRealTrack
    ? currentTrack!.album?.name || 'Gema Music'
    : activeDemo.album;
  const previewThumb = usingRealTrack
    ? currentTrack!.thumbnail
    : activeDemo.thumbnail;
  const previewSeed = usingRealTrack ? currentTrack!.videoId : activeDemo.id;
  const previewPlaying = usingRealTrack ? isPlaying : demoPlaying;
  const previewDuration = usingRealTrack
    ? Math.max(duration || 180, 1)
    : activeDemo.duration;
  const previewPosition = usingRealTrack
    ? Math.min(currentTime, previewDuration)
    : Math.min(demoTime, previewDuration);

  // Lightweight demo ticker when no real track is playing
  useEffect(() => {
    if (usingRealTrack || !demoPlaying) return;
    const id = window.setInterval(() => {
      setDemoTime((prev) => (prev + 1 >= activeDemo.duration ? 0 : prev + 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [usingRealTrack, demoPlaying, activeDemo.duration]);

  useEffect(() => {
    let active = true;
    fetch('/api/flutter-plugin')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: FlutterPluginManifest | null) => {
        if (active && data) {
          setManifest(data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingManifest(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredFiles = useMemo(() => {
    if (!manifest) return [];
    if (categoryFilter === 'all') return manifest.files;
    return manifest.files.filter((f) => f.category === categoryFilter);
  }, [manifest, categoryFilter]);

  const activeFile: PluginSourceFile | null = useMemo(() => {
    if (!manifest) return null;
    return (
      manifest.files.find((f) => f.path === selectedPath) ||
      filteredFiles[0] ||
      manifest.files[0] ||
      null
    );
  }, [manifest, selectedPath, filteredFiles]);

  const copyText = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === id ? null : cur));
      }, 1800);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  const handlePreviewPlayPause = () => {
    if (usingRealTrack) {
      togglePlayPause();
    } else {
      setDemoPlaying((v) => !v);
    }
  };

  const handlePreviewNext = () => {
    if (usingRealTrack) {
      nextTrack();
    } else {
      setDemoIndex((idx) => (idx + 1) % DEMO_TRACKS.length);
      setDemoTime(0);
    }
  };

  const handlePreviewPrev = () => {
    if (usingRealTrack) {
      prevTrack();
    } else {
      setDemoIndex((idx) => (idx - 1 + DEMO_TRACKS.length) % DEMO_TRACKS.length);
      setDemoTime(0);
    }
  };

  const handlePreviewSeek = (nextSec: number) => {
    if (usingRealTrack) {
      seekTo(nextSec);
    } else {
      setDemoTime(nextSec);
    }
  };

  const progressPct = Math.min(
    100,
    Math.max(0, (previewPosition / Math.max(previewDuration, 1)) * 100)
  );

  return (
    <div
      className="space-y-8 sm:space-y-10 pb-6"
      data-testid="flutter-plugin-view"
    >
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Kembali"
            className="mt-0.5 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full glass-surface glass-surface-hover text-white transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <div>
            <p className="text-xs font-bold tracking-wide text-[#FA243C]">
              FLUTTER PLUGIN · DART + KOTLIN NATIVE ANDROID
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-[-0.03em] leading-tight mt-0.5">
              Gema Dynamic Island Player
            </h1>
            <p className="text-xs sm:text-sm text-white/55 mt-1 max-w-2xl">
              Plugin Flutter siap pasang via{' '}
              <code className="text-white/85 font-mono text-xs">
                flutter pub add
              </code>{' '}
              atau{' '}
              <code className="text-white/85 font-mono text-xs">path:</code> —
              lengkap dengan Dynamic Island Liquid Glass, Media3 ExoPlayer,
              MediaSessionCompat, Foreground Service, dan kontrol Layar Kunci.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <a
            href="/api/flutter-plugin/download?target=apk"
            download="gemamusic_flutter_apk.zip"
            data-testid="download-flutter-apk-zip"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#FA243C] hover:bg-[#FF374F] active:scale-[0.98] text-sm font-bold text-white shadow-[0_12px_28px_rgba(250,36,60,0.35)] transition-all"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Unduh Proyek APK (.zip)</span>
          </a>
          <a
            href="/api/flutter-plugin/download?target=plugin"
            download="gema_dynamic_island_player.zip"
            data-testid="download-flutter-plugin-zip"
            className="inline-flex items-center gap-2 px-4 py-3 rounded-full glass-surface glass-surface-hover active:scale-[0.98] text-xs sm:text-sm font-semibold text-white transition-all"
          >
            <Download className="w-4 h-4 text-[#FA243C]" aria-hidden="true" />
            <span>Plugin Saja (.zip)</span>
            {manifest && (
              <span className="text-[11px] font-mono text-white/55">
                {manifest.totalFiles} file
              </span>
            )}
          </a>
        </div>
      </header>

      {/* Top Row: Live Interactive Auralys Liquid Glass Dynamic Island Simulator + Android Native Preview */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Interactive Dynamic Island Stage */}
        <div className="xl:col-span-7 rounded-[28px] glass-surface p-5 sm:p-7 flex flex-col justify-between relative overflow-hidden">
          <div
            aria-hidden="true"
            className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#FA243C]/18 blur-3xl pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-indigo-500/16 blur-3xl pointer-events-none"
          />

          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 mb-6">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
                Simulasi Langsung Dynamic Island
              </h2>
              <p className="text-xs text-white/55 mt-0.5">
                {usingRealTrack
                  ? 'Tersinkron langsung dengan lagu GemaMusic yang sedang kamu putar'
                  : 'Ketuk pulau di bawah untuk beralih antara Mini Island dan Expanded Island'}
              </p>
            </div>
            <div className="flex items-center gap-1.5 p-1 rounded-full bg-white/[0.06] border border-white/[0.1]">
              <button
                type="button"
                onClick={() => setIslandExpanded(false)}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                  !islandExpanded
                    ? 'bg-white text-[#0B0B0E]'
                    : 'text-white/70 hover:text-white'
                }`}
              >
                Mini Island
              </button>
              <button
                type="button"
                onClick={() => setIslandExpanded(true)}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                  islandExpanded
                    ? 'bg-white text-[#0B0B0E]'
                    : 'text-white/70 hover:text-white'
                }`}
              >
                Expanded
              </button>
            </div>
          </div>

          {/* Floating Liquid Glass Dynamic Island Live Widget */}
          <div className="relative z-10 flex flex-col items-center justify-center min-h-[250px] py-4">
            <motion.div
              layout
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              data-testid="dynamic-island-preview"
              className={`w-full backdrop-blur-2xl bg-[#101016]/82 border border-white/[0.18] shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_20px_48px_rgba(0,0,0,0.6)] overflow-hidden ${
                islandExpanded
                  ? 'max-w-[396px] rounded-[30px]'
                  : 'max-w-[276px] rounded-[26px]'
              }`}
            >
              <AnimatePresence mode="wait" initial={false}>
                {!islandExpanded ? (
                  <motion.div
                    key="mini-island"
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ duration: 0.16 }}
                    className="relative"
                  >
                    <button
                      type="button"
                      onClick={() => setIslandExpanded(true)}
                      className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left cursor-pointer"
                    >
                      <div className="w-9 h-9 rounded-xl overflow-hidden shrink-0 border border-white/15">
                        <ArtworkImage
                          src={previewThumb}
                          alt={previewTitle}
                          seed={previewSeed}
                          sizes="40px"
                          className="w-full h-full"
                          roundedClassName="rounded-xl"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-bold text-white truncate leading-tight">
                          {previewTitle}
                        </p>
                        <p className="text-[11px] text-white/60 truncate leading-tight mt-0.5">
                          {previewArtist}
                        </p>
                      </div>
                      <WaveformBars active={previewPlaying} />
                    </button>
                    {/* Slim Live Progress Hairline */}
                    <div className="h-[2.5px] w-full bg-white/[0.08]">
                      <div
                        className="h-full bg-[#FA243C] transition-all duration-300"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="expanded-island"
                    initial={{ opacity: 0, scale: 0.97 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.97 }}
                    transition={{ duration: 0.18 }}
                    className="p-4 sm:p-5 space-y-4"
                  >
                    {/* Header Row: Artwork + Track Metadata + Live Wave + Collapse */}
                    <div className="flex items-center gap-3.5">
                      <motion.div
                        key={previewSeed}
                        initial={{ opacity: 0.4, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 0.26 }}
                        className="w-14 h-14 rounded-2xl overflow-hidden shrink-0 border border-white/15 shadow-lg"
                      >
                        <ArtworkImage
                          src={previewThumb}
                          alt={previewTitle}
                          seed={previewSeed}
                          sizes="60px"
                          className="w-full h-full"
                          roundedClassName="rounded-2xl"
                        />
                      </motion.div>

                      <div className="min-w-0 flex-1">
                        <p className="text-[15px] font-bold text-white truncate">
                          {previewTitle}
                        </p>
                        <p className="text-xs text-white/65 truncate mt-0.5">
                          {previewArtist}
                        </p>
                        <p className="text-[11px] text-white/40 truncate mt-0.5">
                          {previewAlbum}
                        </p>
                      </div>

                      <div className="flex flex-col items-end gap-2 shrink-0">
                        <WaveformBars active={previewPlaying} />
                        <button
                          type="button"
                          onClick={() => setIslandExpanded(false)}
                          aria-label="Perkecil ke Mini Island"
                          className="w-7 h-7 rounded-full bg-white/[0.08] hover:bg-white/[0.15] flex items-center justify-center text-white/75 hover:text-white transition-colors cursor-pointer"
                        >
                          <ChevronDown
                            className="w-4 h-4 rotate-180"
                            aria-hidden="true"
                          />
                        </button>
                      </div>
                    </div>

                    {/* Interactive Live Progress Scrubber */}
                    <div className="space-y-1.5">
                      <input
                        type="range"
                        min={0}
                        max={previewDuration}
                        value={Math.floor(previewPosition)}
                        onChange={(e) =>
                          handlePreviewSeek(Number(e.target.value))
                        }
                        aria-label="Progress lagu Dynamic Island"
                        className="w-full h-1.5 accent-[#FA243C] bg-white/15 rounded-full cursor-pointer"
                      />
                      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-white/55">
                        <span>{formatTime(previewPosition)}</span>
                        <span>-{formatTime(previewDuration - previewPosition)}</span>
                      </div>
                    </div>

                    {/* Music Controls Row */}
                    <div className="flex items-center justify-between pt-0.5">
                      <span className="text-[11px] font-semibold text-white/45 flex items-center gap-1.5">
                        <Smartphone className="w-3.5 h-3.5 text-[#FA243C]" aria-hidden="true" />
                        Live Activity
                      </span>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handlePreviewPrev}
                          aria-label="Lagu sebelumnya"
                          className="w-9 h-9 rounded-full hover:bg-white/[0.1] flex items-center justify-center text-white/90 transition-colors cursor-pointer"
                        >
                          <SkipBack className="w-4 h-4 fill-current" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={handlePreviewPlayPause}
                          aria-label={previewPlaying ? 'Jeda' : 'Putar'}
                          className="w-11 h-11 rounded-full bg-white text-[#0B0B0E] hover:bg-white/92 active:scale-95 flex items-center justify-center shadow-lg transition-all cursor-pointer"
                        >
                          {previewPlaying ? (
                            <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
                          ) : (
                            <Play className="w-4 h-4 fill-current translate-x-[1px]" aria-hidden="true" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={handlePreviewNext}
                          aria-label="Lagu berikutnya"
                          className="w-9 h-9 rounded-full hover:bg-white/[0.1] flex items-center justify-center text-white/90 transition-colors cursor-pointer"
                        >
                          <SkipForward className="w-4 h-4 fill-current" aria-hidden="true" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setIslandExpanded(false)}
                        aria-label="Tutup panel lebar"
                        className="w-8 h-8 rounded-full hover:bg-white/[0.08] flex items-center justify-center text-white/50 hover:text-white transition-colors cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          </div>

          {/* Native Android Lock Screen + Notification Shade Status Summary */}
          <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-white/[0.08]">
            <div className="rounded-2xl bg-white/[0.04] border border-white/[0.08] p-3.5 flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-white/[0.08] flex items-center justify-center shrink-0">
                <Lock className="w-4 h-4 text-[#FA243C]" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white">
                  Lock Screen Controls
                </p>
                <p className="text-[11px] text-white/55 mt-0.5 leading-relaxed">
                  Tersinkron lewat{' '}
                  <code className="text-white/80 font-mono">
                    MediaSessionCompat
                  </code>{' '}
                  + artwork resolusi optimal &amp; tombol headset Bluetooth.
                </p>
              </div>
            </div>
            <div className="rounded-2xl bg-white/[0.04] border border-white/[0.08] p-3.5 flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-white/[0.08] flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4 text-[#FA243C]" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white">
                  Notification Shade &amp; Foreground Service
                </p>
                <p className="text-[11px] text-white/55 mt-0.5 leading-relaxed">
                  <code className="text-white/80 font-mono">
                    NotificationCompat.MediaStyle
                  </code>{' '}
                  dengan{' '}
                  <code className="text-white/80 font-mono">
                    mediaPlayback
                  </code>{' '}
                  Android 14/15 + audio focus otomatis.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Card: Quick Installation & Integration Guide */}
        <div className="xl:col-span-5 rounded-[28px] glass-surface p-5 sm:p-7 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-[#FA243C]" aria-hidden="true" />
              <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
                Instalasi Cepat ke Proyek Flutter
              </h2>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white/70">
                  1. Pasang via flutter pub add
                </span>
                <button
                  type="button"
                  onClick={() => copyText('cmd', INSTALL_CMD)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-white/65 hover:text-white cursor-pointer"
                >
                  {copiedId === 'cmd' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                      Tersalin
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      Salin
                    </>
                  )}
                </button>
              </div>
              <pre className="p-3.5 rounded-2xl bg-black/50 border border-white/[0.08] text-[12px] font-mono text-white/90 whitespace-pre-wrap break-all leading-relaxed">
                <code>{INSTALL_CMD}</code>
              </pre>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white/70">
                  2. Atau tambahkan di pubspec.yaml
                </span>
                <button
                  type="button"
                  onClick={() => copyText('pubspec', PUBSPEC_SNIPPET)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-white/65 hover:text-white cursor-pointer"
                >
                  {copiedId === 'pubspec' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                      Tersalin
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      Salin
                    </>
                  )}
                </button>
              </div>
              <pre className="p-3.5 rounded-2xl bg-black/50 border border-white/[0.08] text-[12px] font-mono text-white/90 overflow-x-auto leading-relaxed">
                <code>{PUBSPEC_SNIPPET}</code>
              </pre>
            </div>

            <div className="space-y-1.5 pt-1">
              <p className="text-xs font-semibold text-white/70">
                Spesifikasi Teknis Native
              </p>
              <dl className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl bg-white/[0.04] border border-white/[0.07] p-2.5">
                  <dt className="text-white/45 text-[11px]">Audio Engine</dt>
                  <dd className="font-semibold text-white mt-0.5">
                    Media3 ExoPlayer 1.4
                  </dd>
                </div>
                <div className="rounded-xl bg-white/[0.04] border border-white/[0.07] p-2.5">
                  <dt className="text-white/45 text-[11px]">Platform Channel</dt>
                  <dd className="font-semibold text-white mt-0.5">
                    Method + EventChannel
                  </dd>
                </div>
                <div className="rounded-xl bg-white/[0.04] border border-white/[0.07] p-2.5">
                  <dt className="text-white/45 text-[11px]">Android Target</dt>
                  <dd className="font-semibold text-white mt-0.5">
                    minSdk 24 · compileSdk 35
                  </dd>
                </div>
                <div className="rounded-xl bg-white/[0.04] border border-white/[0.07] p-2.5">
                  <dt className="text-white/45 text-[11px]">Build APK / CI</dt>
                  <dd className="font-semibold text-white mt-0.5">
                    Gradle 8.10.2 + gradlew
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          <p className="text-[11px] text-white/45 leading-relaxed pt-3 border-t border-white/[0.07]">
            Seluruh source code Dart, Kotlin, konfigurasi Gradle, ProGuard,
            AndroidManifest, contoh integrasi, dan README lengkap berada di
            folder{' '}
            <code className="text-white/75 font-mono">
              flutter-plugins/gema_dynamic_island_player/
            </code>{' '}
            serta dapat langsung diunduh dalam satu klik melalui tombol Unduh
            Plugin (.zip).
          </p>
        </div>
      </section>

      {/* Complete Source Code Explorer */}
      <section className="rounded-[28px] glass-surface overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <FolderTree className="w-4 h-4 text-[#FA243C]" aria-hidden="true" />
            <h2 className="text-base font-bold text-white tracking-tight">
              Struktur Folder &amp; Source Code Lengkap
            </h2>
            {manifest && (
              <span className="text-xs font-mono text-white/45">
                ({manifest.totalFiles} file · {formatBytes(manifest.totalBytes)})
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'all', label: 'Semua' },
                { id: 'dart', label: 'Flutter (Dart)' },
                { id: 'kotlin', label: 'Android (Kotlin)' },
                { id: 'config', label: 'Gradle & Manifest' },
                { id: 'docs', label: 'README' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategoryFilter(tab.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  categoryFilter === tab.id
                    ? 'bg-white text-[#0B0B0E]'
                    : 'bg-white/[0.06] text-white/70 hover:text-white hover:bg-white/[0.12]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loadingManifest ? (
          <div className="p-6 space-y-3 animate-pulse">
            <div className="h-8 w-56 rounded-lg bg-white/[0.07]" />
            <div className="h-64 rounded-2xl bg-white/[0.05]" />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[460px]">
            {/* File Tree */}
            <aside className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-white/[0.08] p-3 space-y-1 max-h-[320px] lg:max-h-[600px] overflow-y-auto no-scrollbar">
              {filteredFiles.map((file) => {
                const isSelected = activeFile?.path === file.path;
                const Icon =
                  file.category === 'docs'
                    ? FileText
                    : file.category === 'config'
                      ? Code2
                      : FileCode;
                return (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => setSelectedPath(file.path)}
                    className={`w-full px-3 py-2.5 rounded-xl flex items-start gap-2.5 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-white/[0.12] text-white'
                        : 'text-white/65 hover:text-white hover:bg-white/[0.05]'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 mt-0.5 shrink-0 ${
                        isSelected ? 'text-[#FA243C]' : 'text-white/40'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-mono font-semibold truncate">
                        {file.path.split('/').pop()}
                      </p>
                      <p className="text-[10.5px] text-white/40 font-mono truncate mt-0.5">
                        {file.path}
                      </p>
                    </div>
                    <span className="text-[10px] font-mono text-white/35 shrink-0">
                      {file.lines}L
                    </span>
                  </button>
                );
              })}
            </aside>

            {/* Code Viewer */}
            <div className="lg:col-span-8 flex flex-col min-w-0 bg-black/35">
              {activeFile && (
                <>
                  <div className="px-4 sm:px-5 py-3 border-b border-white/[0.08] flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-mono font-semibold text-white truncate">
                        gema_dynamic_island_player/{activeFile.path}
                      </p>
                      <p className="text-[11px] text-white/45 font-mono">
                        {activeFile.language.toUpperCase()} · {activeFile.lines}{' '}
                        baris · {formatBytes(activeFile.bytes)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(activeFile.path, activeFile.content)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-white transition-colors shrink-0 cursor-pointer"
                    >
                      {copiedId === activeFile.path ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                          Tersalin
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          Salin File
                        </>
                      )}
                    </button>
                  </div>
                  <div className="flex-1 max-h-[540px] overflow-auto p-4 sm:p-5">
                    <pre className="text-[12px] leading-relaxed font-mono text-white/88 whitespace-pre">
                      <code>{activeFile.content}</code>
                    </pre>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
