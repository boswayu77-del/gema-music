import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:gema_dynamic_island_player/gema_dynamic_island_player.dart';

/// Daftar lagu yang sudah terdengar penuh dan tersimpan di cache audio native,
/// sehingga bisa diputar tanpa internet. Metadata + cover disimpan lokal agar
/// aplikasi tetap bisa dibuka dan menampilkan lagu offline saat tidak ada koneksi.
class GemaOfflineStore extends ChangeNotifier {
  static const _prefsKey = 'gema_offline_tracks_v1';

  /// URL penanda: lagu ini diputar dari cache (kunci cache = id lagu), tanpa resolve jaringan.
  static String offlineUrlFor(String id) => 'https://offline.gema.invalid/$id';

  /// url cover online -> path file cover lokal (dipakai widget cover saat offline).
  static final Map<String, String> _localArt = <String, String>{};

  static String? localArtworkFor(String? url) {
    if (url == null || url.isEmpty) return null;
    final path = _localArt[url];
    if (path == null) return null;
    return File(path).existsSync() ? path : null;
  }

  final List<GemaTrack> _tracks = <GemaTrack>[];
  final Map<String, String> _art = <String, String>{}; // id -> path
  String? _dir;

  List<GemaTrack> get tracks => List<GemaTrack>.unmodifiable(_tracks);
  int get count => _tracks.length;
  bool isOffline(String id) => _tracks.any((t) => t.id == id);

  Future<void> load() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_prefsKey);
      if (raw != null && raw.isNotEmpty) {
        final list = jsonDecode(raw) as List<dynamic>;
        for (final e in list) {
          final m = (e as Map).cast<String, dynamic>();
          final t = GemaTrack(
            id: m['id'].toString(),
            title: m['title'].toString(),
            artist: m['artist'].toString(),
            audioUrl: offlineUrlFor(m['id'].toString()),
            artworkUrl: m['artworkUrl']?.toString(),
            album: m['album']?.toString(),
            durationMs: m['durationMs'] is num ? (m['durationMs'] as num).toInt() : null,
          );
          _tracks.add(t);
          final art = m['art']?.toString();
          if (art != null && art.isNotEmpty) {
            _art[t.id] = art;
            if (t.artworkUrl != null) _localArt[t.artworkUrl!] = art;
          }
        }
      }
    } catch (_) {}
    notifyListeners();
    // Buang entri yang cache audionya ternyata sudah tidak lengkap (mis. dihapus sistem).
    if (_tracks.isNotEmpty) {
      final ok = await GemaPlayerPlatform.instance.cachedIds(_tracks.map((t) => t.id));
      final before = _tracks.length;
      _tracks.removeWhere((t) => !ok.contains(t.id));
      if (_tracks.length != before) {
        await _save();
        notifyListeners();
      }
    }
  }

  Future<void> _save() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final data = _tracks
          .map((t) => <String, dynamic>{
                'id': t.id,
                'title': t.title,
                'artist': t.artist,
                'artworkUrl': t.artworkUrl,
                'album': t.album,
                'durationMs': t.durationMs,
                'art': _art[t.id],
              })
          .toList();
      await prefs.setString(_prefsKey, jsonEncode(data));
    } catch (_) {}
  }

  /// Dipanggil saat native melapor lagu sudah tersimpan penuh.
  Future<void> add(GemaTrack track) async {
    if (isOffline(track.id)) return;
    _tracks.insert(
      0,
      track.copyWith(audioUrl: offlineUrlFor(track.id)),
    );
    notifyListeners();
    await _save();
    unawaited(_downloadArtwork(track));
  }

  Future<void> _downloadArtwork(GemaTrack track) async {
    final url = track.artworkUrl;
    if (url == null || url.isEmpty || !url.startsWith('http')) return;
    try {
      _dir ??= await GemaPlayerPlatform.instance.filesDir();
      if (_dir == null) return;
      final dir = Directory('$_dir/offline_art');
      if (!dir.existsSync()) dir.createSync(recursive: true);
      final file = File('${dir.path}/${track.id.hashCode.toUnsigned(32)}.img');
      final client = HttpClient()..connectionTimeout = const Duration(seconds: 8);
      try {
        final req = await client.getUrl(Uri.parse(url));
        final res = await req.close().timeout(const Duration(seconds: 15));
        if (res.statusCode != 200) return;
        final bytes = await consolidateHttpClientResponseBytes(res);
        await file.writeAsBytes(bytes, flush: true);
      } finally {
        client.close(force: true);
      }
      _art[track.id] = file.path;
      _localArt[url] = file.path;
      await _save();
      notifyListeners();
    } catch (_) {}
  }

  Future<void> remove(String id) async {
    _tracks.removeWhere((t) => t.id == id);
    final art = _art.remove(id);
    if (art != null) {
      try {
        File(art).deleteSync();
      } catch (_) {}
    }
    _localArt.removeWhere((_, v) => v == art);
    await GemaPlayerPlatform.instance.removeCache(id);
    notifyListeners();
    await _save();
  }

  Future<void> clearAll() async {
    for (final p in _art.values) {
      try {
        File(p).deleteSync();
      } catch (_) {}
    }
    _art.clear();
    _localArt.clear();
    _tracks.clear();
    await GemaPlayerPlatform.instance.clearCache();
    notifyListeners();
    await _save();
  }
}
