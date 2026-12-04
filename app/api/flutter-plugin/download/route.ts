import { NextRequest, NextResponse } from 'next/server';
import {
  buildFlutterApkProjectZip,
  buildFlutterPluginZip,
} from '@/lib/flutter-plugin-files';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const target = request.nextUrl.searchParams.get('target');
    const isPluginOnly = target === 'plugin';

    const zipBuffer = isPluginOnly
      ? await buildFlutterPluginZip()
      : await buildFlutterApkProjectZip();

    const filename = isPluginOnly
      ? 'gema_dynamic_island_player.zip'
      : 'gemamusic_flutter_apk.zip';

    return new NextResponse(new Uint8Array(zipBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': String(zipBuffer.length),
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('[api/flutter-plugin/download] Failed to build ZIP:', err);
    return NextResponse.json(
      { error: 'Gagal membuat arsip plugin ZIP.' },
      { status: 500 }
    );
  }
}
