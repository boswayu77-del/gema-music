import 'dart:async';
import 'package:flutter/foundation.dart';
import '../models/gema_island_lyrics.dart';
import '../models/gema_track.dart';
import '../platform/gema_player_platform.dart';

/// High-level reactive controller synchronizing Flutter Dynamic Island UI
/// with the native Android MediaSession & Foreground Service.
class GemaPlayerController extends ChangeNotifier {
  final GemaPlayerPlatform _platform;

  GemaPlaybackState _state = GemaPlaybackState.empty;
  bool _isExpanded = false;
  bool _islandMinimized = false;
  bool _isVisible = false;
  GemaIslandMode _islandMode = GemaIslandMode.player;
  bool _isSeeking = false;
  Duration _scrubPosition = Duration.zero;
  StreamSubscription<GemaPlaybackState>? _subscription;
  StreamSubscription<String>? _commandSubscription;
  final StreamController<String> _commandController =
      StreamController<String>.broadcast();

  /// Posisi pemutaran (sadar-scrub). Diperbarui tiap tick TANPA memanggil
  /// [notifyListeners], sehingga hanya widget progres yang di-rebuild (hemat CPU).
  final ValueNotifier<Duration> positionNotifier =
      ValueNotifier<Duration>(Duration.zero);

  /// Perintah dari notifikasi / island melayang (`next`, `previous`) untuk ditangani app.
  Stream<String> get commands => _commandController.stream;

  bool _initialized = false;

  // ---- Sinkron lirik & mode ke island native (di luar aplikasi) ----
  GemaIslandLyricsLoader? _lyricsLoader;
  double Function()? _lyricOffsetProvider;
  String? _lyricsSentFor;
  int _lyricsToken = 0;
  final Map<String, GemaIslandLyrics> _lyricsCache = <String, GemaIslandLyrics>{};

  GemaPlayerController({GemaPlayerPlatform? platform})
      : _platform = platform ?? GemaPlayerPlatform.instance {
    _bindNativeStream();
  }

  /// Idempotent initializer safe to invoke from State.initState().
  Future<void> initialize() async {
    if (_initialized) return;
    _initialized = true;
    try {
      final snapshot = await _platform.getCurrentState();
      if (snapshot.currentTrack != null) {
        _state = snapshot;
        _isVisible = true;
        positionNotifier.value = snapshot.position;
        notifyListeners();
        _syncLyricsToNative();
      }
    } catch (_) {
      // Native channel may not be ready on non-Android platforms (e.g. web/tests)
    }
  }

  GemaPlaybackState get state => _state;
  GemaTrack? get currentTrack => _state.currentTrack;
  bool get isPlaying => _state.isPlaying;
  bool get isBuffering => _state.isBuffering;
  bool get isExpanded => _isExpanded;

  /// True bila island dikecilkan menjadi bubble bulat.
  bool get isIslandMinimized => _islandMinimized;

  void setIslandMinimized(bool value) {
    if (_islandMinimized == value && (!value || !_isExpanded)) return;
    _islandMinimized = value;
    if (value) _isExpanded = false;
    notifyListeners();
  }
  bool get isVisible => _isVisible && _state.currentTrack != null;

  // ---- Mode tampilan kartu island (Pemutar / Lirik / Karaoke) ----

  /// Dipanggil setiap mode berubah (mis. untuk menyimpan pilihan ke SharedPreferences).
  ValueChanged<GemaIslandMode>? onIslandModeChanged;

  GemaIslandMode get islandMode => _islandMode;

  /// Daftarkan sumber lirik. Controller memuat lirik tiap lagu berganti lalu
  /// mengirimnya ke native, jadi Dynamic Island di luar aplikasi ikut menampilkan lirik
  /// (tidak perlu island di dalam app sedang terbuka).
  void bindLyricsSource(GemaIslandLyricsLoader? loader, {double Function()? offsetProvider}) {
    // Closure dari build() bisa berbeda tiap rebuild; cukup simpan yang terbaru dan
    // sinkron ulang hanya saat sumber lirik muncul / hilang.
    final changed = (loader == null) != (_lyricsLoader == null);
    _lyricsLoader = loader;
    _lyricOffsetProvider = offsetProvider;
    if (changed) {
      _lyricsSentFor = null;
      _syncLyricsToNative();
    }
  }

  /// Panggil bila offset sinkron lirik berubah (mis. user mengatur ulang).
  void pushLyricOffset() {
    final off = _lyricOffsetProvider?.call();
    if (off != null) _platform.setLyricOffset(off);
  }

