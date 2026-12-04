import type { Track } from './types';

/**
 * Artwork policy for GemaMusic: show HD album / artist PHOTOS only.
 * YouTube video frames (i.ytimg.com/vi/<id>/hqdefault.jpg, 4:3 with black bars)
 * are never displayed as covers — they look like video snapshots once
 * center-cropped into a square.
 */

/** True for YouTube video snapshot URLs (hqdefault / maxresdefault / sddefault / ...). */
export function isVideoFrameUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    const isYtImgHost =
      host === 'img.youtube.com' ||
      host === 'ytimg.com' ||
      host.endsWith('.ytimg.com');
    if (!isYtImgHost) return false;
    return /\/vi(_webp)?\//.test(parsed.pathname);
  } catch {
    return false;
  }
}

function isGoogleImageHost(host: string): boolean {
  return (
    host === 'googleusercontent.com' ||
    host.endsWith('.googleusercontent.com') ||
    host === 'ggpht.com' ||
    host.endsWith('.ggpht.com')
  );
}

/**
 * Returns an HD square-photo URL, or null when the URL is missing, unsafe, or a video frame.
 * Google-hosted artwork gets its size suffix rewritten to `size` x `size`.
 */
export function toHdArtworkUrl(
  url: string | null | undefined,
  size: number = 800
): string | null {
  if (!url) return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  if (isVideoFrameUrl(url)) return null;

  if (isGoogleImageHost(parsed.hostname.toLowerCase())) {
    const px = Math.max(64, Math.min(1600, Math.round(size)));
    if (/=w\d+-h\d+/.test(url)) {
      return url.replace(/=w\d+-h\d+[^&]*/, `=w${px}-h${px}-l90-rj`);
    }
    if (/=s\d+/.test(url)) {
      return url.replace(/=s\d+[^&]*/, `=s${px}-c-k-c0x00ffffff-no-rj`);
    }
  }
  return url;
}

/** True when the track already carries a usable HD photo (not a video frame). */
export function hasHdArtwork(track: Pick<Track, 'thumbnail'> | null | undefined): boolean {
  return Boolean(track && toHdArtworkUrl(track.thumbnail));
}

/** Hint URL for a Web App Manifest / MediaSession (null when only a video frame exists). */
export function toMediaSessionArtwork(url: string | null | undefined): string | null {
  return toHdArtworkUrl(url, 512);
}
