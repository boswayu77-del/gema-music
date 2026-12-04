'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignLeft,
  Languages,
  Loader2,
  LocateFixed,
  Mic2,
  Minus,
  Plus,
  RotateCcw,
  Share2,
} from 'lucide-react';
import {
  computeSyncedLyricState,
  DEFAULT_LYRIC_LEAD_SECONDS,
  formatLyricOffset,
} from '@/lib/lyrics-parser';
import {
  computeLyricScrollTargetTop,
  LYRICS_SCROLL_RESUME_MS,
  PROGRAMMATIC_SCROLL_GRACE_MS,
  shouldIgnoreScrollEvent,
} from '@/lib/lyrics-scroll';
import { musicClientCache } from '@/lib/client-cache';
import type {
  LyricLine,
  LyricsPayload,
  LyricsTranslationLang,
  LyricsTranslationPayload,
} from '@/lib/types';
import { usePlayer, usePlayerTime } from './PlayerContext';

interface LyricsViewProps {
  lyrics: LyricsPayload | null;
  loading: boolean;
  isPlaying: boolean;
  isVisible?: boolean;
  onSeek: (seconds: number) => void;
}

interface LyricLineButtonProps {
  line: LyricLine;
  translatedText?: string;
  index: number;
  distance: number;
  isActive: boolean;
  isNextUp: boolean;
  isLeadPreview: boolean;
  isPast: boolean;
  lineProgress: number;
  userScrolling: boolean;
  singMode: boolean;
  onSelect: (index: number, time: number) => void;
  setRef: (index: number, el: HTMLButtonElement | null) => void;
}

const LyricLineButton = React.memo(function LyricLineButton({
  line,
  translatedText,
  index,
  distance,
  isActive,
  isNextUp,
  isLeadPreview,
  isPast,
  lineProgress,
  userScrolling,
  singMode,
  onSelect,
  setRef,
}: LyricLineButtonProps) {
  // Authentic Apple Music progressive optical depth-of-field blur
  // (crystal clear on active line, hover, or while manually scrolling)
  const blurClass =
    isActive || isLeadPreview || userScrolling
      ? 'blur-0'
      : distance <= 1
        ? 'blur-[0.75px] hover:blur-0'
        : distance === 2
          ? 'blur-[1.5px] hover:blur-0'
          : 'blur-[2.2px] hover:blur-0';

  const colorClass = isActive
    ? 'text-white'
    : isLeadPreview
      ? 'text-white/90'
      : userScrolling
        ? 'text-white/82 hover:text-white'
        : isNextUp
          ? 'text-white/58 hover:text-white'
          : isPast
            ? singMode
              ? 'text-white/22 hover:text-white'
              : 'text-white/28 hover:text-white'
            : singMode
              ? 'text-white/28 hover:text-white'
              : 'text-white/36 hover:text-white';

  const scaleClass = isActive
    ? singMode
      ? 'scale-[1.04]'
      : 'scale-[1.025]'
    : 'scale-100';

  return (
    <button
      ref={(el) => setRef(index, el)}
      data-lyric-index={index}
      type="button"
      onClick={() => onSelect(index, line.time)}
      aria-current={isActive ? 'true' : undefined}
      className={`group relative block w-full rounded-2xl px-2.5 sm:px-3.5 py-2 transform-gpu transition-[transform,color,filter,opacity] duration-300 ease-out hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/35 cursor-pointer ${
        singMode ? 'text-center origin-center' : 'text-left origin-left'
      } ${colorClass} ${scaleClass} ${blurClass}`}
    >
      <span
        className={`block font-extrabold leading-[1.2] tracking-[-0.025em] text-balance ${
          singMode
            ? 'text-[clamp(1.5rem,min(3.1vw,4.9vh),2.95rem)]'
            : 'text-[clamp(1.3rem,min(2.6vw,4.3vh),2.55rem)]'
        } ${isActive ? 'drop-shadow-[0_4px_24px_rgba(255,255,255,0.26)]' : ''}`}
      >
        {line.text}
      </span>

      {/* Subtle signature detail: whisper-thin live karaoke progress hairline */}
      {isActive && (
        <span
          aria-hidden="true"
          className={`mt-2.5 block h-[2px] rounded-full bg-white/15 overflow-hidden ${
            singMode ? 'max-w-[200px] mx-auto' : 'max-w-[160px]'
          }`}
        >
          <span
            className="block h-full bg-gradient-to-r from-[#FA243C] via-white/90 to-white rounded-full origin-left will-change-transform"
            style={{ transform: `scaleX(${Math.max(0.05, lineProgress)})` }}
          />
        </span>
      )}

      {translatedText && (
        <span
          className={`mt-1.5 block font-semibold leading-snug text-balance ${
            isActive ? 'text-white/78' : 'text-white/44'
          } ${singMode ? 'text-sm sm:text-base' : 'text-xs sm:text-sm'}`}
        >
          {translatedText}
        </span>
      )}
    </button>
  );
});

