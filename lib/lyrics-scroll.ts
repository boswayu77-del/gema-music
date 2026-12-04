import type { FullScreenPanel } from './types';

/**
 * Duration (ms) after the user stops scrolling before Apple Music-style
 * auto-scroll smoothly resumes and locks back onto the active lyric line.
 */
export const LYRICS_SCROLL_RESUME_MS = 2500;

/**
 * Grace window (ms) during which native `scroll` events triggered by our own
 * programmatic `container.scrollTo(...)` call are ignored so smooth scrolling
 * never falsely locks the user into manual-scroll mode.
 */
export const PROGRAMMATIC_SCROLL_GRACE_MS = 1200;

export interface LyricScrollTargetInput {
  containerTop: number;
  containerHeight: number;
  containerScrollTop: number;
  elementTop: number;
  elementHeight: number;
  singMode: boolean;
}

/**
 * Computes the exact vertical `scrollTop` target to position an active lyric
 * line in Apple Music's upper-third reading focal zone (immune to offsetParent quirks).
 */
export function computeLyricScrollTargetTop(
  input: LyricScrollTargetInput
): number {
  const {
    containerTop,
    containerHeight,
    containerScrollTop,
    elementTop,
    elementHeight,
    singMode,
  } = input;

  if (!Number.isFinite(containerHeight) || containerHeight <= 0) {
    return 0;
  }

  const relativeTop = elementTop - containerTop + containerScrollTop;
  const focalRatio = singMode ? 0.36 : 0.28;
  const targetTop =
    relativeTop - containerHeight * focalRatio + elementHeight / 2;

  if (!Number.isFinite(targetTop)) return 0;
  return Math.max(0, Math.round(targetTop));
}

/**
 * Returns true if a native `scroll` event belongs to our own programmatic
 * smooth-scroll animation (within grace window or settled at targetTop)
 * and must therefore NOT pause auto-scroll.
 */
export function shouldIgnoreScrollEvent(
  nowMs: number,
  programmaticUntilMs: number,
  currentScrollTop?: number,
  programmaticTargetTop?: number | null
): boolean {
  if (Number.isFinite(programmaticUntilMs) && nowMs <= programmaticUntilMs) {
    return true;
  }
  if (
    typeof currentScrollTop === 'number' &&
    typeof programmaticTargetTop === 'number' &&
    Number.isFinite(currentScrollTop) &&
    Number.isFinite(programmaticTargetTop) &&
    Math.abs(currentScrollTop - programmaticTargetTop) <= 24
  ) {
    return true;
  }
  return false;
}

/**
 * Resolves which FullScreenPlayer panel should open, matching Apple Music:
 * - If an explicit panel is requested (e.g., clicking Lyrics or Queue icon), honor it.
 * - Otherwise (tapping the mini player bar to re-enter the song), preserve `'lyrics'`
 *   if the user last had Lyrics active so returning lands directly back on the current
 *   lyric line; otherwise default to `'lyrics'` on desktop and `'cover'` on mobile.
 */
export function resolveReopenPanel(
  lastPanel: FullScreenPanel,
  explicitPanel: FullScreenPanel | undefined,
  isDesktop: boolean
): FullScreenPanel {
  if (explicitPanel) {
    return explicitPanel;
  }
  if (lastPanel === 'lyrics') {
    return 'lyrics';
  }
  return isDesktop ? 'lyrics' : 'cover';
}
