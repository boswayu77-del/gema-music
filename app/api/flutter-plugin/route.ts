import { NextResponse } from 'next/server';
import { loadFlutterPluginManifest } from '@/lib/flutter-plugin-files';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const manifest = await loadFlutterPluginManifest();
    return NextResponse.json(manifest, {
      headers: { 'Cache-Control': 'public, max-age=60' },
    });
  } catch (err) {
    console.error('[api/flutter-plugin] Failed to load plugin files:', err);
    return NextResponse.json(
      { error: 'Gagal memuat file plugin Flutter.' },
      { status: 500 }
    );
  }
}
