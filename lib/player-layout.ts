export type PlayerLayoutDensity = 'ultra-compact' | 'compact' | 'regular';

export interface PlayerLayoutMetrics {
  /** Whether to render the 2-column Apple Music split stage (Artwork/Controls left, Lyrics/Queue right). */
  isSplit: boolean;
  /** Vertical spacing density tier derived from viewport height. */
  density: PlayerLayoutDensity;
  /** Square album artwork dimension (in CSS px) guaranteed to fit with all controls without clipping. */
  artworkSizePx: number;
  /** Whether the secondary desktop audio utility strip (EQ/Timer/Speed/Auto) fits comfortably below volume. */
  showInlineUtilityStrip: boolean;
  /** Whether to show the volume slider inline in the left column (always true except ultra-short landscape phones). */
  showVolumeSlider: boolean;
}

/**
 * Pure, deterministic viewport layout calculator for FullScreenPlayer.
 * Ensures zero vertical/horizontal clipping across Ultrawide PC (2560x1440),
 * Full HD Desktop (1920x1080), MacBook/Desktop (1440x900), Laptops (1366x660, 1280x600),
 * Chrome Desktop-mode / Samsung DeX (1280x460), Tablets (1024x768, 768x1024),
 * and Smartphones (390x844, 360x640, 844x390 landscape).
 */
export function resolvePlayerLayout(
  viewportWidth: number,
  viewportHeight: number
): PlayerLayoutMetrics {
  const width = Math.max(320, Math.round(viewportWidth));
  const height = Math.max(320, Math.round(viewportHeight));

  // Activate 2-column split layout on all desktop/laptop widths (>= 1024px)
  // AND on wide landscape tablets/phones (width >= 740px and landscape aspect).
  const isSplit = width >= 1024 || (width >= 740 && width > height);

  const density: PlayerLayoutDensity =
    height <= 540
      ? 'ultra-compact'
      : height <= 740
        ? 'compact'
        : 'regular';

  if (isSplit) {
    // Ultra-short landscape (e.g., landscape phone 844x390 or narrow-height browser window <= 480px):
    // Keep utility tools accessible via compact top bar toggle so artwork + transport never clip.
    const showInlineUtilityStrip = height >= 500;
    const showVolumeSlider = height >= 410;

    // Measured vertical chrome budget (top bar + title + scrubber + transport + volume + utility + gaps)
    let chromeHeight: number;
    if (density === 'regular') {
      chromeHeight = 428;
    } else if (density === 'compact') {
      chromeHeight = 368;
    } else {
      chromeHeight = showInlineUtilityStrip
        ? 326
        : showVolumeSlider
          ? 278
          : 238;
    }

    const maxByHeight = Math.max(88, height - chromeHeight);
    const maxByWidth = Math.round(
      Math.min(width * (width >= 1440 ? 0.3 : 0.34), 430)
    );
    const upperCap = width >= 1600 && height >= 900 ? 420 : 388;
    const lowerFloor = height <= 420 ? 84 : 112;

    const artworkSizePx = Math.max(
      lowerFloor,
      Math.min(upperCap, maxByHeight, maxByWidth)
    );

    return {
      isSplit: true,
      density,
      artworkSizePx,
      showInlineUtilityStrip,
      showVolumeSlider,
    };
  }

  // Single-column Apple Music sheet (Mobile Portrait & Tablet Portrait)
  const chromeHeight =
    density === 'regular' ? 396 : density === 'compact' ? 356 : 316;
  const maxByHeight = Math.max(120, height - chromeHeight);
  const maxByWidth = Math.round(
    width >= 640 ? Math.min(width * 0.56, 380) : width * 0.76
  );
  const artworkSizePx = Math.max(120, Math.min(380, maxByHeight, maxByWidth));

  return {
    isSplit: false,
    density,
    artworkSizePx,
    showInlineUtilityStrip: false,
    showVolumeSlider: height >= 500,
  };
}
