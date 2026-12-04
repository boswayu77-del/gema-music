import { NextRequest, NextResponse } from 'next/server';
import { getAudioStream, searchMusic } from '@/lib/ytmusic';
import { selectBestAlternateVideo } from '@/lib/lyrics-parser';
import {
  isAllowedAudioHost,
  isValidRangeHeader,
  isValidVideoId,
} from '@/lib/ytmusic-validators';

export const dynamic = 'force-dynamic';

async function findEmbeddableAlternateVideoId(
  videoId: string,
  title?: string | null,
  artist?: string | null,
  targetDurationSeconds: number = 0
): Promise<string | null> {
  try {
    let query = `${artist || ''} ${title || ''}`.trim();
    if (!query) {
      const oembedRes = await fetch(
        `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&format=json`,
        { signal: AbortSignal.timeout(4000) }
      );
      if (oembedRes.ok) {
        const oembed = await oembedRes.json();
        const cleanAuthor = String(oembed.author_name || '')
          .replace(/\s*-\s*Topic/i, '')
          .trim();
        query = `${cleanAuthor} ${oembed.title || ''}`.trim();
      }
    }
    if (!query) return null;

    // Prefer Official Audio / Lyric uploads matching studio duration over Official Music Videos with long intros
    const searchRes = await searchMusic(`${query} official audio`, 'videos');
    const audioMatch = selectBestAlternateVideo(
      searchRes.videos,
      videoId,
      targetDurationSeconds
    );
    if (audioMatch) return audioMatch;

    const fallbackRes = await searchMusic(`${query} lyrics`, 'videos');
    return selectBestAlternateVideo(
      fallbackRes.videos,
      videoId,
      targetDurationSeconds
    );
  } catch {
    return null;
  }
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ videoId: string }> }
) {
  const { videoId } = await context.params;
  if (!isValidVideoId(videoId)) {
    return NextResponse.json(
      { error: 'ID audio tidak valid.' },
      { status: 400 }
    );
  }

  const { searchParams } = new URL(req.url);
  const isProbe = searchParams.get('probe') === '1';
  const needAlt = searchParams.get('alt') === '1';
  const rawDuration = Number(searchParams.get('duration'));
  const targetDuration =
    Number.isFinite(rawDuration) && rawDuration > 0 && rawDuration < 7200
      ? Math.round(rawDuration)
      : 0;

  if (needAlt) {
    const title = searchParams.get('title');
    const artist = searchParams.get('artist');
    const fallbackVideoId = await findEmbeddableAlternateVideoId(
      videoId,
      title,
      artist,
      targetDuration
    );
    return NextResponse.json({ fallbackVideoId });
  }

  try {
    const streamInfo = await getAudioStream(videoId);
    const hasDirectStream = Boolean(
      streamInfo && isAllowedAudioHost(streamInfo.url)
    );

    if (isProbe) {
      if (hasDirectStream) {
        return NextResponse.json({
          available: true,
          mimeType: streamInfo!.mimeType,
        });
      }
      const title = searchParams.get('title');
      const artist = searchParams.get('artist');
      const fallbackVideoId = await findEmbeddableAlternateVideoId(
        videoId,
        title,
        artist,
        targetDuration
      );
      return NextResponse.json({
        available: false,
        fallbackVideoId,
      });
    }

    if (!hasDirectStream || !streamInfo) {
      return NextResponse.json(
        { error: 'Stream audio langsung tidak tersedia.' },
        { status: 404 }
      );
    }

    const incomingRange = req.headers.get('range');
    const upstreamHeaders: Record<string, string> = {
      'User-Agent':
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
      Accept: '*/*',
    };

    if (incomingRange && isValidRangeHeader(incomingRange)) {
      upstreamHeaders['Range'] = incomingRange;
    }

    const upstreamRes = await fetch(streamInfo.url, {
      headers: upstreamHeaders,
      redirect: 'follow',
      signal: req.signal,
    });

    if (!upstreamRes.ok && upstreamRes.status !== 206) {
      return NextResponse.json(
        { error: 'Gagal mengalirkan audio dari sumber.' },
        { status: 502 }
      );
    }

    if (upstreamRes.url && !isAllowedAudioHost(upstreamRes.url)) {
      return NextResponse.json(
        { error: 'Sumber audio ditolak.' },
        { status: 403 }
      );
    }

    const responseHeaders = new Headers();
    responseHeaders.set(
      'Content-Type',
      upstreamRes.headers.get('content-type') ||
        streamInfo.mimeType ||
        'audio/mp4'
    );
    responseHeaders.set('Accept-Ranges', 'bytes');
    responseHeaders.set('Cache-Control', 'private, max-age=300');

    const contentLength = upstreamRes.headers.get('content-length');
    if (contentLength) {
      responseHeaders.set('Content-Length', contentLength);
    }

    const contentRange = upstreamRes.headers.get('content-range');
    if (contentRange) {
      responseHeaders.set('Content-Range', contentRange);
    }

    return new Response(upstreamRes.body, {
      status: upstreamRes.status,
      headers: responseHeaders,
    });
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') {
      return new Response(null, { status: 499 });
    }
    console.error('[api/music/stream] Error:', error);
    if (isProbe) {
      return NextResponse.json({ available: false, fallbackVideoId: null });
    }
    return NextResponse.json(
      { error: 'Terjadi kendala saat memutar audio.' },
      { status: 502 }
    );
  }
}
