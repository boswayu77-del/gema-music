import fs from 'node:fs/promises';
import path from 'node:path';
import { buildZipArchive, type ZipEntryInput } from './zip-builder';

export interface PluginSourceFile {
  path: string;
  category: 'dart' | 'kotlin' | 'config' | 'docs';
  language: string;
  content: string;
  bytes: number;
  lines: number;
  binary?: boolean;
}

export interface FlutterPluginManifest {
  name: string;
  version: string;
  description: string;
  androidPackage: string;
  minSdk: number;
  compileSdk: number;
  totalFiles: number;
  totalBytes: number;
  files: PluginSourceFile[];
}

interface RawWalkedFile {
  relPath: string;
  rawBuffer: Buffer;
  binary: boolean;
  executable: boolean;
}

const PLUGIN_FOLDER_NAME = 'gema_dynamic_island_player';
const PLUGIN_ROOT_DIR = path.join(
  process.cwd(),
  'flutter-plugins',
  PLUGIN_FOLDER_NAME
);

const BINARY_EXTENSIONS = new Set(['.jar', '.png', '.jpg', '.jpeg', '.webp', '.ico', '.so']);

function isBinaryPath(relPath: string): boolean {
  const ext = path.extname(relPath).toLowerCase();
  return BINARY_EXTENSIONS.has(ext);
}

function isExecutablePath(relPath: string): boolean {
  const base = path.basename(relPath);
  return base === 'gradlew' || base.endsWith('.sh');
}

function detectMeta(relativePath: string): {
  category: PluginSourceFile['category'];
  language: string;
} {
  if (relativePath.endsWith('.dart')) {
    return { category: 'dart', language: 'dart' };
  }
  if (relativePath.endsWith('.kt')) {
    return { category: 'kotlin', language: 'kotlin' };
  }
  if (relativePath.endsWith('.md')) {
    return { category: 'docs', language: 'markdown' };
  }
  if (relativePath.endsWith('.yaml') || relativePath.endsWith('.yml')) {
    return { category: 'config', language: 'yaml' };
  }
  if (relativePath.endsWith('.gradle')) {
    return { category: 'config', language: 'groovy' };
  }
  if (relativePath.endsWith('.xml')) {
    return { category: 'config', language: 'xml' };
  }
  if (relativePath.endsWith('.properties')) {
    return { category: 'config', language: 'properties' };
  }
  if (relativePath.endsWith('gradlew') || relativePath.endsWith('.bat')) {
    return { category: 'config', language: 'shell' };
  }
  return { category: 'config', language: 'text' };
}

async function walkRawFiles(
  dirPath: string,
  baseDir: string,
  collected: RawWalkedFile[]
): Promise<void> {
  const entries = await fs.readdir(dirPath, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      await walkRawFiles(fullPath, baseDir, collected);
    } else if (entry.isFile()) {
      const rawBuffer = await fs.readFile(fullPath);
      const relPosix = path
        .relative(baseDir, fullPath)
        .split(path.sep)
        .join('/');
      collected.push({
        relPath: relPosix,
        rawBuffer,
        binary: isBinaryPath(relPosix),
        executable: isExecutablePath(relPosix),
      });
    }
  }
}

const PRIORITY_ORDER: Record<string, number> = {
  'README.md': 0,
  'pubspec.yaml': 1,
  'lib/gema_dynamic_island_player.dart': 2,
  'lib/src/ui/gema_dynamic_island.dart': 3,
  'lib/src/controller/gema_player_controller.dart': 4,
  'lib/src/platform/gema_player_platform.dart': 5,
  'lib/src/models/gema_track.dart': 6,
  'android/build.gradle': 7,
  'android/src/main/AndroidManifest.xml': 8,
  'android/src/main/kotlin/com/gemamusic/dynamicisland/GemaDynamicIslandPlayerPlugin.kt': 9,
  'android/src/main/kotlin/com/gemamusic/dynamicisland/service/GemaPlaybackService.kt': 10,
  'android/src/main/kotlin/com/gemamusic/dynamicisland/service/GemaMediaNotificationManager.kt': 11,
  'android/src/main/kotlin/com/gemamusic/dynamicisland/model/GemaTrackData.kt': 12,
  'android/proguard-rules.pro': 13,
  'example/pubspec.yaml': 14,
  'example/lib/main.dart': 15,
  'example/android/settings.gradle': 16,
  'example/android/app/build.gradle': 17,
};

