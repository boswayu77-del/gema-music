import { NextRequest, NextResponse } from 'next/server';
import { getChartCollectionById } from '@/lib/home-sections';
import { getChartSongs } from '@/lib/ytmusic';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Ranked chart endpoint. Returns exactly `size` songs (100 for "Top 100", 25 for "Top 25")
 * whenever the catalog can supply them; `complete` tells the client if it fell short.
 */
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ chartId: string }> }
) {
  const { chartId } = await context.params;
  const chart = getChartCollectionById(chartId);
  if (!chart) {
    return NextResponse.json({ error: 'Tangga lagu tidak ditemukan.' }, { status: 404 });
  }

  try {
    const { tracks, complete } = await getChartSongs(
      chart.id,
      chart.queries,
      chart.size
    );
    return NextResponse.json(
      {
        chartId: chart.id,
        size: chart.size,
        count: tracks.length,
        complete,
        tracks,
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=1800',
        },
      }
    );
  } catch (error) {
    console.error('[api/music/chart] Error:', error);
    return NextResponse.json(
      { error: 'Gagal memuat tangga lagu saat ini.' },
      { status: 502 }
    );
  }
}