function LyricsView({
  lyrics,
  loading,
  isPlaying,
  isVisible = true,
  onSeek,
}: LyricsViewProps) {
  const { currentTime } = usePlayerTime();
  const {
    currentTrack,
    playbackRate,
    lyricOffset,
    singMode,
    adjustLyricOffset,
    resetLyricOffset,
    toggleSingMode,
    openLyricsShare,
    showToast,
  } = usePlayer();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const lineRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [userScrolling, setUserScrolling] = useState(false);

  // Robust auto-scroll state refs (immune to stale closures & smooth-scroll feedback loops)
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const programmaticUntilRef = useRef<number>(0);
  const programmaticTargetTopRef = useRef<number | null>(null);
  const isPointerDownRef = useRef<boolean>(false);
  const userScrollingRef = useRef<boolean>(false);
  const activeIndexRef = useRef<number>(-1);
  const wasVisibleHeightRef = useRef<boolean>(false);

  // Smooth ~30fps clock interpolation between audio engine ticks so lyrics stay tightly locked
  const anchorRef = useRef({
    baseTime: currentTime,
    perfNow: 0,
  });
  const [interpolatedTime, setInterpolatedTime] = useState(currentTime);

  useEffect(() => {
    anchorRef.current = {
      baseTime: currentTime,
      perfNow: typeof performance !== 'undefined' ? performance.now() : 0,
    };
    const raf = requestAnimationFrame(() => {
      setInterpolatedTime(currentTime);
    });
    return () => cancelAnimationFrame(raf);
  }, [currentTime]);

  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastEmit = 0;

    const tick = (now: number) => {
      if (anchorRef.current.perfNow === 0) {
        anchorRef.current.perfNow = now;
      }
      if (now - lastEmit >= 33) {
        lastEmit = now;
        const elapsed =
          ((now - anchorRef.current.perfNow) / 1000) * playbackRate;
        const clampedElapsed = Math.max(0, Math.min(0.45, elapsed));
        setInterpolatedTime(anchorRef.current.baseTime + clampedElapsed);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, playbackRate]);

  // Lyrics translation state (keyed by videoId so track switches reset cleanly)
  const [translationState, setTranslationState] = useState<{
    videoId: string | null;
    enabled: boolean;
    lang: LyricsTranslationLang;
    loading: boolean;
    map: Record<string, string>;
  }>({
    videoId: null,
    enabled: false,
    lang: 'id',
    loading: false,
    map: {},
  });

  const activeVideoId = currentTrack?.videoId || null;
  const lines = useMemo(() => lyrics?.lines || [], [lyrics]);

  const lyricState = useMemo(
    () =>
      computeSyncedLyricState(
        lines,
        interpolatedTime,
        lyricOffset,
        DEFAULT_LYRIC_LEAD_SECONDS
      ),
    [lines, interpolatedTime, lyricOffset]
  );

  const { activeIndex, lineProgress, introProgress } = lyricState;

  useEffect(() => {
    activeIndexRef.current = activeIndex;
  }, [activeIndex]);

  useEffect(() => {
    userScrollingRef.current = userScrolling;
  }, [userScrolling]);

  const isTranslationActive =
    Boolean(activeVideoId) &&
    translationState.videoId === activeVideoId &&
    translationState.enabled;
  const isTranslationLoading =
    Boolean(activeVideoId) &&
    translationState.videoId === activeVideoId &&
    translationState.loading;
  const activeTranslations = isTranslationActive ? translationState.map : {};

  // Exact viewport-relative scroll helper with DOM fallback & programmatic-scroll guard
  const scrollToLyricIndex = useCallback(
    (idx: number, behavior: ScrollBehavior = 'smooth') => {
      const container = containerRef.current;
      if (!container || container.clientHeight <= 0) return;

      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      programmaticUntilRef.current =
        now + (behavior === 'smooth' ? PROGRAMMATIC_SCROLL_GRACE_MS : 260);

      if (idx < 0) {
        programmaticTargetTopRef.current = 0;
        container.scrollTo({ top: 0, behavior });
        return;
      }

      const resolveElement = (index: number): HTMLButtonElement | null => {
        const refEl = lineRefs.current[index];
        if (refEl && container.contains(refEl)) return refEl;
        return container.querySelector<HTMLButtonElement>(
          `[data-lyric-index="${index}"]`
        );
      };

      let targetEl = resolveElement(idx);
      if (!targetEl) {
        for (let i = idx - 1; i >= 0; i--) {
          const candidate = resolveElement(i);
          if (candidate) {
            targetEl = candidate;
            break;
          }
        }
      }
      if (!targetEl) return;

      const containerRect = container.getBoundingClientRect();
      const elRect = targetEl.getBoundingClientRect();
      if (containerRect.height <= 0) return;

      const targetTop = computeLyricScrollTargetTop({
        containerTop: containerRect.top,
        containerHeight: containerRect.height,
        containerScrollTop: container.scrollTop,
        elementTop: elRect.top,
        elementHeight: elRect.height,
        singMode,
      });

      programmaticTargetTopRef.current = targetTop;
      container.scrollTo({
        top: targetTop,
        behavior,
      });
    },
    [singMode]
  );

  const clearScrollResumeTimer = useCallback(() => {
    if (scrollTimerRef.current) {
      clearTimeout(scrollTimerRef.current);
      scrollTimerRef.current = null;
    }
  }, []);

  const scheduleAutoScrollResume = useCallback(() => {
    clearScrollResumeTimer();
    scrollTimerRef.current = setTimeout(() => {
      scrollTimerRef.current = null;
      if (isPointerDownRef.current) return;
      userScrollingRef.current = false;
      setUserScrolling(false);
      // Immediately glide back onto the active lyric line even if activeIndex hasn't changed yet!
      scrollToLyricIndex(activeIndexRef.current, 'smooth');
    }, LYRICS_SCROLL_RESUME_MS);
  }, [clearScrollResumeTimer, scrollToLyricIndex]);

  const markManualScroll = useCallback(() => {
    if (!userScrollingRef.current) {
      userScrollingRef.current = true;
      setUserScrolling(true);
    }
    if (!isPointerDownRef.current) {
      scheduleAutoScrollResume();
    } else {
      clearScrollResumeTimer();
    }
  }, [clearScrollResumeTimer, scheduleAutoScrollResume]);

  // Reset manual scroll lock cleanly when switching songs (NEVER wipe lineRefs after mount!)
  useEffect(() => {
    clearScrollResumeTimer();
    isPointerDownRef.current = false;
    userScrollingRef.current = false;
    programmaticTargetTopRef.current = null;
    const raf = requestAnimationFrame(() => {
      setUserScrolling(false);
    });
    return () => cancelAnimationFrame(raf);
  }, [activeVideoId, clearScrollResumeTimer]);

  // Immediate snap back to the current active lyric whenever Lyrics becomes visible (re-opening player or switching tab)
  useEffect(() => {
    if (!isVisible || lines.length === 0) return;
    clearScrollResumeTimer();
    isPointerDownRef.current = false;
    userScrollingRef.current = false;

    const raf1 = requestAnimationFrame(() => {
      setUserScrolling(false);
      scrollToLyricIndex(activeIndexRef.current, 'auto');
    });
    // Second frame check handles AnimatePresence entrance & mobile layout settle
    const raf2 = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (!userScrollingRef.current) {
          scrollToLyricIndex(activeIndexRef.current, 'auto');
        }
      });
    });

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [isVisible, lines.length, clearScrollResumeTimer, scrollToLyricIndex]);

  // ResizeObserver detects display:none -> visible transitions (e.g. mobile tab switch / viewport resize)
  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      const hasHeight = Boolean(entry && entry.contentRect.height > 0);
      if (hasHeight && !wasVisibleHeightRef.current) {
        wasVisibleHeightRef.current = true;
        clearScrollResumeTimer();
        isPointerDownRef.current = false;
        userScrollingRef.current = false;
        setUserScrolling(false);
        requestAnimationFrame(() => {
          scrollToLyricIndex(activeIndexRef.current, 'auto');
        });
      } else if (!hasHeight) {
        wasVisibleHeightRef.current = false;
      }
    });

    observer.observe(container);
    return () => observer.disconnect();
  }, [clearScrollResumeTimer, scrollToLyricIndex, lines.length]);

  // Smooth Apple Music-style auto-scroll whenever active lyric advances during playback
  useEffect(() => {
    if (!isVisible || userScrolling || lines.length === 0) return;
    const raf = requestAnimationFrame(() => {
      scrollToLyricIndex(activeIndex, 'smooth');
    });
    return () => cancelAnimationFrame(raf);
  }, [activeIndex, userScrolling, isVisible, lines.length, scrollToLyricIndex]);

  useEffect(() => {
    return () => {
      clearScrollResumeTimer();
    };
  }, [clearScrollResumeTimer]);

  const handleNativeScroll = useCallback(() => {
    const container = containerRef.current;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (
      shouldIgnoreScrollEvent(
        now,
        programmaticUntilRef.current,
        container?.scrollTop,
        programmaticTargetTopRef.current
      )
    ) {
      return;
    }
    markManualScroll();
  }, [markManualScroll]);

  const handleTouchStart = useCallback(() => {
    isPointerDownRef.current = true;
    clearScrollResumeTimer();
  }, [clearScrollResumeTimer]);

  const handleTouchEnd = useCallback(() => {
    isPointerDownRef.current = false;
    if (userScrollingRef.current) {
      scheduleAutoScrollResume();
    }
  }, [scheduleAutoScrollResume]);

  const handleResync = useCallback(() => {
    clearScrollResumeTimer();
    isPointerDownRef.current = false;
    userScrollingRef.current = false;
    setUserScrolling(false);
    scrollToLyricIndex(Math.max(0, activeIndexRef.current), 'smooth');
  }, [clearScrollResumeTimer, scrollToLyricIndex]);

  const handleSelectLine = useCallback(
    (index: number, time: number) => {
      clearScrollResumeTimer();
      isPointerDownRef.current = false;
      userScrollingRef.current = false;
      setUserScrolling(false);
      onSeek(Math.max(0, time - lyricOffset));
      requestAnimationFrame(() => {
        scrollToLyricIndex(index, 'smooth');
      });
    },
    [clearScrollResumeTimer, onSeek, lyricOffset, scrollToLyricIndex]
  );

  const setLineRef = useCallback(
    (index: number, el: HTMLButtonElement | null) => {
      lineRefs.current[index] = el;
    },
    []
  );

  const requestTranslation = useCallback(
    async (targetLang: LyricsTranslationLang) => {
      if (!activeVideoId || !currentTrack || lines.length === 0) return;
      const cacheKey = `lyrics-tr:${activeVideoId}:${targetLang}`;
      const cached = musicClientCache.get<LyricsTranslationPayload>(cacheKey);
      if (cached) {
        setTranslationState({
          videoId: activeVideoId,
          enabled: true,
          lang: targetLang,
          loading: false,
          map: cached.translations,
        });
        return;
      }

      setTranslationState({
        videoId: activeVideoId,
        enabled: true,
        lang: targetLang,
        loading: true,
        map: {},
      });

      const translatableLines = lines
        .filter((l) => !l.isInterlude && l.text.trim().length > 0)
        .map((l) => ({ id: l.id, text: l.text }));

      try {
        const res = await fetch('/api/music/translate-lyrics', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            videoId: activeVideoId,
            title: currentTrack.title,
            artist: currentTrack.artist,
            targetLang,
            lines: translatableLines,
          }),
        });
        const data = (await res.json()) as
          | LyricsTranslationPayload
          | { error?: string };

        if (!res.ok || !('translations' in data)) {
          const msg =
            ('error' in data && data.error) ||
            'Terjemahan lirik gagal dimuat.';
          showToast(msg);
          setTranslationState((prev) =>
            prev.videoId === activeVideoId
              ? { ...prev, enabled: false, loading: false }
              : prev
          );
          return;
        }

        musicClientCache.set(cacheKey, data, 30 * 60 * 1000);
        setTranslationState({
          videoId: activeVideoId,
          enabled: true,
          lang: targetLang,
          loading: false,
          map: data.translations,
        });
      } catch {
        showToast('Tidak dapat menghubungi layanan terjemahan lirik.');
        setTranslationState((prev) =>
          prev.videoId === activeVideoId
            ? { ...prev, enabled: false, loading: false }
            : prev
        );
      }
    },
    [activeVideoId, currentTrack, lines, showToast]
  );

  const handleToggleTranslation = useCallback(() => {
    if (isTranslationActive) {
      setTranslationState((prev) => ({
        ...prev,
        enabled: false,
        loading: false,
      }));
      return;
    }
    void requestTranslation(translationState.lang);
  }, [isTranslationActive, requestTranslation, translationState.lang]);

  const handleSwitchTranslationLang = useCallback(() => {
    const nextLang: LyricsTranslationLang =
      translationState.lang === 'id' ? 'en' : 'id';
    void requestTranslation(nextLang);
  }, [requestTranslation, translationState.lang]);

  if (loading) {
    return (
      <div className="flex flex-col justify-center h-full px-4 sm:px-8 space-y-6">
        {[70, 90, 62, 82, 54, 76].map((width, idx) => (
          <div
            key={idx}
            style={{ width: `${width}%` }}
            className="h-8 sm:h-10 rounded-xl bg-white/[0.08] animate-pulse"
          />
        ))}
      </div>
    );
  }

  if (!lyrics || lines.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center px-6">
        <div className="w-14 h-14 rounded-2xl bg-white/[0.08] border border-white/[0.08] flex items-center justify-center mb-4">
          <AlignLeft className="w-6 h-6 text-white/50" aria-hidden="true" />
        </div>
        <h3 className="text-xl font-semibold text-white/90 tracking-tight">
          Lirik belum tersedia
        </h3>
        <p className="mt-2 text-sm text-white/55 max-w-xs leading-relaxed">
          Lirik untuk lagu ini belum ditemukan dari sumber musik saat ini.
        </p>
      </div>
    );
  }

  return (
    <div className="relative h-full min-h-0 w-full flex flex-col">
      {/* Scrollable Apple Music lyric stage with crisp top/bottom fade mask */}
      <div
        ref={containerRef}
        onScroll={handleNativeScroll}
        onWheel={markManualScroll}
        onTouchStart={handleTouchStart}
        onTouchMove={markManualScroll}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        data-testid="lyrics-scroll-container"
        data-active-index={activeIndex}
        data-user-scrolling={userScrolling ? 'true' : 'false'}
        data-sing-mode={singMode ? 'on' : 'off'}
        className="relative flex-1 min-h-0 overflow-y-auto no-scrollbar lyrics-mask px-2 sm:px-5 lg:px-8 py-[12vh] sm:py-[16vh] lg:py-[18vh] space-y-3 sm:space-y-4 lg:space-y-5"
      >
        {/* Progressive 3-dot intro countdown indicator before vocals start */}
        {activeIndex === -1 && lines[0]?.time > 1.8 && (
          <div
            className={`flex items-center gap-2.5 py-2 ${singMode ? 'justify-center' : 'pl-3'}`}
            aria-label="Intro instrumental"
          >
            {[0, 1, 2].map((dot) => {
              const threshold = (dot + 1) / 3;
              const filled = introProgress >= threshold - 0.15;
              return (
                <span
                  key={dot}
                  className={`w-2.5 h-2.5 rounded-full transition-all duration-300 ${
                    filled
                      ? 'bg-white scale-110 shadow-[0_0_12px_rgba(255,255,255,0.75)]'
                      : isPlaying
                        ? 'bg-white/40 animate-pulse'
                        : 'bg-white/25'
                  }`}
                />
              );
            })}
          </div>
        )}

        {lines.map((line, index) => {
          const isActive = index === activeIndex;
          const isNextUp = activeIndex > -1 && index === activeIndex + 1;
          const isPast = activeIndex > -1 && index < activeIndex;
          const distance =
            activeIndex < 0 ? index : Math.abs(index - activeIndex);

          if (line.isInterlude || !line.text) {
            if (!isActive) return null;
            return (
              <div
                key={line.id}
                className={`flex items-center gap-2.5 py-3 ${singMode ? 'justify-center' : 'pl-3'}`}
              >
                {[0, 1, 2].map((dot) => (
                  <span
                    key={dot}
                    style={{ animationDelay: `${dot * 200}ms` }}
                    className={`w-2.5 h-2.5 rounded-full bg-white ${
                      isPlaying ? 'animate-pulse' : 'opacity-40'
                    }`}
                  />
                ))}
              </div>
            );
          }

          const isLeadPreview = activeIndex === -1 && index === 0;

          return (
            <LyricLineButton
              key={line.id}
              line={line}
              translatedText={activeTranslations[line.id]}
              index={index}
              distance={distance}
              isActive={isActive}
              isNextUp={isNextUp}
              isLeadPreview={isLeadPreview}
              isPast={isPast}
              lineProgress={isActive ? lineProgress : 0}
              userScrolling={userScrolling}
              singMode={singMode}
              onSelect={handleSelectLine}
              setRef={setLineRef}
            />
          );
        })}

        {/* Quiet unboxed attribution footer */}
        <div
          className={`pt-8 pb-8 px-3 text-xs text-white/38 flex flex-wrap items-center gap-2 ${
            singMode ? 'justify-center' : ''
          }`}
        >
          <span>{lyrics.source || 'YouTube Music'}</span>
          <span aria-hidden="true">·</span>
          <span>
            {lyrics.synced
              ? 'Lirik tersinkronisasi'
              : 'Estimasi waktu · ketuk baris untuk melompat'}
          </span>
          {isTranslationActive && !isTranslationLoading && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Terjemahan ({translationState.lang === 'id' ? 'Indonesia' : 'English'})
              </span>
            </>
          )}
        </div>
      </div>

      {/* Floating centered Re-sync pill when user scrolls away (never squeezes mobile toolbar!) */}
      {userScrolling && activeIndex >= 0 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-14 z-20 flex justify-center">
          <button
            type="button"
            onClick={handleResync}
            data-testid="lyrics-resync-btn"
            className="pointer-events-auto flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white text-[#0B0B0E] hover:bg-white/90 text-xs font-bold transition-all whitespace-nowrap shadow-[0_8px_28px_rgba(0,0,0,0.45)] cursor-pointer"
          >
            <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sinkronkan</span>
          </button>
        </div>
      )}

      {/* Sleek Apple Music-inspired translucent bottom lyric utility bar */}
      <div
        data-testid="lyrics-toolbar"
        className="shrink-0 pt-2.5 pb-1 px-1 sm:px-4 flex items-center justify-between gap-2 overflow-x-auto no-scrollbar"
      >
        <div
          role="group"
          aria-label="Penyesuaian waktu lirik"
          className="inline-flex items-center gap-0.5 p-1 rounded-full bg-white/[0.1] backdrop-blur-md text-xs font-semibold text-white/80 shrink-0"
        >
          <button
            type="button"
            onClick={() => adjustLyricOffset(-0.5)}
            aria-label="Perlambat lirik 0,5 detik"
            title="Lirik kecepetan? Perlambat 0,5 detik"
            className="min-h-[32px] px-2 sm:px-2.5 rounded-full hover:bg-white/[0.14] text-white/80 hover:text-white inline-flex items-center gap-0.5 transition-colors cursor-pointer"
          >
            <Minus className="w-3 h-3" aria-hidden="true" />
            <span className="tabular-nums">0.5d</span>
          </button>

          <button
            type="button"
            onClick={resetLyricOffset}
            disabled={lyricOffset === 0}
            aria-label="Reset sinkronisasi lirik ke normal"
            title="Ketuk untuk kembalikan ke normal"
            className={`min-h-[32px] px-2 rounded-full inline-flex items-center gap-1 tabular-nums transition-colors ${
              lyricOffset === 0
                ? 'text-white/55 cursor-default'
                : 'text-[#FA243C] hover:bg-white/[0.12] cursor-pointer'
            }`}
          >
            <span>{formatLyricOffset(lyricOffset)}</span>
            {lyricOffset !== 0 && (
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => adjustLyricOffset(0.5)}
            aria-label="Percepat lirik 0,5 detik"
            title="Lirik telat? Percepat 0,5 detik"
            className="min-h-[32px] px-2 sm:px-2.5 rounded-full hover:bg-white/[0.14] text-white/80 hover:text-white inline-flex items-center gap-0.5 transition-colors cursor-pointer"
          >
            <Plus className="w-3 h-3" aria-hidden="true" />
            <span className="tabular-nums">0.5d</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Apple Music Sing (Karaoke) Toggle */}
          <button
            type="button"
            onClick={toggleSingMode}
            aria-pressed={singMode}
            aria-label="Mode Karaoke Sing"
            data-testid="sing-mode-btn"
            className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-full text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              singMode
                ? 'bg-white text-[#0B0B0E] shadow-md'
                : 'bg-white/[0.1] hover:bg-white/[0.18] backdrop-blur-md text-white/85 hover:text-white'
            }`}
          >
            <Mic2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sing</span>
          </button>

          {/* Lyrics Translation Toggle */}
          <div className="inline-flex items-center rounded-full bg-white/[0.1] backdrop-blur-md overflow-hidden">
            <button
              type="button"
              onClick={handleToggleTranslation}
              disabled={isTranslationLoading}
              aria-pressed={isTranslationActive}
              aria-label="Terjemahkan lirik"
              data-testid="translate-lyrics-btn"
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                isTranslationActive
                  ? 'bg-white text-[#0B0B0E]'
                  : 'text-white/85 hover:text-white hover:bg-white/[0.08]'
              }`}
            >
              {isTranslationLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Languages className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {isTranslationLoading
                  ? 'Menerjemahkan...'
                  : isTranslationActive
                    ? 'Terjemahan'
                    : 'Terjemahkan'}
              </span>
            </button>
            {isTranslationActive && !isTranslationLoading && (
              <button
                type="button"
                onClick={handleSwitchTranslationLang}
                aria-label="Ganti bahasa terjemahan"
                title="Ganti bahasa terjemahan (ID / EN)"
                className="px-2.5 py-2 text-[11px] font-bold uppercase text-white/80 hover:text-white hover:bg-white/[0.12] border-l border-white/[0.12] transition-colors cursor-pointer"
              >
                {translationState.lang}
              </button>
            )}
          </div>

          {/* Share Lyrics Quote Card */}
          <button
            type="button"
            onClick={openLyricsShare}
            aria-label="Bagikan kartu kutipan lirik"
            className="flex items-center gap-1.5 px-3 py-2 rounded-full bg-white/[0.1] hover:bg-white/[0.18] backdrop-blur-md text-xs font-semibold text-white/85 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden md:inline">Kartu</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default React.memo(LyricsView);
