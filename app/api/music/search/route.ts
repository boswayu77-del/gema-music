import { NextRequest, NextResponse } from 'next/server';
import { searchMusic } from '@/lib/ytmusic';

export const dynamic = 'force-dynamic';

const ALLOWED_FILTERS = new Set([
  'all',
  'songs',
  'videos',
  'albums',
  'artists',
  'playlists',
]);

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get('q') || '').trim();
  const rawFilter = (searchParams.get('filter') || 'all').toLowerCase();
  const filter = ALLOWED_FILTERS.has(rawFilter) ? rawFilter : 'all';

  if (!q) {
    return NextResponse.json(
      { error: 'Parameter pencarian (q) tidak boleh kosong.' },
      { status: 400 }
    );
  }

  if (q.length > 150) {
    return NextResponse.json(
      { error: 'Kata kunci pencarian terlalu panjang.' },
      { status: 400 }
    );
  }

  try {
    const results = await searchMusic(q, filter);
    return NextResponse.json(results, {
      headers: {
        'Cache-Control': 'public, max-age=120, stale-while-revalidate=300',
      },
    });
  } catch (error) {
    console.error('[api/music/search] Error:', error);
    return NextResponse.json(
      { error: 'Gagal mencari musik saat ini.' },
      { status: 502 }
    );
  }
}