  Future<void> _syncLyricsToNative() async {
    final loader = _lyricsLoader;
    final track = _state.currentTrack;
    if (loader == null || track == null) return;
    if (_lyricsSentFor == track.id) return;
    _lyricsSentFor = track.id;
    final token = ++_lyricsToken;

    GemaIslandLyrics? res = _lyricsCache[track.id];
    if (res == null) {
      try {
        res = await loader(track);
      } catch (_) {
        res = GemaIslandLyrics.empty;
      }
      if (token != _lyricsToken) return; // lagu sudah berganti lagi
      if (!res.isEmpty) {
        _lyricsCache[track.id] = res;
        while (_lyricsCache.length > 12) {
          _lyricsCache.remove(_lyricsCache.keys.first);
        }
      }
    }
    await _platform.setLyrics(
      trackId: track.id,
      synced: res.synced,
      offsetSec: _lyricOffsetProvider?.call() ?? 0.0,
      lines: <Map<String, Object?>>[
        for (final l in res.lines)
          <String, Object?>{'t': l.timeSec, 'text': l.text, 'interlude': l.isInterlude},
      ],
    );
  }

  /// [fromStorage] = true saat memulihkan pilihan tersimpan (tidak memicu [onIslandModeChanged]).
  void setIslandMode(GemaIslandMode mode, {bool fromStorage = false}) {
    if (_islandMode == mode) return;
    _islandMode = mode;
    notifyListeners();
    // Island native (di luar app) selalu disamakan, termasuk saat memulihkan pilihan tersimpan.
    _platform.setIslandMode(mode.name);
    if (!fromStorage) onIslandModeChanged?.call(mode);
  }

  /// Mode diganti dari island native / notifikasi: ikuti & simpan, tanpa menggemakan balik.
  void _onNativeMode(String name) {
    final mode = GemaIslandMode.fromName(name);
    if (_islandMode == mode) return;
    _islandMode = mode;
    notifyListeners();
    onIslandModeChanged?.call(mode);
  }

  /// Ganti ke mode berikutnya (atau sebelumnya bila [reverse]), melingkar.
  void cycleIslandMode({bool reverse = false}) {
    final all = GemaIslandMode.values;
    final next = (_islandMode.index + (reverse ? all.length - 1 : 1)) % all.length;
    setIslandMode(all[next]);
  }

  Duration get displayPosition => _isSeeking ? _scrubPosition : _state.position;
  Duration get duration => _state.duration;

  double get displayProgress => progressOf(displayPosition);

  /// Fraksi 0..1 untuk posisi tertentu terhadap durasi lagu saat ini.
  double progressOf(Duration position) {
    final totalMs = _state.duration.inMilliseconds;
    if (totalMs <= 0) return 0.0;
    return (position.inMilliseconds / totalMs).clamp(0.0, 1.0);
  }

  /// True bila perubahan hanya pada posisi/buffer (tick progres), bukan struktur state.
  static bool _isProgressOnly(GemaPlaybackState a, GemaPlaybackState b) {
    return a.currentTrack?.id == b.currentTrack?.id &&
        a.isPlaying == b.isPlaying &&
        a.status == b.status &&
        a.duration == b.duration &&
        a.currentIndex == b.currentIndex &&
        a.queueLength == b.queueLength &&
        a.hasNext == b.hasNext &&
        a.hasPrevious == b.hasPrevious &&
        a.errorMessage == b.errorMessage;
  }

  void _setPosition(Duration value) {
    if (!_isSeeking) {
      positionNotifier.value = value;
    }
  }

  void _bindNativeStream() {
    _commandSubscription = _platform.commandStream.listen(
      (cmd) {
        if (cmd.startsWith('islandMode:')) {
          _onNativeMode(cmd.substring('islandMode:'.length));
          return; // urusan internal, tidak perlu diteruskan ke app
        }
        _commandController.add(cmd);
      },
      onError: (Object _) {},
    );
    _subscription = _platform.playbackStateStream.listen(
      (nextState) {
        final progressOnly = _isProgressOnly(_state, nextState);
        _state = nextState;
        _setPosition(nextState.position);
        if (progressOnly) return;
        if (nextState.currentTrack != null) _syncLyricsToNative();
        if (nextState.currentTrack != null) {
          _isVisible = true;
        } else {
          _isExpanded = false;
        }
        notifyListeners();
      },
      onError: (Object error) {
        _state = _state.copyWith(
          status: GemaProcessingStatus.error,
          errorMessage: error.toString(),
        );
        notifyListeners();
      },
    );

    // Hydrate initial state if background playback is already running
    _platform.getCurrentState().then((snapshot) {
      if (snapshot.currentTrack != null) {
        _state = snapshot;
        _isVisible = true;
        positionNotifier.value = snapshot.position;
        notifyListeners();
        _syncLyricsToNative();
      }
    }).catchError((_) {});
  }