export async function loadFlutterPluginManifest(): Promise<FlutterPluginManifest> {
  const rawFiles: RawWalkedFile[] = [];
  await walkRawFiles(PLUGIN_ROOT_DIR, PLUGIN_ROOT_DIR, rawFiles);

  const files: PluginSourceFile[] = rawFiles
    .filter((f) => !f.binary)
    .map((f) => {
      const content = f.rawBuffer.toString('utf8');
      const { category, language } = detectMeta(f.relPath);
      return {
        path: f.relPath,
        category,
        language,
        content,
        bytes: f.rawBuffer.length,
        lines: content.split('\n').length,
      };
    });

  files.sort((a, b) => {
    const pa = PRIORITY_ORDER[a.path] ?? 99;
    const pb = PRIORITY_ORDER[b.path] ?? 99;
    if (pa !== pb) return pa - pb;
    return a.path.localeCompare(b.path);
  });

  const totalBytes = rawFiles.reduce((sum, f) => sum + f.rawBuffer.length, 0);

  return {
    name: PLUGIN_FOLDER_NAME,
    version: '1.0.0',
    description:
      'Plugin Flutter Music Player + Dynamic Island (Dart + Kotlin Native Android Media3, MediaSession & Foreground Service) untuk Gema Music.',
    androidPackage: 'com.gemamusic.dynamicisland',
    minSdk: 24,
    compileSdk: 35,
    totalFiles: rawFiles.length,
    totalBytes,
    files,
  };
}

/**
 * Packages the standalone Flutter plugin (`gema_dynamic_island_player/`)
 * for installation via `flutter pub add --path=...`, including the complete
 * buildable `example/` Android project & Gradle 8.10.2 wrapper.
 */
export async function buildFlutterPluginZip(): Promise<Buffer> {
  const rawFiles: RawWalkedFile[] = [];
  await walkRawFiles(PLUGIN_ROOT_DIR, PLUGIN_ROOT_DIR, rawFiles);

  const entries: ZipEntryInput[] = rawFiles.map((f) => ({
    path: `${PLUGIN_FOLDER_NAME}/${f.relPath}`,
    content: f.rawBuffer,
    executable: f.executable,
  }));

  return buildZipArchive(entries);
}

/**
 * Packages a root-level, CI/GitHub-Actions-ready Flutter APK project (`gemamusic_flutter_apk.zip`)
 * with `pubspec.yaml`, `lib/main.dart`, `android/gradlew`, `gradle-wrapper.jar`,
 * and the full plugin wired under `packages/gema_dynamic_island_player/`
 * so `flutter build apk --release` (or `./gradlew assembleRelease`) succeeds directly.
 */
export async function buildFlutterApkProjectZip(): Promise<Buffer> {
  const rawFiles: RawWalkedFile[] = [];
  await walkRawFiles(PLUGIN_ROOT_DIR, PLUGIN_ROOT_DIR, rawFiles);

  const entries: ZipEntryInput[] = [];

  for (const file of rawFiles) {
    if (file.relPath.startsWith('example/')) {
      const rootRelPath = file.relPath.slice('example/'.length);
      if (rootRelPath === 'pubspec.yaml') {
        const rewrittenPubspec = file.rawBuffer
          .toString('utf8')
          .replace('path: ../', `path: ./packages/${PLUGIN_FOLDER_NAME}`);
        entries.push({
          path: rootRelPath,
          content: rewrittenPubspec,
        });
      } else {
        entries.push({
          path: rootRelPath,
          content: file.rawBuffer,
          executable: file.executable,
        });
      }
    } else {
      entries.push({
        path: `packages/${PLUGIN_FOLDER_NAME}/${file.relPath}`,
        content: file.rawBuffer,
        executable: file.executable,
      });
    }
  }

  return buildZipArchive(entries);
}
