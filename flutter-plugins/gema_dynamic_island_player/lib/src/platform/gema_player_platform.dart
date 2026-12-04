import 'dart:async';
import 'package:flutter/services.dart';
import '../models/gema_track.dart';

/// Low-level Platform Channel bridge connecting Flutter Dart UI
/// with Kotlin Android Foreground Service + MediaSessionCompat.
class GemaPlayerPlatform {
  GemaPlayerPlatform._();

  static final GemaPlayerPlatform instance = GemaPlayerPlatform._();

  static const MethodChannel _methodChannel =
      MethodChannel('com.gemamusic.dynamicisland/methods');
  static const EventChannel _eventChannel =
      EventChannel('com.gemamusic.dynamicisland/events');

  Stream<dynamic>? _rawStream;
  Stream<GemaPlaybackState>? _stateStream;
  Stream<String>? _commandStream;

  Stream<dynamic> get _events {
    _rawStream ??= _eventChannel.receiveBroadcastStream().asBroadcastStream();
    return _rawStream!;
  }

  /// Real-time playback state stream emitted from native Android Media3 + MediaSession.
  Stream<GemaPlaybackState> get playbackStateStream {
    _stateStream ??= _events
        .where((event) => event is Map && !event.containsKey('command'))
        .map((event) => GemaPlaybackState.fromMap(event as Map<dynamic, dynamic>))
        .asBroadcastStream();
    return _stateStream!;
  }

  /// Perintah dari notifikasi / Dynamic Island melayang yang harus ditangani Dart
  /// (mis. `next` & `previous` karena antrean dikelola di sisi Flutter).
  Stream<String> get commandStream {
    _commandStream ??= _events
        .where((event) => event is Map && event['command'] is String)
        .map((event) => (event as Map)['command'] as String)
        .asBroadcastStream();
    return _commandStream!;
  }

  /// Kirim lirik lagu [trackId] ke native supaya Dynamic Island di luar aplikasi
  /// (overlay) dan kartu media/notifikasi ikut menampilkan lirik.
  /// [lines] kosong = hapus lirik.
  Future<void> setLyrics({
    required String trackId,
    required List<Map<String, Object?>> lines,
    required bool synced,
    double offsetSec = 0.0,
  }) async {
    try {
      await _methodChannel.invokeMethod<void>('setLyrics', <String, dynamic>{
        'trackId': trackId,
        'lines': lines,
        'synced': synced,
        'offsetSec': offsetSec,
      });
    } catch (_) {}
  }

  Future<void> setLyricOffset(double offsetSec) async {
    try {
      await _methodChannel
          .invokeMethod<void>('setLyricOffset', <String, dynamic>{'offsetSec': offsetSec});
    } catch (_) {}
  }

  /// Samakan mode kartu island native (Pemutar / Lirik / Karaoke) dengan Dart.
  Future<void> setIslandMode(String mode) async {
    try {
      await _methodChannel.invokeMethod<void>('setIslandMode', <String, dynamic>{'mode': mode});
    } catch (_) {}
  }

  /// Mode tersimpan di sisi native (dipakai saat app dibuka ulang).
  Future<String?> getIslandMode() async {
    try {
      return await _methodChannel.invokeMethod<String>('getIslandMode');
    } catch (_) {
      return null;
    }
  }

  /// Status Dynamic Island melayang: `enabled` (pilihan user) & `granted` (izin sistem).
  Future<GemaOverlayStatus> overlayStatus() async {
    try {
      final result = await _methodChannel.invokeMethod<dynamic>('overlayStatus');
      return GemaOverlayStatus.fromMap(result);
    } catch (_) {
      return const GemaOverlayStatus(enabled: false, granted: false, supported: false);
    }
  }

  Future<GemaOverlayStatus> setOverlayEnabled(bool enabled) async {
    try {
      final result = await _methodChannel
          .invokeMethod<dynamic>('setOverlayEnabled', <String, dynamic>{'enabled': enabled});
      return GemaOverlayStatus.fromMap(result);
    } catch (_) {
      return const GemaOverlayStatus(enabled: false, granted: false, supported: false);
    }
  }

