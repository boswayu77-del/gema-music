const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
const BROWSE_ID_REGEX = /^[a-zA-Z0-9_-]{2,80}$/;
const RANGE_HEADER_REGEX = /^bytes=\d+-\d*$/;

export function isValidVideoId(id: string | null | undefined): id is string {
  return typeof id === 'string' && VIDEO_ID_REGEX.test(id.trim());
}

export function isValidBrowseId(id: string | null | undefined): id is string {
  return typeof id === 'string' && BROWSE_ID_REGEX.test(id.trim());
}

export function isValidRangeHeader(header: string | null | undefined): header is string {
  return typeof header === 'string' && RANGE_HEADER_REGEX.test(header.trim());
}

export function extractVideoId(input: string | null | undefined): string | null {
  if (!input) return null;
  const str = String(input).trim();
  if (
    str.startsWith('MPREb_') ||
    str.startsWith('UC') ||
    str.startsWith('VL') ||
    str.startsWith('PL')
  ) {
    return null;
  }
  const urlMatch = str.match(
    /(?:youtu\.be\/|music\.youtube\.com\/(?:watch\?v=|watch\?.+&v=)|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/))([a-zA-Z0-9_-]{11})/
  );
  if (urlMatch) return urlMatch[1];
  if (VIDEO_ID_REGEX.test(str)) return str;
  return null;
}

export function extractBrowseId(input: string | null | undefined): string | null {
  if (!input) return null;
  const str = String(input).trim();
  const channelMatch = str.match(
    /(?:channel\/|browse\/|artist\/)(UC[a-zA-Z0-9_-]+|FEmusic_[a-zA-Z0-9_-]+)/
  );
  if (channelMatch) return channelMatch[1];
  const playlistMatch = str.match(/[?&]list=([a-zA-Z0-9_-]+)/);
  if (playlistMatch) {
    const listId = playlistMatch[1];
    return listId.startsWith('VL') ? listId : `VL${listId}`;
  }
  return isValidBrowseId(str) ? str : null;
}

/**
 * Strict SSRF allowlist for upstream audio stream proxy.
 * Only permits HTTPS URLs hosted on Google's media CDN (*.googlevideo.com).
 */
export function isAllowedAudioHost(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return host === 'googlevideo.com' || host.endsWith('.googlevideo.com');
  } catch {
    return false;
  }
}

export function isSafeImageUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function upgradeThumbnailUrl(
  rawUrl: string | null | undefined,
  size: number = 800
): string | null {
  if (!rawUrl || !isSafeImageUrl(rawUrl)) return null;
  if (rawUrl.includes('googleusercontent.com') || rawUrl.includes('ggpht.com')) {
    if (/=w\d+-h\d+/.test(rawUrl)) {
      return rawUrl.replace(/=w\d+-h\d+[^&]*/, `=w${size}-h${size}-l90-rj`);
    }
    if (/=s\d+/.test(rawUrl)) {
      return rawUrl.replace(/=s\d+[^&]*/, `=s${size}-c-k-c0x00ffffff-no-rj`);
    }
  }
  return rawUrl;
}

export function parseDurationToSeconds(duration: string | null | undefined): number {
  if (!duration) return 0;
  const parts = duration
    .trim()
    .split(':')
    .map((p) => Number.parseInt(p, 10));
  if (parts.some((n) => Number.isNaN(n) || n < 0)) return 0;
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  return 0;
}
