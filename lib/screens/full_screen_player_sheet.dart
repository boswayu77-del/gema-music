import 'dart:async';
import 'dart:math' as math;
import 'dart:ui';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:gema_dynamic_island_player/gema_dynamic_island_player.dart';
import '../data/gema_catalog_service.dart';
import '../state/gema_app_state.dart';
import '../theme/gema_theme.dart';
import '../theme/gema_dominant_color.dart';
import '../widgets/gema_home_widgets.dart';
import '../widgets/gema_lyric_row.dart';
import '../widgets/gema_visual_artwork.dart';
import 'artist_detail_screen.dart';

/// Opens GemaMusic's 100% Website-Parity Full-Screen Apple Music Player:
/// - Blurred ambient artwork backdrop with fluid crossfade
/// - 4 remembered tabs: Pemutar | Lirik | Antrean (Berikutnya & Riwayat) | Serupa
/// - Authentic Apple Music Synced Lyrics with 30fps interpolated clock, 3-dot intro countdown,
///   progressive optical depth-of-field blur, live crimson-to-white karaoke progress hairline,
///   -0.5d / Pas / +0.5d timing sync, Sing mode, live Terjemahan (ID/EN), and Kartu Lirik!
void showGemaFullScreenPlayer(
  BuildContext context,
  GemaAppState appState, {
  int? initialTab,
}) {
  if (initialTab != null) {
    appState.setLastPlayerTab(initialTab);
  }
  appState.player.collapse();
  appState.fullPlayerOpen = true;

  Navigator.of(context)
      .push(
    PageRouteBuilder<void>(
      opaque: false,
      barrierColor: Colors.black54,
      transitionDuration: const Duration(milliseconds: 360),
      reverseTransitionDuration: const Duration(milliseconds: 280),
      pageBuilder: (_, __, ___) => _GemaFullScreenPlayerPage(
        appState: appState,
        initialTab: initialTab ?? appState.lastPlayerTab,
      ),
      transitionsBuilder: (_, animation, __, child) {
        final curved = CurvedAnimation(
          parent: animation,
          curve: Curves.easeOutCubic,
          reverseCurve: Curves.easeInCubic,
        );
        return SlideTransition(
          position: Tween<Offset>(
            begin: const Offset(0, 1),
            end: Offset.zero,
          ).animate(curved),
          child: child,
        );
      },
    ),
  )
      .whenComplete(() => appState.fullPlayerOpen = false);
}

class _GemaFullScreenPlayerPage extends StatefulWidget {
  final GemaAppState appState;
  final int initialTab;

  const _GemaFullScreenPlayerPage({
    required this.appState,
    required this.initialTab,
  });

  @override
  State<_GemaFullScreenPlayerPage> createState() =>
      _GemaFullScreenPlayerPageState();
}

class _GemaFullScreenPlayerPageState extends State<_GemaFullScreenPlayerPage> {
  static const double _lyricLeadSec = 0.28;
  static const List<double> _speedOptions = [0.75, 1.0, 1.25, 1.5];

  late int _tab; // 0 = Pemutar, 1 = Lirik, 2 = Antrean, 3 = Serupa
  int _queueSubTab = 0; // 0 = Berikutnya, 1 = Riwayat

  // Lyrics state
  String? _loadedLyricsTrackId;
  GemaLyricsResult? _lyrics;
  bool _loadingLyrics = false;

  // Translation state (matching web `LyricsView.tsx`)
  bool _translationEnabled = false;
  bool _translationLoading = false;
  String _translationLang = 'id';
  Map<int, String> _translations = {};

  // Similar tracks state (`Serupa` tab)
  String? _loadedSimilarTrackId;
  List<GemaTrack> _similarTracks = [];
  bool _loadingSimilar = false;

  // Smooth 30fps clock interpolation between native 120ms position updates
  double _anchorSec = 0.0;
  DateTime _anchorTime = DateTime.now();
  double _interpolatedSec = 0.0;
  Timer? _clockTimer;

  // Progres lirik lewat notifier: tick 15fps hanya menggambar ulang garis progres &
  // titik intro, BUKAN seluruh daftar lirik.
  final ValueNotifier<double> _lineProgressN = ValueNotifier<double>(0.0);
  final ValueNotifier<double> _introProgressN = ValueNotifier<double>(0.0);

  void _pushLyricProgress() {
    final lines = _lyrics?.lines ?? const <GemaLyricLine>[];
    _lineProgressN.value = _computeLineProgress(lines, _activeLyricIndex);
    _introProgressN.value = _computeIntroProgress(lines);
  }

  // Robust auto-scroll state (never locks permanently!)
  int _activeLyricIndex = -1;
  final ValueNotifier<int> _activeIdxN = ValueNotifier<int>(-1);
  bool _userScrolledLyrics = false;
  Timer? _resumeAutoScrollTimer;
  final ScrollController _lyricsScrollController = ScrollController();
  List<GlobalKey> _lineKeys = [];

  @override
  void initState() {
    super.initState();
    _tab = widget.initialTab.clamp(0, 3);
    _syncClockAnchor();
    widget.appState.addListener(_onAppStateChanged);
    widget.appState.player.positionNotifier.addListener(_onPositionTick);
    _startClockInterpolation();
    _syncLyricsForCurrentTrack();
    if (_tab == 3) {
      _syncSimilarTracks();
    }
  }

  @override
  void dispose() {
    widget.appState.removeListener(_onAppStateChanged);
    widget.appState.player.positionNotifier.removeListener(_onPositionTick);
    _lineProgressN.dispose();
    _activeIdxN.dispose();
    _introProgressN.dispose();
    _clockTimer?.cancel();
    _resumeAutoScrollTimer?.cancel();
    _lyricsScrollController.dispose();
    super.dispose();
  }

  void _syncClockAnchor() {
    _anchorSec = widget.appState.player.displayPosition.inMilliseconds / 1000.0;
    _anchorTime = DateTime.now();
    _interpolatedSec = _anchorSec;
  }

  void _startClockInterpolation() {
    _clockTimer?.cancel();
    // Hanya berjalan di tab Lirik (15 fps cukup mulus) -> tab lain nol beban.
    _clockTimer = Timer.periodic(const Duration(milliseconds: 66), (_) {
      if (!mounted || _tab != 1) return;
      final player = widget.appState.player;
      if (!player.isPlaying) return;
      final elapsed =
          DateTime.now().difference(_anchorTime).inMilliseconds / 1000.0;
      final clamped = (elapsed * widget.appState.playbackSpeed).clamp(0.0, 0.9);
      final nextSec = _anchorSec + clamped;
      if ((nextSec - _interpolatedSec).abs() > 0.01) {
        _interpolatedSec = nextSec;
        _updateActiveLyricIndex(); // setState hanya bila baris aktif berganti
        _pushLyricProgress();
      }
    });
  }