  /// Membuka layar izin "Tampil di atas aplikasi lain" untuk aplikasi ini.
  Future<GemaOverlayStatus> requestOverlayPermission() async {
    try {
      final result = await _methodChannel.invokeMethod<dynamic>('requestOverlayPermission');
      return GemaOverlayStatus.fromMap(result);
    } catch (_) {
      return const GemaOverlayStatus(enabled: false, granted: false, supported: false);
    }
  }

  /// Id lagu (dari [ids]) yang sudah tersimpan penuh di cache audio native -> bisa diputar offline.
  Future<Set<String>> cachedIds(Iterable<String> ids) async {
    try {
      final r = await _methodChannel
          .invokeMethod<dynamic>('cachedIds', <String, dynamic>{'ids': ids.toList()});
      return (r is List) ? r.map((e) => e.toString()).toSet() : <String>{};
    } catch (_) {
      return <String>{};
    }
  }

  Future<void> removeCache(String id) async {
    try {
      await _methodChannel.invokeMethod<void>('removeCache', <String, dynamic>{'id': id});
    } catch (_) {}
  }

  Future<void> clearCache() async {
    try {
      await _methodChannel.invokeMethod<void>('clearCache');
    } catch (_) {}
  }

  Future<int> cacheSize() async {
    try {
      final r = await _methodChannel.invokeMethod<dynamic>('cacheSize');
      return r is num ? r.toInt() : 0;
    } catch (_) {
      return 0;
    }
  }

  /// Folder penyimpanan internal aplikasi (dipakai menyimpan cover offline).
  Future<String?> filesDir() async {
    try {
      return await _methodChannel.invokeMethod<String>('filesDir');
    } catch (_) {
      return null;
    }
  }

  /// Loads a queue of tracks into the Android Foreground Playback Service and starts playing.
  Future<void> setQueue(
    List<GemaTrack> tracks, {
    int initialIndex = 0,
    bool autoPlay = true,
  }) async {
    await _methodChannel.invokeMethod<void>('setQueue', <String, dynamic>{
      'tracks': tracks.map((t) => t.toMap()).toList(growable: false),
      'initialIndex': initialIndex.clamp(0, tracks.isEmpty ? 0 : tracks.length - 1),
      'autoPlay': autoPlay,
    });
  }

  Future<void> play() => _methodChannel.invokeMethod<void>('play');

  Future<void> pause() => _methodChannel.invokeMethod<void>('pause');

  Future<void> togglePlayPause() =>
      _methodChannel.invokeMethod<void>('togglePlayPause');

  Future<void> next() => _methodChannel.invokeMethod<void>('next');

  Future<void> previous() => _methodChannel.invokeMethod<void>('previous');

  Future<void> seekTo(Duration position) async {
    await _methodChannel.invokeMethod<void>('seekTo', <String, dynamic>{
      'positionMs': position.inMilliseconds.clamp(0, 86400000),
    });
  }

  Future<void> skipToIndex(int index) async {
    await _methodChannel.invokeMethod<void>('skipToIndex', <String, dynamic>{
      'index': index,
    });
  }

  Future<void> setPlaybackSpeed(double speed) async {
    await _methodChannel.invokeMethod<void>('setPlaybackSpeed', <String, dynamic>{
      'speed': speed,
    });
  }

  Future<void> setRepeatMode(int mode) async {
    await _methodChannel.invokeMethod<void>('setRepeatMode', <String, dynamic>{
      'mode': mode,
    });
  }

  Future<void> stop() => _methodChannel.invokeMethod<void>('stop');

  Future<GemaPlaybackState> getCurrentState() async {
    final result = await _methodChannel.invokeMethod<dynamic>('getState');
    if (result is Map) {
      return GemaPlaybackState.fromMap(result);
    }
    return GemaPlaybackState.empty;
  }
}

/// Status fitur Dynamic Island melayang di luar aplikasi.
class GemaOverlayStatus {
  final bool enabled;
  final bool granted;
  final bool supported;

  const GemaOverlayStatus({
    required this.enabled,
    required this.granted,
    this.supported = true,
  });

  /// Aktif sepenuhnya bila user menyalakan DAN izin sistem sudah diberikan.
  bool get active => supported && enabled && granted;

  factory GemaOverlayStatus.fromMap(dynamic raw) {
    if (raw is Map) {
      return GemaOverlayStatus(
        enabled: raw['enabled'] == true,
        granted: raw['granted'] == true,
      );
    }
    return const GemaOverlayStatus(enabled: false, granted: false, supported: false);
  }
}
