import { NextRequest, NextResponse } from 'next/server';
import { getAlbum } from '@/lib/ytmusic';
import { isValidBrowseId } from '@/lib/ytmusic-validators';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ browseId: string }> }
) {
  const { browseId } = await context.params;
  if (!isValidBrowseId(browseId)) {
    return NextResponse.json(
      { error: 'ID album tidak valid.' },
      { status: 400 }
    );
  }

  try {
    const album = await getAlbum(browseId);
    return NextResponse.json(album);
  } catch (error) {
    console.error('[api/music/album] Error:', error);
    return NextResponse.json(
      { error: 'Gagal memuat detail album.' },
      { status: 502 }
    );
  }
}
