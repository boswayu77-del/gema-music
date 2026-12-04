import { NextRequest, NextResponse } from 'next/server';
import { getPlaylist } from '@/lib/ytmusic';
import { isValidBrowseId } from '@/lib/ytmusic-validators';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ browseId: string }> }
) {
  const { browseId } = await context.params;
  if (!isValidBrowseId(browseId)) {
    return NextResponse.json(
      { error: 'ID playlist tidak valid.' },
      { status: 400 }
    );
  }

  try {
    const playlist = await getPlaylist(browseId);
    return NextResponse.json(playlist);
  } catch (error) {
    console.error('[api/music/playlist] Error:', error);
    return NextResponse.json(
      { error: 'Gagal memuat playlist.' },
      { status: 502 }
    );
  }
}
