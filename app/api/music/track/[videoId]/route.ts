import { NextRequest, NextResponse } from 'next/server';
import { getTrackDetail } from '@/lib/ytmusic';
import { isValidVideoId } from '@/lib/ytmusic-validators';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ videoId: string }> }
) {
  const { videoId } = await context.params;
  if (!isValidVideoId(videoId)) {
    return NextResponse.json(
      { error: 'ID lagu tidak valid.' },
      { status: 400 }
    );
  }

  const { searchParams } = new URL(req.url);
  const titleHint = searchParams.get('title')?.slice(0, 200) || null;
  const artistHint = searchParams.get('artist')?.slice(0, 200) || null;
  const rawDuration = Number(searchParams.get('duration'));
  const durationHint =
    Number.isFinite(rawDuration) && rawDuration > 0 && rawDuration < 7200
      ? Math.round(rawDuration)
      : undefined;

  try {
    const detail = await getTrackDetail(videoId, {
      title: titleHint,
      artist: artistHint,
      durationSeconds: durationHint,
    });
    return NextResponse.json(detail);
  } catch (error) {
    console.error('[api/music/track] Error:', error);
    return NextResponse.json(
      { error: 'Gagal mengambil detail lagu dan lirik.' },
      { status: 502 }
    );
  }
}
