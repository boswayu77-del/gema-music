import { NextResponse } from 'next/server';
import { getRadioStations } from '@/lib/ytmusic';

export async function GET() {
  try {
    const stations = await getRadioStations();
    return NextResponse.json(
      { stations },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
        },
      }
    );
  } catch (err) {
    console.error('[GemaMusic] radio stations error:', err);
    return NextResponse.json(
      { stations: [], error: 'Gagal memuat stasiun radio.' },
      { status: 500 }
    );
  }
}
