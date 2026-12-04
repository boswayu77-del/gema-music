import 'dart:async';
import 'dart:math' as math;
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:gema_dynamic_island_player/gema_dynamic_island_player.dart';
import '../data/gema_catalog_service.dart';
import '../data/gema_offline_store.dart';

/// Pilihan tema: ikut sistem, putih (terang), atau hitam (gelap).
enum GemaThemePref { system, light, dark }

class GemaUserPlaylist {
  final String id;
  final String name;
  final String description;
  final List<GemaTrack> tracks;

  const GemaUserPlaylist({
    required this.id,
    required this.name,
    required this.description,
    required this.tracks,
  });

  GemaUserPlaylist copyWith({
    String? name,
    String? description,
    List<GemaTrack>? tracks,
  }) {
    return GemaUserPlaylist(
      id: id,
      name: name ?? this.name,
      description: description ?? this.description,
      tracks: tracks ?? this.tracks,
    );
  }
}

/// Central reactive app store bridging GemaPlayerController (native Kotlin Media3)
/// with full-length YouTube Music stream resolution, synced lyrics settings, speed/sleep timer,
/// Favorites, Playlists, Queue, and Replay stats.
class GemaAppState extends ChangeNotifier {
  final GemaPlayerController player = GemaPlayerController();
  final GemaCatalogService catalog = GemaCatalogService();

  /// Lagu yang sudah terdengar penuh & tersimpan di cache -> bisa diputar offline.
  final GemaOfflineStore offline = GemaOfflineStore();
  StreamSubscription<String>? _cacheSub;

  GemaHomeFeed? homeFeed;
  bool loadingHome = true;
  bool resolvingStream = false;

  /// True saat pemutar layar penuh terbuka (island dalam-app disembunyikan).
  bool _fullPlayerOpen = false;
  bool get fullPlayerOpen => _fullPlayerOpen;
  set fullPlayerOpen(bool value) {
    if (_fullPlayerOpen == value) return;
    _fullPlayerOpen = value;
    notifyListeners();
  }

  GemaThemePref themePref = GemaThemePref.dark;
  bool prefsLoaded = false;
  bool shuffleEnabled = false;
  int repeatMode = 0; // 0 = off, 1 = all, 2 = one
  int lastPlayerTab = 0; // 0 = Pemutar, 1 = Lirik, 2 = Antrean, 3 = Serupa

  // Website-parity Lyrics & Audio controls
  double lyricOffset = 0.0; // -10.0s .. +10.0s in 0.5s steps
  bool singMode = false;
  double playbackSpeed = 1.0; // 0.75, 1.0, 1.25, 1.5
  Duration? sleepTimerRemaining;
  Timer? _sleepTimer;

  final List<GemaTrack> activeQueue = [];
  int _activeQueueIndex = 0;
  final List<GemaTrack> favorites = [];
  final List<GemaTrack> recentlyPlayed = [];
  final List<GemaUserPlaylist> playlists = [];
  final Map<String, int> playCounts = {};

  String? _lastTrackedId;
  String? _lastCompletedTrackId;
  int _playRequestSeq = 0;

  GemaAppState() {
    player.initialize();
    player.onIslandModeChanged = _saveIslandMode;
    player.addListener(_onPlayerUpdate);
    offline.addListener(notifyListeners);
    offline.load();
    // Native melapor: lagu sudah tersimpan penuh di cache disk -> tandai tersedia offline.
    _cacheSub = player.commands.listen((cmd) {
      if (!cmd.startsWith('cached:')) return;
      final id = cmd.substring(7);
      GemaTrack? found;
      for (final t in [player.currentTrack, ...activeQueue, ...recentlyPlayed]) {
        if (t != null && t.id == id) {
          found = t;
          break;
        }
      }
      if (found != null) offline.add(found);
    });
    _loadPrefs();
    loadHome();
  }

  int get activeQueueIndex => _activeQueueIndex;

  void _onPlayerUpdate() {
    final current = player.currentTrack;
    if (current != null && current.id != _lastTrackedId) {
      _lastTrackedId = current.id;
      _lastCompletedTrackId = null;
      _recordPlay(current);
      final foundIdx = activeQueue.indexWhere((t) => t.id == current.id);
      if (foundIdx >= 0) {
        _activeQueueIndex = foundIdx;
      }
    }
    // Cache offline ternyata rusak / hilang -> buang dari daftar offline lalu putar via internet.
    if (current != null &&
        player.state.status == GemaProcessingStatus.error &&
        current.audioUrl.startsWith('https://offline.gema.invalid/') &&
        offline.isOffline(current.id)) {
      final broken = current;
      offline.remove(broken.id).then((_) {
        playQueue(
          activeQueue.isEmpty ? <GemaTrack>[broken] : List<GemaTrack>.from(activeQueue),
          initialIndex: math.max(0, activeQueue.indexWhere((t) => t.id == broken.id)),
        );
      });
      return;
    }
    if (current != null &&
        player.state.status == GemaProcessingStatus.completed &&
        repeatMode != 2 &&
        activeQueue.length > 1 &&
        _lastCompletedTrackId != current.id) {
      _lastCompletedTrackId = current.id;
      nextInQueue();
      return;
    }
    notifyListeners();
  }

