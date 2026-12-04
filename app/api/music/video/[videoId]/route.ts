import { NextRequest, NextResponse } from 'next/server';
import { searchMusic } from '@/lib/ytmusic';
import { isValidVideoId } from '@/lib/ytmusic-validators';

export const runtime = 'nodejs';

interface VideoMatchPayload {
  videoId: string;
  title: string;
  artist: string;
  isOfficialMatch: boolean;
}

const videoCache = new Map<
  string,
  { value: VideoMatchPayload; expiresAt: number }
>();
const CACHE_TTL_MS = 30 * 60 * 1000;

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ videoId: string }> }
) {
  const { videoId } = await context.params;
  if (!isValidVideoId(videoId)) {
    return NextResponse.json({ error: 'ID lagu tidak valid' }, { status: 400 });
  }

  const title = req.nextUrl.searchParams.get('title')?.trim() || '';
  const artist = req.nextUrl.searchParams.get('artist')?.trim() || '';

  const cacheKey = `${videoId}:${title.toLowerCase()}:${artist.toLowerCase()}`;
  const cached = videoCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json(cached.value);
  }

  let result: VideoMatchPayload = {
    videoId,
    title: title || 'Video Musik',
    artist: artist || '',
    isOfficialMatch: false,
  };

  if (title) {
    try {
      const query = `${title} ${artist} official music video`.trim();
      const search = await searchMusic(query, 'videos');
      const candidates = search.videos || [];
      const titleLower = title.toLowerCase();

      const official =
        candidates.find((v) => {
          const vt = v.title.toLowerCase();
          return (
            v.videoId &&
            (vt.includes('official') || vt.includes('music video') || vt.includes('mv')) &&
            (vt.includes(titleLower.split('(')[0].trim()) || candidates.length === 1)
          );
        }) || candidates[0];

      if (official?.videoId && isValidVideoId(official.videoId)) {
        result = {
          videoId: official.videoId,
          title: official.title || title,
          artist: official.artist || artist,
          isOfficialMatch: true,
        };
      }
    } catch {
      // Fallback cleanly to current track videoId
    }
  }

  if (videoCache.size > 150) {
    const oldest = videoCache.keys().next().value;
    if (oldest !== undefined) videoCache.delete(oldest);
  }
  videoCache.set(cacheKey, { value: result, expiresAt: Date.now() + CACHE_TTL_MS });

  return NextResponse.json(result);
}
