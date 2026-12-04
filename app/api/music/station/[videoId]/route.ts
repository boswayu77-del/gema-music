import { NextRequest, NextResponse } from 'next/server';
import { getStationTracks } from '@/lib/ytmusic';
import { isValidVideoId } from '@/lib/ytmusic-validators';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ videoId: string }> }
) {
  const { videoId } = await context.params;
  if (!isValidVideoId(videoId)) {
    return NextResponse.json(
      { error: 'ID lagu tidak valid.' },
      { status: 400 }
    );
  }

  try {
    const tracks = await getStationTracks(videoId);
    return NextResponse.json(
      { seedVideoId: videoId, tracks },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=300',
        },
      }
    );
  } catch (err) {
    console.error('[GemaMusic] station error:', err);
    return NextResponse.json(
      { seedVideoId: videoId, tracks: [], error: 'Gagal membuat stasiun.' },
      { status: 500 }
    );
  }
}
