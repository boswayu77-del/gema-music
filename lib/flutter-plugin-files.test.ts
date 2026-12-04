import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  buildFlutterApkProjectZip,
  buildFlutterPluginZip,
  loadFlutterPluginManifest,
} from './flutter-plugin-files';

test('buildFlutterApkProjectZip produces CI-ready Flutter APK archive with root pubspec, gradlew (0755), gradle-wrapper.jar, and local plugin', async () => {
  const zipBuf = await buildFlutterApkProjectZip();
  assert.ok(zipBuf.length > 40_000, 'ZIP should include full project and gradle-wrapper.jar');

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'gema-apk-zip-'));
  const zipFile = path.join(tmpDir, 'gemamusic_flutter_apk.zip');
  await fs.writeFile(zipFile, zipBuf);

  try {
    const out = execFileSync(
      'python3',
      [
        '-c',
        `
import json, zipfile
with zipfile.ZipFile(${JSON.stringify(zipFile)}, 'r') as zf:
    assert zf.testzip() is None, 'ZIP CRC failed'
    names = set(zf.namelist())
    required = {
        'pubspec.yaml',
        'lib/main.dart',
        'lib/theme/gema_theme.dart',
        'lib/data/gema_catalog_service.dart',
        'lib/state/gema_app_state.dart',
        'lib/widgets/gema_home_widgets.dart',
        'lib/widgets/gema_bottom_chrome.dart',
        'lib/screens/chart_detail_screen.dart',
        'lib/screens/home_screen.dart',
        'lib/screens/explore_radio_library_search_screens.dart',
        'lib/screens/full_screen_player_sheet.dart',
        'android/gradlew',
        'android/gradlew.bat',
        'android/settings.gradle',
        'android/build.gradle',
        'android/gradle.properties',
        'android/gradle/wrapper/gradle-wrapper.properties',
        'android/gradle/wrapper/gradle-wrapper.jar',
        'android/app/build.gradle',
        'android/app/src/main/AndroidManifest.xml',
        'android/app/src/main/kotlin/com/gemamusic/example/MainActivity.kt',
        'android/app/src/main/res/values/styles.xml',
        'android/app/src/main/res/drawable/launch_background.xml',
        'android/app/src/main/res/drawable/ic_launcher.xml',
        'packages/gema_dynamic_island_player/pubspec.yaml',
        'packages/gema_dynamic_island_player/lib/src/controller/gema_player_controller.dart',
        'packages/gema_dynamic_island_player/android/build.gradle',
        'packages/gema_dynamic_island_player/android/src/main/kotlin/com/gemamusic/dynamicisland/GemaDynamicIslandPlayerPlugin.kt',
    }
    missing = required - names
    assert not missing, f'Missing entries: {missing}'
    pubspec = zf.read('pubspec.yaml').decode('utf-8')
    assert 'path: ./packages/gema_dynamic_island_player' in pubspec
    controller_src = zf.read('packages/gema_dynamic_island_player/lib/src/controller/gema_player_controller.dart').decode('utf-8')
    assert 'skipToIndex(' in controller_src
    assert 'setPlaybackSpeed(' in controller_src
    island_src = zf.read('packages/gema_dynamic_island_player/lib/src/ui/gema_dynamic_island.dart').decode('utf-8')
    assert 'SpringSimulation' in island_src
    service_src = zf.read('packages/gema_dynamic_island_player/android/src/main/kotlin/com/gemamusic/dynamicisland/service/GemaPlaybackService.kt').decode('utf-8')
    assert 'DefaultHttpDataSource' in service_src
    catalog_src = zf.read('lib/data/gema_catalog_service.dart').decode('utf-8')
    assert 'resolveFullAudioTrack' in catalog_src
    assert 'translateLyricsLines' in catalog_src
    gradlew_info = zf.getinfo('android/gradlew')
    mode = (gradlew_info.external_attr >> 16) & 0o777
    assert mode == 0o755, f'Expected gradlew mode 0755, got {oct(mode)}'
    jar_bytes = zf.read('android/gradle/wrapper/gradle-wrapper.jar')
    assert jar_bytes[:2] == b'PK', 'gradle-wrapper.jar must be a valid binary JAR'
    print(json.dumps({'count': len(names), 'mode': oct(mode)}))
        `,
      ],
      { encoding: 'utf8' }
    );
    const parsed = JSON.parse(out.trim()) as { count: number; mode: string };
    assert.ok(parsed.count >= 34);
    assert.equal(parsed.mode, '0o755');
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('buildFlutterPluginZip packages standalone plugin with buildable example gradlew and full parity UI', async () => {
  const manifest = await loadFlutterPluginManifest();
  assert.ok(manifest.totalFiles >= 34);

  const zipBuf = await buildFlutterPluginZip();
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'gema-plugin-zip-'));
  const zipFile = path.join(tmpDir, 'gema_dynamic_island_player.zip');
  await fs.writeFile(zipFile, zipBuf);

  try {
    execFileSync('python3', [
      '-c',
      `
import zipfile
with zipfile.ZipFile(${JSON.stringify(zipFile)}, 'r') as zf:
    assert zf.testzip() is None
    names = set(zf.namelist())
    assert 'gema_dynamic_island_player/pubspec.yaml' in names
    assert 'gema_dynamic_island_player/example/android/gradlew' in names
    assert 'gema_dynamic_island_player/example/android/gradle/wrapper/gradle-wrapper.jar' in names
    assert 'gema_dynamic_island_player/example/lib/screens/home_screen.dart' in names
    assert 'gema_dynamic_island_player/example/lib/screens/chart_detail_screen.dart' in names
    assert 'gema_dynamic_island_player/example/lib/screens/full_screen_player_sheet.dart' in names
      `,
    ]);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
