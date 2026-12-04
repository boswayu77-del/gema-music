import { NextRequest, NextResponse } from 'next/server';
import { resolveSongArtwork } from '@/lib/ytmusic';
import { isValidVideoId } from '@/lib/ytmusic-validators';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Resolves the real square HD album cover for a track whose own thumbnail was only a
 * YouTube video frame. Never returns a video frame.
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ videoId: string }> }
) {
  const { videoId } = await context.params;
  if (!isValidVideoId(videoId)) {
    return NextResponse.json({ error: 'ID lagu tidak valid' }, { status: 400 });
  }

  const title = (req.nextUrl.searchParams.get('title') || '').trim().slice(0, 150);
  const artist = (req.nextUrl.searchParams.get('artist') || '').trim().slice(0, 150);

  const thumbnail = await resolveSongArtwork(videoId, title, artist);
  return NextResponse.json(
    { videoId, thumbnail },
    {
      headers: {
        'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
      },
    }
  );
}