  /// Tick posisi native (tiap ~500ms): jadikan jangkar jam interpolasi lirik.
  void _onPositionTick() {
    final player = widget.appState.player;
    _anchorSec = player.positionNotifier.value.inMilliseconds / 1000.0;
    _anchorTime = DateTime.now();
    if (_tab == 1 && !player.isPlaying && mounted) {
      _interpolatedSec = _anchorSec;
      _updateActiveLyricIndex();
      _pushLyricProgress();
    }
  }

  void _onAppStateChanged() {
    if (!mounted) return;
    _syncClockAnchor();
    _syncLyricsForCurrentTrack();
    if (_tab == 3) {
      _syncSimilarTracks();
    }
    _updateActiveLyricIndex();
  }

  Future<void> _syncLyricsForCurrentTrack() async {
    final track = widget.appState.player.currentTrack;
    if (track == null || track.id == _loadedLyricsTrackId) return;

    _loadedLyricsTrackId = track.id;
    _activeLyricIndex = -1;
    _activeIdxN.value = -1;
    _userScrolledLyrics = false;
    setState(() {
      _loadingLyrics = true;
      _lyrics = null;
      _lineKeys = [];
      _translationEnabled = false;
      _translationLoading = false;
      _translations = {};
    });

    final result = await widget.appState.catalog.fetchSyncedLyrics(track);
    if (!mounted || _loadedLyricsTrackId != track.id) return;
    setState(() {
      _lyrics = result;
      _lineKeys = List.generate(result.lines.length, (_) => GlobalKey());
      _loadingLyrics = false;
    });

    WidgetsBinding.instance.addPostFrameCallback((_) {
      _updateActiveLyricIndex(forceScroll: true);
    });
  }

  Future<void> _syncSimilarTracks() async {
    final track = widget.appState.player.currentTrack;
    if (track == null || track.id == _loadedSimilarTrackId) return;
    _loadedSimilarTrackId = track.id;
    setState(() {
      _loadingSimilar = true;
      _similarTracks = [];
    });
    final similar = await widget.appState.catalog.fetchSimilarTracks(track);
    if (!mounted || _loadedSimilarTrackId != track.id) return;
    setState(() {
      _similarTracks = similar;
      _loadingSimilar = false;
    });
  }

  Future<void> _toggleTranslation({String? forceLang}) async {
    final track = widget.appState.player.currentTrack;
    final lines = _lyrics?.lines ?? const <GemaLyricLine>[];
    if (track == null || lines.isEmpty) return;

    if (forceLang == null && _translationEnabled) {
      setState(() => _translationEnabled = false);
      return;
    }

    final targetLang = forceLang ?? _translationLang;
    setState(() {
      _translationLang = targetLang;
      _translationEnabled = true;
      _translationLoading = true;
    });

    final map = await widget.appState.catalog.translateLyricsLines(
      track.id,
      lines,
      targetLang: targetLang,
    );
    if (!mounted || _loadedLyricsTrackId != track.id) return;
    setState(() {
      _translations = map;
      _translationLoading = false;
      if (map.isEmpty) _translationEnabled = false;
    });
  }

  void _updateActiveLyricIndex({bool forceScroll = false}) {
    final lines = _lyrics?.lines;
    if (lines == null || lines.isEmpty) return;

    final effectiveSec =
        _interpolatedSec + widget.appState.lyricOffset + _lyricLeadSec;

    var nextIdx = -1;
    for (var i = 0; i < lines.length; i++) {
      if (lines[i].timeSec <= effectiveSec) {
        nextIdx = i;
      } else {
        break;
      }
    }

    if (nextIdx != _activeLyricIndex || forceScroll) {
      final crossedIntro = (_activeLyricIndex == -1) != (nextIdx == -1);
      _activeLyricIndex = nextIdx;
      _activeIdxN.value = nextIdx; // hanya baris lirik yang rebuild, bukan seluruh pemutar
      if (crossedIntro && mounted) setState(() {});
      if (_tab == 1 && (!_userScrolledLyrics || forceScroll)) {
        _scrollToLyricLine(nextIdx);
      }
    }
  }

  void _scrollToLyricLine(int idx) {
    if (idx < 0 || idx >= _lineKeys.length) return;
    final ctx = _lineKeys[idx].currentContext;
    if (ctx == null) return;
    Scrollable.ensureVisible(
      ctx,
      alignment: widget.appState.singMode ? 0.36 : 0.28,
      duration: const Duration(milliseconds: 520),
      curve: Curves.easeOutQuart,
    );
  }

  void _onUserDraggedLyrics() {
    if (!_userScrolledLyrics) {
      setState(() => _userScrolledLyrics = true);
    }
    _resumeAutoScrollTimer?.cancel();
    _resumeAutoScrollTimer = Timer(const Duration(seconds: 4), () {
      if (!mounted) return;
      setState(() => _userScrolledLyrics = false);
      _scrollToLyricLine(_activeLyricIndex);
    });
  }

  /// Tekan ikon yang sama dua kali = kembali ke pemutar.
  void _toggleTab(int t) => _selectTab(_tab == t ? 0 : t);

