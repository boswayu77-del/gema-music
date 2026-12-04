import { NextRequest, NextResponse } from 'next/server';
import { getArtist } from '@/lib/ytmusic';
import { isValidBrowseId } from '@/lib/ytmusic-validators';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ browseId: string }> }
) {
  const { browseId } = await context.params;
  if (!isValidBrowseId(browseId)) {
    return NextResponse.json(
      { error: 'ID artis tidak valid.' },
      { status: 400 }
    );
  }

  try {
    const artist = await getArtist(browseId);
    return NextResponse.json(artist);
  } catch (error) {
    console.error('[api/music/artist] Error:', error);
    return NextResponse.json(
      { error: 'Gagal memuat profil artis.' },
      { status: 502 }
    );
  }
}