  void _recordPlay(GemaTrack track) {
    recentlyPlayed.removeWhere((t) => t.id == track.id);
    recentlyPlayed.insert(0, track);
    if (recentlyPlayed.length > 30) {
      recentlyPlayed.removeLast();
    }
    playCounts[track.id] = (playCounts[track.id] ?? 0) + 1;
  }

  Future<void> loadHome({bool forceRefresh = false}) async {
    loadingHome = true;
    notifyListeners();
    try {
      homeFeed = await catalog.fetchHomeFeed(forceRefresh: forceRefresh);
    } finally {
      loadingHome = false;
      notifyListeners();
    }
  }

  /// Resolves the target track to a true full-length audio stream and launches native ExoPlayer,
  /// then pre-resolves upcoming tracks in the background for gapless next/previous.
  Future<void> playQueue(
    List<GemaTrack> tracks, {
    int initialIndex = 0,
    bool shuffle = false,
  }) async {
    if (tracks.isEmpty) return;
    final reqSeq = ++_playRequestSeq;

    final list = List<GemaTrack>.from(tracks);
    var startIndex = initialIndex.clamp(0, list.length - 1);

    if (shuffle && list.length > 1) {
      shuffleEnabled = true;
      list.shuffle(math.Random());
      startIndex = 0;
    }

    activeQueue
      ..clear()
      ..addAll(list);
    _activeQueueIndex = startIndex;
    resolvingStream = true;
    lyricOffset = 0.0;
    notifyListeners();

    final target = list[startIndex];
    // Lagu yang sudah tersimpan offline diputar langsung dari cache (tanpa resolve jaringan).
    final resolvedTarget = offline.isOffline(target.id)
        ? target.copyWith(audioUrl: GemaOfflineStore.offlineUrlFor(target.id))
        : await catalog.resolveFullAudioTrack(target);
    if (reqSeq != _playRequestSeq) return;

    activeQueue[startIndex] = resolvedTarget;
    resolvingStream = false;
    notifyListeners();

    // Send resolved track immediately to native Kotlin Media3!
    await player.playTrack(
      resolvedTarget,
      queue: <GemaTrack>[resolvedTarget],
      initialIndex: 0,
    );
    if (playbackSpeed != 1.0) {
      await player.setPlaybackSpeed(playbackSpeed);
    }
    if (repeatMode != 0) {
      await player.setRepeatMode(repeatMode);
    }

    // Silently pre-resolve the next 2 upcoming tracks so tapping Next is instant
    _prewarmUpcoming(startIndex, reqSeq);
  }

  Future<void> _prewarmUpcoming(int currentIdx, int reqSeq) async {
    for (final delta in const [1, 2]) {
      final nextIdx = currentIdx + delta;
      if (nextIdx >= activeQueue.length) break;
      if (reqSeq != _playRequestSeq) return;
      final candidate = activeQueue[nextIdx];
      if (offline.isOffline(candidate.id)) continue;
      if (candidate.audioUrl.startsWith('http://') ||
          candidate.audioUrl.startsWith('https://')) {
        continue;
      }
      final resolved = await catalog.resolveFullAudioTrack(candidate);
      if (reqSeq == _playRequestSeq && nextIdx < activeQueue.length) {
        activeQueue[nextIdx] = resolved;
      }
    }
  }

  Future<void> playTrack(GemaTrack track, {List<GemaTrack>? contextQueue}) async {
    final isSame = player.currentTrack?.id == track.id;
    if (isSame) {
      await player.togglePlayPause();
      return;
    }
    final queue = (contextQueue != null && contextQueue.isNotEmpty)
        ? contextQueue
        : <GemaTrack>[track];
    final idx = queue.indexWhere((t) => t.id == track.id);
    await playQueue(queue, initialIndex: idx >= 0 ? idx : 0);
  }

  Future<void> skipToQueueIndex(int idx) async {
    if (idx < 0 || idx >= activeQueue.length) return;
    await playQueue(List<GemaTrack>.from(activeQueue), initialIndex: idx);
  }

  Future<void> nextInQueue() async {
    if (activeQueue.isEmpty) {
      await player.next();
      return;
    }
    if (shuffleEnabled && activeQueue.length > 1) {
      final rand = math.Random();
      var nextIdx = rand.nextInt(activeQueue.length);
      if (nextIdx == _activeQueueIndex) {
        nextIdx = (nextIdx + 1) % activeQueue.length;
      }
      await skipToQueueIndex(nextIdx);
      return;
    }
    if (_activeQueueIndex + 1 < activeQueue.length) {
      await skipToQueueIndex(_activeQueueIndex + 1);
    } else if (repeatMode == 1) {
      await skipToQueueIndex(0);
    }
  }

