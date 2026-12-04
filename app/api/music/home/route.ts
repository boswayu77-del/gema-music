import { NextResponse } from 'next/server';
import { getHomeFeed } from '@/lib/ytmusic';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const data = await getHomeFeed();
    return NextResponse.json(data, {
      headers: {
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
      },
    });
  } catch (error) {
    console.error('[api/music/home] Error:', error);
    return NextResponse.json(
      { error: 'Gagal memuat beranda musik.' },
      { status: 500 }
    );
  }
}