  Future<void> playTrack(
    GemaTrack track, {
    List<GemaTrack>? queue,
    int? initialIndex,
    bool expandIsland = false,
  }) async {
    final effectiveQueue =
        (queue != null && queue.isNotEmpty) ? queue : <GemaTrack>[track];
    final idx = initialIndex ??
        effectiveQueue.indexWhere((t) => t.id == track.id).clamp(0, effectiveQueue.length - 1);

    // Optimistic UI update so Mini/Expanded Island reacts immediately
    positionNotifier.value = Duration.zero;
    _state = _state.copyWith(
      currentTrack: effectiveQueue[idx],
      status: GemaProcessingStatus.buffering,
      currentIndex: idx,
      queueLength: effectiveQueue.length,
      hasNext: idx < effectiveQueue.length - 1,
      hasPrevious: idx > 0,
      position: Duration.zero,
    );
    _isVisible = true;
    if (expandIsland) _isExpanded = true;
    notifyListeners();
    _syncLyricsToNative();

    await _platform.setQueue(
      effectiveQueue,
      initialIndex: idx,
      autoPlay: true,
    );
  }

  Future<void> setQueue(
    List<GemaTrack> tracks, {
    int initialIndex = 0,
    bool autoPlay = true,
  }) async {
    if (tracks.isEmpty) return;
    _isVisible = true;
    notifyListeners();
    await _platform.setQueue(
      tracks,
      initialIndex: initialIndex,
      autoPlay: autoPlay,
    );
  }

  Future<void> play() => _platform.play();

  Future<void> pause() => _platform.pause();

  Future<void> togglePlayPause() => _platform.togglePlayPause();

  Future<void> next() => _platform.next();

  Future<void> previous() => _platform.previous();

  Future<void> skipToIndex(int index) => _platform.skipToIndex(index);

  Future<void> setPlaybackSpeed(double speed) => _platform.setPlaybackSpeed(speed);

  Future<void> setRepeatMode(int mode) => _platform.setRepeatMode(mode);

  Duration _fractionToDuration(double fraction) => Duration(
        milliseconds:
            (_state.duration.inMilliseconds * fraction.clamp(0.0, 1.0)).round(),
      );

  /// Apakah user sedang menggeser slider progres.
  bool get isScrubbing => _isSeeking;

  void beginScrub(double fraction) {
    _isSeeking = true;
    _scrubPosition = _fractionToDuration(fraction);
    positionNotifier.value = _scrubPosition;
  }

  void updateScrub(double fraction) {
    _scrubPosition = _fractionToDuration(fraction);
    positionNotifier.value = _scrubPosition;
  }

  Future<void> commitScrub(double fraction) async {
    final target = _fractionToDuration(fraction);
    _isSeeking = false;
    _state = _state.copyWith(position: target);
    positionNotifier.value = target;
    await _platform.seekTo(target);
  }

  Future<void> seekTo(Duration position) async {
    _state = _state.copyWith(position: position);
    positionNotifier.value = position;
    await _platform.seekTo(position);
  }

  // ---- Dynamic Island melayang (di luar aplikasi) ----
  Future<GemaOverlayStatus> overlayStatus() => _platform.overlayStatus();

  Future<GemaOverlayStatus> setOverlayEnabled(bool enabled) =>
      _platform.setOverlayEnabled(enabled);

  Future<GemaOverlayStatus> requestOverlayPermission() =>
      _platform.requestOverlayPermission();

  Future<void> stop() async {
    _isExpanded = false;
    _isVisible = false;
    _state = GemaPlaybackState.empty;
    positionNotifier.value = Duration.zero;
    notifyListeners();
    await _platform.stop();
  }

  void expand() {
    if (!_isExpanded && _state.currentTrack != null) {
      _isExpanded = true;
      _islandMinimized = false;
      notifyListeners();
    }
  }

  void collapse() {
    if (_isExpanded) {
      _isExpanded = false;
      notifyListeners();
    }
  }

  void expandIsland() => expand();

  void collapseIsland() => collapse();

  void toggleExpanded() {
    if (_isExpanded) {
      collapse();
    } else {
      expand();
    }
  }

  @override
  void dispose() {
    _subscription?.cancel();
    _commandSubscription?.cancel();
    _commandController.close();
    positionNotifier.dispose();
    super.dispose();
  }
}