  Future<void> previousInQueue() async {
    if (player.displayPosition.inMilliseconds > 3500 || activeQueue.isEmpty) {
      await player.seekTo(Duration.zero);
      return;
    }
    if (_activeQueueIndex > 0) {
      await skipToQueueIndex(_activeQueueIndex - 1);
    } else if (repeatMode == 1) {
      await skipToQueueIndex(activeQueue.length - 1);
    } else {
      await player.seekTo(Duration.zero);
    }
  }

  bool isFavorite(String trackId) => favorites.any((t) => t.id == trackId);

  void toggleFavorite(GemaTrack track) {
    if (isFavorite(track.id)) {
      favorites.removeWhere((t) => t.id == track.id);
    } else {
      favorites.insert(0, track);
    }
    notifyListeners();
  }

  GemaUserPlaylist createPlaylist(
    String name, {
    String description = '',
    List<GemaTrack> initialTracks = const [],
  }) {
    final cleanName = name.trim().isEmpty ? 'Playlist Baru' : name.trim();
    final created = GemaUserPlaylist(
      id: 'pl-${DateTime.now().millisecondsSinceEpoch}',
      name: cleanName,
      description: description,
      tracks: List<GemaTrack>.from(initialTracks),
    );
    playlists.insert(0, created);
    notifyListeners();
    return created;
  }

  void addTrackToPlaylist(String playlistId, GemaTrack track) {
    final idx = playlists.indexWhere((p) => p.id == playlistId);
    if (idx < 0) return;
    final pl = playlists[idx];
    if (pl.tracks.any((t) => t.id == track.id)) return;
    playlists[idx] = pl.copyWith(tracks: [...pl.tracks, track]);
    notifyListeners();
  }

  void deletePlaylist(String playlistId) {
    playlists.removeWhere((p) => p.id == playlistId);
    notifyListeners();
  }

  Future<void> setThemePref(GemaThemePref pref) async {
    themePref = pref;
    notifyListeners();
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString('gema_theme_pref', pref.name);
    } catch (_) {}
  }

  Future<void> _saveIslandMode(GemaIslandMode mode) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString('gema_island_mode', mode.name);
    } catch (_) {}
  }

  Future<void> _loadPrefs() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final saved = prefs.getString('gema_theme_pref');
      for (final v in GemaThemePref.values) {
        if (v.name == saved) themePref = v;
      }
      // Pulihkan mode kartu island (Pemutar / Lirik / Karaoke) tanpa memicu simpan ulang.
      player.setIslandMode(
        GemaIslandMode.fromName(prefs.getString('gema_island_mode')),
        fromStorage: true,
      );
    } catch (_) {}
    prefsLoaded = true;
    notifyListeners();
  }

  void toggleShuffle() {
    shuffleEnabled = !shuffleEnabled;
    notifyListeners();
  }

  Future<void> cycleRepeatMode() async {
    repeatMode = (repeatMode + 1) % 3;
    notifyListeners();
    await player.setRepeatMode(repeatMode);
  }

  void setLastPlayerTab(int index) {
    lastPlayerTab = index;
    notifyListeners();
  }

  void adjustLyricOffset(double deltaSec) {
    lyricOffset = ((lyricOffset + deltaSec) * 10).round() / 10.0;
    lyricOffset = lyricOffset.clamp(-10.0, 10.0);
    player.pushLyricOffset(); // island di luar app ikut memakai offset terbaru
    notifyListeners();
  }

  void resetLyricOffset() {
    lyricOffset = 0.0;
    player.pushLyricOffset();
    notifyListeners();
  }

  void toggleSingMode() {
    singMode = !singMode;
    notifyListeners();
  }

  Future<void> setPlaybackSpeed(double speed) async {
    playbackSpeed = speed;
    notifyListeners();
    await player.setPlaybackSpeed(speed);
  }

  void setSleepTimerMinutes(int minutes) {
    _sleepTimer?.cancel();
    if (minutes <= 0) {
      sleepTimerRemaining = null;
      notifyListeners();
      return;
    }
    sleepTimerRemaining = Duration(minutes: minutes);
    notifyListeners();
    _sleepTimer = Timer.periodic(const Duration(seconds: 1), (timer) {
      final rem = sleepTimerRemaining;
      if (rem == null || rem.inSeconds <= 1) {
        timer.cancel();
        sleepTimerRemaining = null;
        player.pause();
        notifyListeners();
      } else {
        sleepTimerRemaining = Duration(seconds: rem.inSeconds - 1);
        notifyListeners();
      }
    });
  }

  void setServerUrl(String url) {
    catalog.customServerUrl = url.trim();
    notifyListeners();
    loadHome(forceRefresh: true);
  }

  int get totalPlayCount =>
      playCounts.values.fold<int>(0, (sum, count) => sum + count);

  @override
  void dispose() {
    _sleepTimer?.cancel();
    player.removeListener(_onPlayerUpdate);
    _cacheSub?.cancel();
    offline.dispose();
    player.dispose();
    super.dispose();
  }
}