  void _selectTab(int nextTab) {
    HapticFeedback.selectionClick();
    _syncClockAnchor();
    setState(() => _tab = nextTab);
    widget.appState.setLastPlayerTab(nextTab);
    if (nextTab == 1) {
      _userScrolledLyrics = false;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        _updateActiveLyricIndex(forceScroll: true);
      });
    } else if (nextTab == 3) {
      _syncSimilarTracks();
    }
  }

  double _computeLineProgress(List<GemaLyricLine> lines, int activeIdx) {
    if (activeIdx < 0 || activeIdx >= lines.length) return 0.0;
    final start = lines[activeIdx].timeSec;
    final nextStart = activeIdx + 1 < lines.length
        ? lines[activeIdx + 1].timeSec
        : start + 4.5;
    final span = math.max(0.4, nextStart - start);
    final effective =
        _interpolatedSec + widget.appState.lyricOffset + _lyricLeadSec;
    return ((effective - start) / span).clamp(0.05, 1.0);
  }

  double _computeIntroProgress(List<GemaLyricLine> lines) {
    if (lines.isEmpty || lines.first.timeSec <= 1.8) return 0.0;
    final effective = _interpolatedSec + widget.appState.lyricOffset;
    return (effective / lines.first.timeSec).clamp(0.0, 1.0);
  }

  String _formatDuration(Duration d) {
    final totalSec = d.inSeconds.clamp(0, 35999);
    final min = totalSec ~/ 60;
    final sec = (totalSec % 60).toString().padLeft(2, '0');
    return '$min:$sec';
  }

  String _formatOffsetLabel(double offset) {
    if (offset.abs() < 0.05) return 'Pas';
    final sign = offset > 0 ? '+' : '';
    return '$sign${offset.toStringAsFixed(1)}d';
  }

  void _openSleepTimerSheet() {
    final app = widget.appState;
    const options = [
      (label: 'Mati', min: 0),
      (label: '15 menit', min: 15),
      (label: '30 menit', min: 30),
      (label: '45 menit', min: 45),
      (label: '60 menit', min: 60),
    ];

    showModalBottomSheet<void>(
      context: context,
      backgroundColor: Colors.transparent,
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
          child: GemaGlassSurface(
            forceDark: true,
            borderRadius: 28,
            blurSigma: 24,
            padding: const EdgeInsets.all(18),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Timer Tidur',
                  style: TextStyle(
                    fontSize: 19,
                    fontWeight: FontWeight.w800,
                    color: Colors.white,
                  ),
                ),
                const SizedBox(height: 10),
                for (final opt in options)
                  ListTile(
                    dense: true,
                    contentPadding: const EdgeInsets.symmetric(horizontal: 4),
                    title: Text(
                      opt.label,
                      style: const TextStyle(
                        fontWeight: FontWeight.w600,
                        color: Colors.white,
                      ),
                    ),
                    trailing: (opt.min == 0 && app.sleepTimerRemaining == null)
                        ? const Icon(Icons.check_rounded, color: GemaColors.accent)
                        : null,
                    onTap: () {
                      app.setSleepTimerMinutes(opt.min);
                      Navigator.pop(ctx);
                    },
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  void _openLyricsCardSheet(GemaTrack track) {
    final lines = (_lyrics?.lines ?? const <GemaLyricLine>[])
        .where((l) => !l.isInterlude && l.text.trim().isNotEmpty)
        .toList();
    if (lines.isEmpty) return;

    final int maxIdx = lines.length > 1 ? lines.length - 1 : 0;
    final int startIdx = _activeLyricIndex.clamp(0, maxIdx).toInt();
    final selected = <int>{startIdx};
    if (startIdx + 1 < lines.length) selected.add(startIdx + 1);

    showModalBottomSheet<void>(
      context: context,
      backgroundColor: Colors.transparent,
      isScrollControlled: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) {
          final ordered = selected.toList()..sort();
          final quoteLines = ordered.map((i) => lines[i].text).toList();

          return SafeArea(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
              child: GemaGlassSurface(
            forceDark: true,
                borderRadius: 28,
                blurSigma: 26,
                padding: const EdgeInsets.all(18),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        const Expanded(
                          child: Text(
                            'Kartu Kutipan Lirik',
                            style: TextStyle(
                              fontSize: 19,
                              fontWeight: FontWeight.w800,
                              color: Colors.white,
                            ),
                          ),
                        ),
                        IconButton(
                          onPressed: () => Navigator.pop(ctx),
                          icon: const Icon(Icons.close_rounded, color: Colors.white70),
                        ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    // Live Apple Music Quote Card Preview
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(18),
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(22),
                        gradient: const LinearGradient(
                          begin: Alignment.topLeft,
                          end: Alignment.bottomRight,
                          colors: [Color(0xFF9F1239), Color(0xFF1A1025)],
                        ),
                        border: Border.all(color: gemaAlpha(Colors.white, 0.2)),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              GemaArtwork(
                                url: track.artworkUrl,
                                seed: track.id,
                                width: 42,
                                height: 42,
                                borderRadius: 10,
                              ),
                              const SizedBox(width: 10),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      track.title,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        fontSize: 14,
                                        fontWeight: FontWeight.w800,
                                        color: Colors.white,
                                      ),
                                    ),
                                    Text(
                                      track.artist,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(
                                        fontSize: 12,
                                        color: gemaAlpha(Colors.white, 0.72),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 14),
                          for (final q in quoteLines)
                            Padding(
                              padding: const EdgeInsets.only(bottom: 5),
                              child: Text(
                                q,
                                style: const TextStyle(
                                  fontSize: 18,
                                  fontWeight: FontWeight.w800,
                                  height: 1.25,
                                  color: Colors.white,
                                ),
                              ),
                            ),
                          const SizedBox(height: 10),
                          Text(
                            'GemaMusic',
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w800,
                              letterSpacing: 0.4,
                              color: gemaAlpha(Colors.white, 0.65),
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 12),
                    SizedBox(
                      height: 124,
                      child: ListView.builder(
                        itemCount: lines.length,
                        itemBuilder: (_, idx) {
                          final picked = selected.contains(idx);
                          return InkWell(
                            onTap: () {
                              setModalState(() {
                                if (picked && selected.length > 1) {
                                  selected.remove(idx);
                                } else if (!picked && selected.length < 4) {
                                  selected.add(idx);
                                }
                              });
                            },
                            child: Padding(
                              padding: const EdgeInsets.symmetric(vertical: 6),
                              child: Row(
                                children: [
                                  Icon(
                                    picked
                                        ? Icons.check_circle_rounded
                                        : Icons.circle_outlined,
                                    size: 18,
                                    color: picked
                                        ? GemaColors.accent
                                        : gemaAlpha(Colors.white, 0.35),
                                  ),
                                  const SizedBox(width: 10),
                                  Expanded(
                                    child: Text(
                                      lines[idx].text,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(
                                        fontSize: 13.5,
                                        fontWeight: picked
                                            ? FontWeight.w700
                                            : FontWeight.w500,
                                        color: picked
                                            ? Colors.white
                                            : gemaAlpha(Colors.white, 0.6),
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          );
                        },
                      ),
                    ),
                    const SizedBox(height: 12),
                    SizedBox(
                      width: double.infinity,
                      child: FilledButton.icon(
                        style: FilledButton.styleFrom(
                          backgroundColor: Colors.white,
                          foregroundColor: GemaColors.darkBg,
                          padding: const EdgeInsets.symmetric(vertical: 12),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(14),
                          ),
                        ),
                        onPressed: () {
                          final formatted =
                              '"${quoteLines.join('\n')}"\n— ${track.title}, ${track.artist} (GemaMusic)';
                          Clipboard.setData(ClipboardData(text: formatted));
                          Navigator.pop(ctx);
                          ScaffoldMessenger.of(context).showSnackBar(
                            const SnackBar(
                              content: Text('Kutipan lirik disalin ke papan klip'),
                              behavior: SnackBarBehavior.floating,
                            ),
                          );
                        },
                        icon: const Icon(Icons.copy_rounded, size: 18),
                        label: const Text(
                          'Salin Kutipan Lirik',
                          style: TextStyle(fontWeight: FontWeight.w800),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          );
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: widget.appState,
      builder: (context, _) {
        final app = widget.appState;
        final player = app.player;
        final track = player.currentTrack;

        if (track == null) {
          return Scaffold(
            backgroundColor: GemaColors.darkBg,
            body: Center(
              child: TextButton(
                onPressed: () => Navigator.of(context).pop(),
                child: const Text('Tutup Pemutar'),
              ),
            ),
          );
        }

        final isFav = app.isFavorite(track.id);

        return Scaffold(
          backgroundColor: const Color(0xFF0A0A0F),
          body: Stack(
            fit: StackFit.expand,
            children: [
              // Latar ala Apple Music: warna cover diregangkan (tanpa blur GPU) + gradasi gelap.
              AnimatedSwitcher(
                duration: const Duration(milliseconds: 520),
                child: SizedBox.expand(
                  key: ValueKey<String>(track.artworkUrl ?? track.id),
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      GemaBlurBackdrop(
                        url: track.artworkUrl,
                        fallback: const Color(0xFF2A1218),
                      ),
                      // Tint warna dominan cover (berubah mulus antar lagu) + gradasi gelap.
                      GemaDominantTint(
                        url: track.artworkUrl,
                        builder: (context, tint) => DecoratedBox(
                          decoration: BoxDecoration(
                            gradient: LinearGradient(
                              begin: Alignment.topCenter,
                              end: Alignment.bottomCenter,
                              colors: [
                                gemaAlpha(tint, 0.50),
                                gemaAlpha(Color.lerp(tint, const Color(0xFF090A12), 0.6)!, 0.72),
                                gemaAlpha(const Color(0xFF050508), 0.92),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),

              SafeArea(
                child: Column(
                  children: [
                    // Drag-down handle + Dismiss + 4-Tab Pill (`Pemutar | Lirik | Antrean | Serupa`)
                    GestureDetector(
                      behavior: HitTestBehavior.opaque,
                      onVerticalDragEnd: (details) {
                        if ((details.primaryVelocity ?? 0) > 260) {
                          Navigator.of(context).pop();
                        }
                      },
                      child: Padding(
                        padding: const EdgeInsets.fromLTRB(14, 8, 14, 10),
                        child: Column(
                          children: [
                            Container(
                              width: 40,
                              height: 4.5,
                              decoration: BoxDecoration(
                                color: gemaAlpha(Colors.white, 0.34),
                                borderRadius: BorderRadius.circular(999),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),

                    // Animated Tab Body
                    Expanded(
                      child: AnimatedSwitcher(
                        duration: const Duration(milliseconds: 260),
                        switchInCurve: Curves.easeOutCubic,
                        switchOutCurve: Curves.easeInCubic,
                        child: _tab == 0
                            ? _buildPlayerTab(track: track, isFav: isFav)
                            : _tab == 1
                                ? _buildLyricsTab(track, isFav)
                                : _tab == 2
                                    ? _buildQueueTab(track)
                                    : _buildSimilarTab(track),
                      ),
                    ),

                    // Bar ikon bawah (ala Apple Music): tekan untuk membuka, tekan lagi untuk kembali.
                    if (_tab != 0)
                      Padding(
                        padding: const EdgeInsets.fromLTRB(24, 6, 24, 10),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                          children: [
                            _NowPlayingIcon(
                              icon: Icons.format_quote_rounded,
                              tooltip: 'Lirik',
                              active: _tab == 1,
                              onTap: () => _toggleTab(1),
                            ),
                            _NowPlayingIcon(
                              icon: Icons.queue_music_rounded,
                              tooltip: 'Antrean',
                              active: _tab == 2,
                              onTap: () => _toggleTab(2),
                            ),
                            _NowPlayingIcon(
                              icon: Icons.library_music_rounded,
                              tooltip: 'Serupa',
                              active: _tab == 3,
                              onTap: () => _toggleTab(3),
                            ),
                          ],
                        ),
                      ),
                  ],
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  Widget _buildPlayerTab({
    required GemaTrack track,
    required bool isFav,
  }) {
    final app = widget.appState;
    final player = app.player;

    return LayoutBuilder(
      key: const ValueKey<String>('player-tab'),
      builder: (context, c) {
        // Responsif: layar lebar/landscape -> cover di kiri, kontrol di kanan.
        final wide = c.maxWidth >= 560 && c.maxWidth > c.maxHeight * 1.15;

        final artwork = AnimatedScale(
          scale: player.isPlaying ? 1.0 : 0.84,
          duration: const Duration(milliseconds: 420),
          curve: Curves.easeOutBack,
          child: Container(
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(GemaVisualArtwork.radius),
              boxShadow: [
                BoxShadow(
                  color: gemaAlpha(Colors.black, player.isPlaying ? 0.55 : 0.32),
                  blurRadius: player.isPlaying ? 34 : 16,
                  offset: const Offset(0, 16),
                ),
                BoxShadow(
                  color: gemaAlpha(Colors.white, player.isPlaying ? 0.07 : 0.0),
                  blurRadius: 46,
                  spreadRadius: -6,
                ),
              ],
            ),
            child: LayoutBuilder(
              builder: (context, box) {
                final side = math.min(box.maxWidth, box.maxHeight);
                return Center(
                  child: GemaVisualArtwork(
                    track: track,
                    side: side,
                  ),
                );
              },
            ),
          ),
        );

        if (wide) {
          return Padding(
            padding: const EdgeInsets.fromLTRB(28, 4, 28, 12),
            child: Row(
              children: [
                Expanded(
                  flex: 4,
                  child: Center(
                    child: AspectRatio(aspectRatio: 1, child: artwork),
                  ),
                ),
                const SizedBox(width: 32),
                Expanded(
                  flex: 5,
                  child: Center(
                    child: SingleChildScrollView(
                      physics: kGemaPhysics,
                      child: _nowPlayingControls(track, isFav),
                    ),
                  ),
                ),
              ],
            ),
          );
        }

        // Tinggi kontrol ~ 330px; sisanya untuk cover.
        final maxArt = math.min(c.maxWidth - 56, 440.0);
        final artSide = math.max(120.0, math.min(maxArt, c.maxHeight - 340));
        return Padding(
          padding: const EdgeInsets.fromLTRB(28, 0, 28, 10),
          child: Column(
            children: [
              Expanded(
                child: Center(
                  child: SizedBox(
                    width: artSide,
                    height: artSide,
                    child: artwork,
                  ),
                ),
              ),
              _nowPlayingControls(track, isFav),
            ],
          ),
        );
      },
    );
  }

  /// Judul, scrubber, transport & baris ikon bawah ala Apple Music "Now Playing".
  Widget _nowPlayingControls(GemaTrack track, bool isFav) {
    final app = widget.appState;
    final player = app.player;
    final fallbackDur = Duration(milliseconds: track.durationMs ?? 210000);

    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        // Judul + artis di kiri, bintang/favorit & menu di kanan
        Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    track.title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 22,
                      fontWeight: FontWeight.w700,
                      letterSpacing: -0.4,
                      color: Colors.white,
                    ),
                  ),
                  const SizedBox(height: 2),
                  GestureDetector(
                    behavior: HitTestBehavior.opaque,
                    onTap: () {
                      HapticFeedback.selectionClick();
                      openGemaArtist(
                        context,
                        widget.appState,
                        track.artist,
                        imageUrl: track.artworkUrl,
                        onOpenLyrics: () {
                          Navigator.of(context).pop();
                          _selectTab(1);
                        },
                      );
                    },
                    child: Text(
                      track.artist,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 19,
                        fontWeight: FontWeight.w400,
                        color: gemaAlpha(Colors.white, 0.62),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 10),
            GemaBouncyTap(
              enableHaptic: true,
              onTap: () => app.toggleFavorite(track),
              child: Container(
                width: 34,
                height: 34,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: gemaAlpha(Colors.white, 0.18),
                ),
                child: Icon(
                  isFav ? Icons.star_rounded : Icons.star_border_rounded,
                  color: Colors.white,
                  size: 20,
                ),
              ),
            ),
            const SizedBox(width: 10),
            GemaBouncyTap(
              enableHaptic: true,
              onTap: () => showGemaTrackActionSheet(
                context: context,
                appState: app,
                track: track,
                onOpenLyrics: () => _selectTab(1),
              ),
              child: Container(
                width: 34,
                height: 34,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: gemaAlpha(Colors.white, 0.18),
                ),
                child: const Icon(Icons.more_horiz_rounded, color: Colors.white, size: 20),
              ),
            ),
          ],
        ),
        const SizedBox(height: 18),

        // Scrubber tipis + waktu. Hanya bagian ini yang rebuild tiap tick posisi.
        ValueListenableBuilder<Duration>(
          valueListenable: player.positionNotifier,
          builder: (context, pos, _) {
            final dur = player.duration.inMilliseconds > 0 ? player.duration : fallbackDur;
            final frac = dur.inMilliseconds <= 0
                ? 0.0
                : (pos.inMilliseconds / dur.inMilliseconds).clamp(0.0, 1.0);
            final rem = dur - pos;
            final timeStyle = TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w500,
              color: gemaAlpha(Colors.white, 0.55),
              fontFeatures: const [FontFeature.tabularFigures()],
            );
            return Column(
              children: [
                SizedBox(
                  height: 20,
                  child: SliderTheme(
                    data: SliderTheme.of(context).copyWith(
                      trackHeight: player.isScrubbing ? 9 : 6,
                      activeTrackColor: gemaAlpha(Colors.white, 0.92),
                      inactiveTrackColor: gemaAlpha(Colors.white, 0.24),
                      thumbShape: SliderComponentShape.noThumb,
                      overlayShape: SliderComponentShape.noOverlay,
                      trackShape: const RoundedRectSliderTrackShape(),
                    ),
                    child: Slider(
                      value: frac,
                      onChangeStart: player.beginScrub,
                      onChanged: player.updateScrub,
                      onChangeEnd: player.commitScrub,
                    ),
                  ),
                ),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(_formatDuration(pos), style: timeStyle),
                    Text(
                      app.resolvingStream ? 'Memuat…' : 'Audio Jernih',
                      style: timeStyle.copyWith(
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        color: gemaAlpha(Colors.white, 0.4),
                      ),
                    ),
                    Text(
                      '-${_formatDuration(rem.isNegative ? Duration.zero : rem)}',
                      style: timeStyle,
                    ),
                  ],
                ),
              ],
            );
          },
        ),
        const SizedBox(height: 14),

        // Transport: ikon putih besar tanpa lingkaran (gaya Apple Music)
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceEvenly,
          children: [
            GemaBouncyTap(
              enableHaptic: true,
              onTap: () => app.previousInQueue(),
              child: const Padding(
                padding: EdgeInsets.all(12),
                child: Icon(Icons.fast_rewind_rounded, size: 46, color: Colors.white),
              ),
            ),
            GemaBouncyTap(
              enableHaptic: true,
              pressedScale: 0.9,
              onTap: () => player.togglePlayPause(),
              child: SizedBox(
                width: 76,
                height: 76,
                child: (player.isBuffering || app.resolvingStream)
                    ? const Padding(
                        padding: EdgeInsets.all(22),
                        child: CircularProgressIndicator(strokeWidth: 3, color: Colors.white),
                      )
                    : Icon(
                        player.isPlaying ? Icons.pause_rounded : Icons.play_arrow_rounded,
                        size: 66,
                        color: Colors.white,
                      ),
              ),
            ),
            GemaBouncyTap(
              enableHaptic: true,
              onTap: () => app.nextInQueue(),
              child: const Padding(
                padding: EdgeInsets.all(12),
                child: Icon(Icons.fast_forward_rounded, size: 46, color: Colors.white),
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),

        // Baris ikon bawah: Lirik | Acak | Ulangi | Kecepatan | Timer | Antrean
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            _NowPlayingIcon(
              icon: Icons.format_quote_rounded,
              tooltip: 'Lirik',
              onTap: () => _toggleTab(1),
            ),
            _NowPlayingIcon(
              icon: Icons.shuffle_rounded,
              tooltip: 'Acak',
              active: app.shuffleEnabled,
              onTap: app.toggleShuffle,
            ),
            _NowPlayingIcon(
              icon: app.repeatMode == 2 ? Icons.repeat_one_rounded : Icons.repeat_rounded,
              tooltip: 'Ulangi',
              active: app.repeatMode > 0,
              onTap: app.cycleRepeatMode,
            ),
            _NowPlayingIcon(
              icon: Icons.speed_rounded,
              tooltip: 'Kecepatan ${app.playbackSpeed}x',
              active: app.playbackSpeed != 1.0,
              onTap: () {
                final idx = _speedOptions.indexOf(app.playbackSpeed);
                app.setPlaybackSpeed(_speedOptions[(idx + 1) % _speedOptions.length]);
              },
            ),
            _NowPlayingIcon(
              icon: Icons.bedtime_rounded,
              tooltip: 'Timer tidur',
              active: app.sleepTimerRemaining != null,
              onTap: _openSleepTimerSheet,
            ),
            _NowPlayingIcon(
              icon: Icons.queue_music_rounded,
              tooltip: 'Antrean',
              onTap: () => _toggleTab(2),
            ),
            _NowPlayingIcon(
              icon: Icons.library_music_rounded,
              tooltip: 'Serupa',
              onTap: () => _toggleTab(3),
            ),
          ],
        ),
      ],
    );
  }

  /// 100% Website-Parity Apple Music Lyrics View matching `LyricsView.tsx` & Screenshot #1.
  Widget _buildLyricsTab(GemaTrack track, bool isFav) {
    final app = widget.appState;
    final player = app.player;
    final lines = _lyrics?.lines ?? const <GemaLyricLine>[];
    final sing = app.singMode;
    _pushLyricProgress();

    return Column(
      key: const ValueKey<String>('lyrics-tab'),
      children: [
        // Compact Top Now Playing Strip (like Apple Music lyrics mode)
        Padding(
          padding: const EdgeInsets.fromLTRB(18, 2, 18, 10),
          child: Row(
            children: [
              GemaArtwork(
                url: track.artworkUrl,
                seed: track.id,
                width: 46,
                height: 46,
                borderRadius: 11,
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      track.title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 15.5,
                        fontWeight: FontWeight.w800,
                        color: Colors.white,
                      ),
                    ),
                    Text(
                      track.artist,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 12.5,
                        color: gemaAlpha(Colors.white, 0.65),
                      ),
                    ),
                  ],
                ),
              ),
              IconButton(
                onPressed: () => app.toggleFavorite(track),
                icon: Icon(
                  isFav ? Icons.favorite_rounded : Icons.favorite_border_rounded,
                  color: isFav ? GemaColors.accent : gemaAlpha(Colors.white, 0.78),
                  size: 21,
                ),
              ),
              GemaBouncyTap(
                enableHaptic: true,
                onTap: () => player.togglePlayPause(),
                child: Container(
                  width: 38,
                  height: 38,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: gemaAlpha(Colors.white, 0.14),
                  ),
                  child: Icon(
                    player.isPlaying
                        ? Icons.pause_rounded
                        : Icons.play_arrow_rounded,
                    color: Colors.white,
                    size: 23,
                  ),
                ),
              ),
            ],
          ),
        ),

        // Scrollable Apple Music Optical-Blur Synced Lyrics Stage
        Expanded(
          child: _loadingLyrics
              ? Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 26, vertical: 34),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      for (final w in const [0.72, 0.9, 0.64, 0.82, 0.56])
                        Padding(
                          padding: const EdgeInsets.only(bottom: 22),
                          child: FractionallySizedBox(
                            widthFactor: w,
                            child: Container(
                              height: 30,
                              decoration: BoxDecoration(
                                color: gemaAlpha(Colors.white, 0.09),
                                borderRadius: BorderRadius.circular(10),
                              ),
                            ),
                          ),
                        ),
                    ],
                  ),
                )
              : lines.isEmpty
                  ? Center(
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 32),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(
                              Icons.lyrics_outlined,
                              size: 46,
                              color: gemaAlpha(Colors.white, 0.35),
                            ),
                            const SizedBox(height: 12),
                            const Text(
                              'Lirik belum tersedia',
                              textAlign: TextAlign.center,
                              style: TextStyle(
                                fontSize: 17,
                                fontWeight: FontWeight.w700,
                                color: Colors.white,
                              ),
                            ),
                            const SizedBox(height: 6),
                            Text(
                              'Lirik untuk lagu ini belum ditemukan di LRCLIB.',
                              textAlign: TextAlign.center,
                              style: TextStyle(
                                fontSize: 13,
                                color: gemaAlpha(Colors.white, 0.55),
                              ),
                            ),
                          ],
                        ),
                      ),
                    )
                  : Stack(
                      children: [
                        // Crisp Apple Music top & bottom edge fade mask
                        ShaderMask(
                          shaderCallback: (bounds) => const LinearGradient(
                            begin: Alignment.topCenter,
                            end: Alignment.bottomCenter,
                            stops: [0.0, 0.09, 0.86, 1.0],
                            colors: [
                              Colors.transparent,
                              Colors.white,
                              Colors.white,
                              Colors.transparent,
                            ],
                          ).createShader(bounds),
                          blendMode: BlendMode.dstIn,
                          child: NotificationListener<UserScrollNotification>(
                            onNotification: (notification) {
                              if (notification.direction != ScrollDirection.idle) {
                                _onUserDraggedLyrics();
                              }
                              return false;
                            },
                            child: SingleChildScrollView(
                              controller: _lyricsScrollController,
                              physics: kGemaPhysics,
                              padding: const EdgeInsets.fromLTRB(22, 42, 22, 160),
                              child: Column(
                                crossAxisAlignment: sing
                                    ? CrossAxisAlignment.center
                                    : CrossAxisAlignment.start,
                                children: [
                                  // Progressive 3-dot intro countdown before vocals start
                                  if (_activeLyricIndex == -1 &&
                                      lines.first.timeSec > 1.8)
                                    Padding(
                                      padding: const EdgeInsets.only(bottom: 18),
                                      child: Row(
                                        mainAxisAlignment: sing
                                            ? MainAxisAlignment.center
                                            : MainAxisAlignment.start,
                                        children: [
                                          for (var dot = 0; dot < 3; dot++)
                                            Padding(
                                              padding:
                                                  const EdgeInsets.only(right: 8),
                                              child: ValueListenableBuilder<double>(
                                                valueListenable: _introProgressN,
                                                builder: (context, introProgress, _) => AnimatedContainer(
                                                duration: const Duration(
                                                  milliseconds: 280,
                                                ),
                                                width: 10,
                                                height: 10,
                                                decoration: BoxDecoration(
                                                  shape: BoxShape.circle,
                                                  color: introProgress >=
                                                          ((dot + 1) / 3) - 0.15
                                                      ? Colors.white
                                                      : gemaAlpha(
                                                          Colors.white,
                                                          0.28,
                                                        ),
                                                  boxShadow: introProgress >=
                                                          ((dot + 1) / 3) - 0.15
                                                      ? [
                                                          BoxShadow(
                                                            color: gemaAlpha(
                                                              Colors.white,
                                                              0.7,
                                                            ),
                                                            blurRadius: 10,
                                                          ),
                                                        ]
                                                      : null,
                                                ),
                                              ),
                                              ),
                                            ),
                                        ],
                                      ),
                                    ),

                                  for (var i = 0; i < lines.length; i++)
                                    KeyedSubtree(
                                      key: i < _lineKeys.length
                                          ? _lineKeys[i]
                                          : null,
                                      child: GemaLyricRow(
                                        line: lines[i],
                                        index: i,
                                        activeIndex: _activeIdxN,
                                        sing: sing,
                                        userScrolled: _userScrolledLyrics,
                                        translatedText: _translationEnabled
                                            ? _translations[i]
                                            : null,
                                        onTap: (idx) => _onTapLyricLine(lines, idx),
                                      ),
                                    ),

                                  // Quiet attribution footer matching LyricsView.tsx
                                  Padding(
                                    padding: const EdgeInsets.only(top: 28),
                                    child: Text(
                                      '${_lyrics?.source ?? 'LRCLIB'} · ${_lyrics?.synced == true ? 'Lirik tersinkronisasi' : 'Estimasi waktu · ketuk baris untuk melompat'}',
                                      textAlign: sing
                                          ? TextAlign.center
                                          : TextAlign.start,
                                      style: TextStyle(
                                        fontSize: 11.5,
                                        color: gemaAlpha(Colors.white, 0.38),
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),

                        // Floating crisp white `Sinkronkan` pill when manually scrolled
                        if (_userScrolledLyrics && _activeLyricIndex >= 0)
                          Positioned(
                            left: 0,
                            right: 0,
                            bottom: 12,
                            child: Center(
                              child: GemaBouncyTap(
                                enableHaptic: true,
                                onTap: () {
                                  _resumeAutoScrollTimer?.cancel();
                                  setState(() => _userScrolledLyrics = false);
                                  _scrollToLyricLine(_activeLyricIndex);
                                },
                                child: Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 14,
                                    vertical: 8,
                                  ),
                                  decoration: BoxDecoration(
                                    color: Colors.white,
                                    borderRadius: BorderRadius.circular(999),
                                    boxShadow: [
                                      BoxShadow(
                                        color: gemaAlpha(Colors.black, 0.45),
                                        blurRadius: 20,
                                        offset: const Offset(0, 6),
                                      ),
                                    ],
                                  ),
                                  child: const Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      Icon(
                                        Icons.my_location_rounded,
                                        size: 14,
                                        color: GemaColors.darkBg,
                                      ),
                                      SizedBox(width: 6),
                                      Text(
                                        'Sinkronkan',
                                        style: TextStyle(
                                          fontSize: 12,
                                          fontWeight: FontWeight.w800,
                                          color: GemaColors.darkBg,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ),
                          ),
                      ],
                    ),
        ),

        // Bottom Apple Music Lyric Utility Bar (EXACTLY matching Screenshot #1!)
        // `- 0.5d  Pas  + 0.5d`  |  `Sing`  `Terjemahan (ID/EN)`  `Kartu`
        Padding(
          padding: const EdgeInsets.fromLTRB(14, 8, 14, 10),
          child: SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            physics: kGemaPhysics,
            child: Row(
              children: [
                // Timing offset pill (`- 0.5d | Pas | + 0.5d`)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 3),
                  decoration: BoxDecoration(
                    color: gemaAlpha(Colors.white, 0.11),
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(color: gemaAlpha(Colors.white, 0.12)),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      _OffsetTapBtn(
                        label: '- 0.5d',
                        onTap: () {
                          HapticFeedback.selectionClick();
                          app.adjustLyricOffset(-0.5);
                        },
                      ),
                      GestureDetector(
                        onTap: app.lyricOffset == 0
                            ? null
                            : () {
                                HapticFeedback.selectionClick();
                                app.resetLyricOffset();
                              },
                        child: Padding(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 8,
                            vertical: 5,
                          ),
                          child: Text(
                            _formatOffsetLabel(app.lyricOffset),
                            style: TextStyle(
                              fontSize: 11.5,
                              fontWeight: FontWeight.w800,
                              color: app.lyricOffset == 0
                                  ? gemaAlpha(Colors.white, 0.62)
                                  : GemaColors.accent,
                              fontFeatures: const [FontFeature.tabularFigures()],
                            ),
                          ),
                        ),
                      ),
                      _OffsetTapBtn(
                        label: '+ 0.5d',
                        onTap: () {
                          HapticFeedback.selectionClick();
                          app.adjustLyricOffset(0.5);
                        },
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),

                // `Sing` Karaoke Toggle
                _MiniActionPill(
                  icon: Icons.mic_rounded,
                  label: 'Sing',
                  active: sing,
                  onTap: () {
                    app.toggleSingMode();
                    WidgetsBinding.instance.addPostFrameCallback((_) {
                      _scrollToLyricLine(_activeLyricIndex);
                    });
                  },
                ),
                const SizedBox(width: 8),

                // `Terjemahan` + `ID/EN` Switcher
                Container(
                  decoration: BoxDecoration(
                    color: _translationEnabled
                        ? Colors.white
                        : gemaAlpha(Colors.white, 0.11),
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(color: gemaAlpha(Colors.white, 0.12)),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      GestureDetector(
                        onTap: _translationLoading
                            ? null
                            : () {
                                HapticFeedback.selectionClick();
                                _toggleTranslation();
                              },
                        child: Padding(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 11,
                            vertical: 8,
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              if (_translationLoading)
                                SizedBox(
                                  width: 13,
                                  height: 13,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                    color: _translationEnabled
                                        ? GemaColors.darkBg
                                        : Colors.white,
                                  ),
                                )
                              else
                                Icon(
                                  Icons.translate_rounded,
                                  size: 14,
                                  color: _translationEnabled
                                      ? GemaColors.darkBg
                                      : Colors.white,
                                ),
                              const SizedBox(width: 5),
                              Text(
                                'Terjemahan',
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                  color: _translationEnabled
                                      ? GemaColors.darkBg
                                      : Colors.white,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      if (_translationEnabled && !_translationLoading)
                        GestureDetector(
                          onTap: () {
                            HapticFeedback.selectionClick();
                            _toggleTranslation(
                              forceLang: _translationLang == 'id' ? 'en' : 'id',
                            );
                          },
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 9,
                              vertical: 8,
                            ),
                            decoration: BoxDecoration(
                              border: Border(
                                left: BorderSide(
                                  color: gemaAlpha(Colors.black, 0.15),
                                ),
                              ),
                            ),
                            child: Text(
                              _translationLang.toUpperCase(),
                              style: const TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w900,
                                color: GemaColors.accent,
                              ),
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),

                // `Kartu` Shareable Lyric Quote Card
                _MiniActionPill(
                  icon: Icons.share_rounded,
                  label: 'Kartu',
                  onTap: () => _openLyricsCardSheet(track),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  void _onTapLyricLine(List<GemaLyricLine> lines, int index) {
    HapticFeedback.selectionClick();
    _userScrolledLyrics = false;
    _resumeAutoScrollTimer?.cancel();
    final targetSec =
        math.max(0.0, lines[index].timeSec - widget.appState.lyricOffset);
    widget.appState.player.seekTo(
      Duration(milliseconds: (targetSec * 1000).round()),
    );
    _interpolatedSec = targetSec;
    _anchorSec = targetSec;
    _anchorTime = DateTime.now();
    _activeLyricIndex = index;
    _activeIdxN.value = index;
    setState(() {});
    _scrollToLyricLine(index);
  }

  Widget _buildQueueTab(GemaTrack currentTrack) {
    final app = widget.appState;
    final list = _queueSubTab == 0 ? app.activeQueue : app.recentlyPlayed;

    return Column(
      key: const ValueKey<String>('queue-tab'),
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(18, 6, 18, 10),
          child: Row(
            children: [
              _MiniActionPill(
                icon: Icons.queue_music_rounded,
                label: 'Berikutnya (${app.activeQueue.length})',
                active: _queueSubTab == 0,
                onTap: () => setState(() => _queueSubTab = 0),
              ),
              const SizedBox(width: 8),
              _MiniActionPill(
                icon: Icons.history_rounded,
                label: 'Riwayat (${app.recentlyPlayed.length})',
                active: _queueSubTab == 1,
                onTap: () => setState(() => _queueSubTab = 1),
              ),
              const Spacer(),
              if (_queueSubTab == 0 && app.activeQueue.length > 1)
                IconButton(
                  tooltip: 'Acak Antrean',
                  onPressed: () => app.playQueue(app.activeQueue, shuffle: true),
                  icon: const Icon(Icons.shuffle_rounded, color: Colors.white),
                ),
            ],
          ),
        ),
        Expanded(
          child: list.isEmpty
              ? Center(
                  child: Text(
                    _queueSubTab == 0 ? 'Antrean kosong' : 'Belum ada riwayat',
                    style: TextStyle(color: gemaAlpha(Colors.white, 0.55)),
                  ),
                )
              : ListView.separated(
                  physics: kGemaPhysics,
                  padding: const EdgeInsets.only(bottom: 36),
                  itemCount: list.length,
                  separatorBuilder: (_, __) => Padding(
                    padding: const EdgeInsets.only(left: 78, right: 18),
                    child: Divider(
                      height: 1,
                      color: gemaAlpha(Colors.white, 0.08),
                    ),
                  ),
                  itemBuilder: (context, idx) {
                    final item = list[idx];
                    final active = item.id == currentTrack.id;
                    return ListTile(
                      contentPadding: const EdgeInsets.symmetric(
                        horizontal: 18,
                        vertical: 4,
                      ),
                      leading: GemaArtwork(
                        url: item.artworkUrl,
                        seed: item.id,
                        width: 48,
                        height: 48,
                        borderRadius: 10,
                      ),
                      title: Text(
                        item.title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontWeight: FontWeight.w700,
                          color: active ? GemaColors.accent : Colors.white,
                        ),
                      ),
                      subtitle: Text(
                        item.artist,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(color: gemaAlpha(Colors.white, 0.58)),
                      ),
                      trailing: active
                          ? const Icon(
                              Icons.graphic_eq_rounded,
                              color: GemaColors.accent,
                            )
                          : null,
                      onTap: () {
                        HapticFeedback.selectionClick();
                        if (_queueSubTab == 0) {
                          app.skipToQueueIndex(idx);
                        } else {
                          app.playTrack(item, contextQueue: list);
                        }
                      },
                    );
                  },
                ),
        ),
      ],
    );
  }

  Widget _buildSimilarTab(GemaTrack currentTrack) {
    final app = widget.appState;
    return Column(
      key: const ValueKey<String>('similar-tab'),
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(18, 8, 18, 10),
          child: Text(
            'Lagu Serupa dengan ${currentTrack.artist}',
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              fontSize: 17,
              fontWeight: FontWeight.w800,
              color: Colors.white,
            ),
          ),
        ),
        Expanded(
          child: _loadingSimilar
              ? const Center(
                  child: CircularProgressIndicator(color: Colors.white),
                )
              : _similarTracks.isEmpty
                  ? Center(
                      child: Text(
                        'Belum ada rekomendasi lagu serupa.',
                        style: TextStyle(color: gemaAlpha(Colors.white, 0.55)),
                      ),
                    )
                  : ListView.separated(
                      physics: kGemaPhysics,
                      padding: const EdgeInsets.only(bottom: 36),
                      itemCount: _similarTracks.length,
                      separatorBuilder: (_, __) => Padding(
                        padding: const EdgeInsets.only(left: 78, right: 18),
                        child: Divider(
                          height: 1,
                          color: gemaAlpha(Colors.white, 0.08),
                        ),
                      ),
                      itemBuilder: (context, idx) {
                        final item = _similarTracks[idx];
                        return ListTile(
                          contentPadding: const EdgeInsets.symmetric(
                            horizontal: 18,
                            vertical: 4,
                          ),
                          leading: GemaArtwork(
                            url: item.artworkUrl,
                            seed: item.id,
                            width: 48,
                            height: 48,
                            borderRadius: 10,
                          ),
                          title: Text(
                            item.title,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontWeight: FontWeight.w700,
                              color: Colors.white,
                            ),
                          ),
                          subtitle: Text(
                            item.artist,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style:
                                TextStyle(color: gemaAlpha(Colors.white, 0.58)),
                          ),
                          trailing: Icon(
                            Icons.play_arrow_rounded,
                            color: gemaAlpha(Colors.white, 0.8),
                          ),
                          onTap: () {
                            HapticFeedback.selectionClick();
                            app.playQueue(_similarTracks, initialIndex: idx);
                          },
                        );
                      },
                    ),
        ),
      ],
    );
  }
}

class _OffsetTapBtn extends StatelessWidget {
  final String label;
  final VoidCallback onTap;

  const _OffsetTapBtn({required this.label, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 11.5,
            fontWeight: FontWeight.w700,
            color: gemaAlpha(Colors.white, 0.88),
            fontFeatures: const [FontFeature.tabularFigures()],
          ),
        ),
      ),
    );
  }
}

class _PlayerTabPill extends StatelessWidget {
  final String label;
  final bool active;
  final VoidCallback onTap;

  const _PlayerTabPill({
    required this.label,
    required this.active,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: onTap,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 220),
          curve: Curves.easeOutCubic,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: active ? gemaAlpha(Colors.white, 0.24) : Colors.transparent,
            borderRadius: BorderRadius.circular(999),
          ),
          child: Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 11.5,
              fontWeight: FontWeight.w700,
              color: active ? Colors.white : gemaAlpha(Colors.white, 0.65),
            ),
          ),
        ),
      ),
    );
  }
}

class _MiniActionPill extends StatelessWidget {
  final IconData icon;
  final String label;
  final VoidCallback onTap;
  final bool active;

  const _MiniActionPill({
    required this.icon,
    required this.label,
    required this.onTap,
    this.active = false,
  });

  @override
  Widget build(BuildContext context) {
    return GemaBouncyTap(
      enableHaptic: true,
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        decoration: BoxDecoration(
          color: active ? Colors.white : gemaAlpha(Colors.white, 0.11),
          borderRadius: BorderRadius.circular(999),
          border: Border.all(color: gemaAlpha(Colors.white, 0.13)),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              icon,
              size: 14,
              color: active ? GemaColors.darkBg : Colors.white,
            ),
            const SizedBox(width: 5),
            Text(
              label,
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w700,
                color: active ? GemaColors.darkBg : Colors.white,
              ),
            ),
          ],
        ),
      ),
    );
  }
}


class _NowPlayingIcon extends StatelessWidget {
  final IconData icon;
  final String tooltip;
  final bool active;
  final VoidCallback onTap;

  const _NowPlayingIcon({
    required this.icon,
    required this.tooltip,
    required this.onTap,
    this.active = false,
  });

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: tooltip,
      child: GemaBouncyTap(
        enableHaptic: true,
        onTap: onTap,
        child: Container(
          width: 40,
          height: 40,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(12),
            color: active ? gemaAlpha(Colors.white, 0.2) : Colors.transparent,
          ),
          child: Icon(
            icon,
            size: 23,
            color: active ? GemaColors.accent : gemaAlpha(Colors.white, 0.72),
          ),
        ),
      ),
    );
  }
}
