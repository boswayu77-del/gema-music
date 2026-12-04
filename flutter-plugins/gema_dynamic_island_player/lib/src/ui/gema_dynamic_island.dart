import 'dart:ui' show FontFeature;
import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:flutter/physics.dart';
import 'package:flutter/services.dart';
import '../controller/gema_player_controller.dart';
import '../models/gema_island_lyrics.dart';
import '../models/gema_track.dart';
import 'gema_island_lyrics_panel.dart';

Color _islandAlpha(Color color, double opacity) {
  return color.withAlpha((opacity.clamp(0.0, 1.0) * 255).round());
}

double _lerp(double a, double b, double t) => a + (b - a) * t;

/// Tinggi kartu island yang melebar per mode. Berubah halus saat mode diganti.
const double _kCardPlayerH = 172.0;
const double _kCardLyricsH = 210.0;

double _cardHeightFor(GemaIslandMode mode) =>
    mode == GemaIslandMode.player ? _kCardPlayerH : _kCardLyricsH;

/// Pembungkus non-invasif yang menambahkan Dynamic Island di atas aplikasi Flutter apa pun
/// tanpa mengubah navigasi atau struktur Scaffold.
///
/// Ringan by design: pil hitam solid ala iPhone (tanpa BackdropFilter), progres memakai
/// `positionNotifier` sehingga island tidak rebuild penuh tiap tick pemutaran.
///
/// Di luar aplikasi, island native Android (overlay sistem) mengambil alih secara otomatis
/// bila izin "Tampil di atas aplikasi lain" diberikan.
class GemaDynamicIslandOverlay extends StatefulWidget {
  final GemaPlayerController controller;
  final Widget child;
  final Color accentColor;
  final VoidCallback? onOpenFullPlayer;
  final VoidCallback? onOpenLyrics;
  final VoidCallback? onNext;
  final VoidCallback? onPrevious;

  /// Pemuat lirik. Bila diisi, kartu island punya mode Lirik & Karaoke (geser kiri/kanan
  /// atau ketuk pil mode). Bila null, island tampil seperti sebelumnya (hanya Pemutar).
  final GemaIslandLyricsLoader? lyricsLoader;

  /// Offset sinkronisasi lirik (detik), dibaca tiap frame jam lirik. Opsional.
  final double Function()? lyricOffsetProvider;

  /// Sembunyikan island sementara (mis. saat pemutar layar penuh terbuka).
  final bool visible;

  const GemaDynamicIslandOverlay({
    super.key,
    required this.controller,
    required this.child,
    this.visible = true,
    this.accentColor = const Color(0xFFFA243C),
    this.onOpenFullPlayer,
    this.onOpenLyrics,
    this.onNext,
    this.onPrevious,
    this.lyricsLoader,
    this.lyricOffsetProvider,
  });

  @override
  State<GemaDynamicIslandOverlay> createState() => _GemaDynamicIslandOverlayState();
}

class _GemaDynamicIslandOverlayState extends State<GemaDynamicIslandOverlay> {
  @override
  void initState() {
    super.initState();
    _bind();
  }

  @override
  void didUpdateWidget(covariant GemaDynamicIslandOverlay old) {
    super.didUpdateWidget(old);
    if (old.controller != widget.controller || old.lyricsLoader != widget.lyricsLoader) _bind();
  }

  /// Lirik juga dikirim ke island native (di luar aplikasi), bukan hanya island di dalam app.
  void _bind() {
    widget.controller.bindLyricsSource(
      widget.lyricsLoader,
      offsetProvider: widget.lyricOffsetProvider,
    );
  }

  @override
  Widget build(BuildContext context) {
    final controller = widget.controller;
    final child = widget.child;
    final visible = widget.visible;
    final accentColor = widget.accentColor;
    final onOpenFullPlayer = widget.onOpenFullPlayer;
    final onOpenLyrics = widget.onOpenLyrics;
    final onNext = widget.onNext;
    final onPrevious = widget.onPrevious;
    final lyricsLoader = widget.lyricsLoader;
    final lyricOffsetProvider = widget.lyricOffsetProvider;
    return Stack(
      children: [
        child,
        Positioned.fill(
          child: ListenableBuilder(
          listenable: controller,
          builder: (context, _) {
            if (!visible || !controller.isVisible || controller.currentTrack == null) {
              return const SizedBox.shrink();
            }
            final expanded = controller.isExpanded;

            return Stack(
                children: [
                  // Scrim halus saat island melebar; tap di mana saja untuk menutup.
                  IgnorePointer(
                    ignoring: !expanded,
                    child: GestureDetector(
                      behavior: HitTestBehavior.opaque,
                      onTap: controller.collapse,
                      child: AnimatedOpacity(
                        opacity: expanded ? 1.0 : 0.0,
                        duration: const Duration(milliseconds: 220),
                        curve: Curves.easeOutCubic,
                        child: ColoredBox(
                          color: _islandAlpha(Colors.black, 0.34),
                          child: const SizedBox.expand(),
                        ),
                      ),
                    ),
                  ),
                  SafeArea(
                    bottom: false,
                    child: Align(
                      alignment: Alignment.topCenter,
                      child: Padding(
                        padding: const EdgeInsets.only(top: 6, left: 10, right: 10),
                        child: Material(
                          type: MaterialType.transparency,
                          child: GemaDynamicIslandWidget(
                          controller: controller,
                          accentColor: accentColor,
                          onOpenFullPlayer: onOpenFullPlayer,
                          onOpenLyrics: onOpenLyrics,
                          onNext: onNext,
                          onPrevious: onPrevious,
                          lyricsLoader: lyricsLoader,
                          lyricOffsetProvider: lyricOffsetProvider,
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
            );
          },
          ),
        ),
      ],
    );
  }
}

/// Dynamic Island: pil mini (cover + judul + gelombang) yang melebar dengan fisika pegas
/// menjadi kartu kontrol lengkap (progres, prev/play/next, buka pemutar).
class GemaDynamicIslandWidget extends StatefulWidget {
  final GemaPlayerController controller;
  final Color accentColor;
  final VoidCallback? onOpenFullPlayer;
  final VoidCallback? onOpenLyrics;
  final VoidCallback? onNext;
  final VoidCallback? onPrevious;
  final GemaIslandLyricsLoader? lyricsLoader;
  final double Function()? lyricOffsetProvider;

  const GemaDynamicIslandWidget({
    super.key,
    required this.controller,
    this.accentColor = const Color(0xFFFA243C),
    this.onOpenFullPlayer,
    this.onOpenLyrics,
    this.onNext,
    this.onPrevious,
    this.lyricsLoader,
    this.lyricOffsetProvider,
  });

  @override
  State<GemaDynamicIslandWidget> createState() => _GemaDynamicIslandWidgetState();
}

class _GemaDynamicIslandWidgetState extends State<GemaDynamicIslandWidget>
    with TickerProviderStateMixin {
  static const double _miniH = 38.0;
  static const double _bubbleSize = 40.0;

  static const SpringDescription _upSpring =
      SpringDescription(mass: 1.0, stiffness: 420.0, damping: 19.0); // bouncy ala iPhone
  static const SpringDescription _downSpring =
      SpringDescription(mass: 0.95, stiffness: 400.0, damping: 25.0);

  // Nilai pegas: 0 = bubble bulat, 1 = pil, 2 = kartu penuh.
  late final AnimationController _spring;
  double _lastTarget = 1.0;
  bool _pressed = false;

  // Posisi bubble (relatif terhadap posisi tengah-atas) + animasi menempel ke tepi.
  double _bx = 0.0;
  double _by = 0.0;
  bool _draggingBubble = false;
  Offset _panTotal = Offset.zero;
  late final AnimationController _snap =
      AnimationController(vsync: this, duration: const Duration(milliseconds: 280));
  Animation<double>? _snapAnim;

  /// Mode efektif: tanpa pemuat lirik island hanya punya mode Pemutar.
  bool get _hasModes => widget.lyricsLoader != null;

  GemaIslandMode get _mode =>
      _hasModes ? widget.controller.islandMode : GemaIslandMode.player;

  double get _target {
    final c = widget.controller;
    if (c.isExpanded) return 2.0;
    return c.isIslandMinimized ? 0.0 : 1.0;
  }

  @override
  void initState() {
    super.initState();
    _lastTarget = _target;
    _spring = AnimationController.unbounded(vsync: this, value: _lastTarget);
    widget.controller.addListener(_syncSpring);
  }

  @override
  void didUpdateWidget(covariant GemaDynamicIslandWidget oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.controller != widget.controller) {
      oldWidget.controller.removeListener(_syncSpring);
      widget.controller.addListener(_syncSpring);
    }
    _syncSpring();
  }

  void _syncSpring() {
    final next = _target;
    if (next == _lastTarget) return;
    _lastTarget = next;
    final up = next > _spring.value;
    _spring.animateWith(SpringSimulation(
      up ? _upSpring : _downSpring,
      _spring.value,
      next,
      up ? 1.4 : -1.2,
    ));
  }

  @override
  void dispose() {
    widget.controller.removeListener(_syncSpring);
    _spring.dispose();
    _snap.dispose();
    super.dispose();
  }

  void _next() {
    HapticFeedback.lightImpact();
    (widget.onNext ?? widget.controller.next).call();
  }

  void _previous() {
    HapticFeedback.lightImpact();
    (widget.onPrevious ?? widget.controller.previous).call();
  }

  void _onTap() {
    final c = widget.controller;
    HapticFeedback.selectionClick();
    if (c.isExpanded) return;
    if (c.isIslandMinimized) {
      c.setIslandMinimized(false); // bubble -> pil
    } else {
      c.expand(); // pil -> kartu (bukan layar penuh)
    }
  }

  void _onLongPress() {
    // Seperti iPhone: tekan lama = perbesar menjadi kartu penuh.
    if (widget.controller.isExpanded) return;
    HapticFeedback.heavyImpact();
    widget.controller.expand();
  }

  void _onPanStart(DragStartDetails d) {
    _panTotal = Offset.zero;
    _snap.stop();
    _draggingBubble = widget.controller.isIslandMinimized;
  }

  void _onPanUpdate(DragUpdateDetails d, double maxDx, double maxDy) {
    _panTotal += d.delta;
    if (_draggingBubble) {
      setState(() {
        _bx = (_bx + d.delta.dx).clamp(-maxDx, maxDx);
        _by = (_by + d.delta.dy).clamp(0.0, maxDy);
      });
    }
  }

  void _onPanEnd(DragEndDetails d, double maxDx) {
    final c = widget.controller;
    if (_draggingBubble) {
      _draggingBubble = false;
      // Menempel ke tepi kiri / kanan terdekat dengan animasi halus.
      final from = _bx;
      final to = _bx >= 0 ? maxDx : -maxDx;
      _snapAnim = Tween<double>(begin: from, end: to)
          .chain(CurveTween(curve: Curves.easeOutCubic))
          .animate(_snap)
        ..addListener(() {
          if (mounted) setState(() => _bx = _snapAnim!.value);
        });
      _snap.forward(from: 0);
      HapticFeedback.selectionClick();
      return;
    }
    final v = d.velocity.pixelsPerSecond;
    final dx = _panTotal.dx;
    final dy = _panTotal.dy;
    if (dy.abs() >= dx.abs()) {
      if (dy < -22 || v.dy < -300) {
        // Geser ke atas: kartu -> pil -> bubble.
        HapticFeedback.lightImpact();
        if (c.isExpanded) {
          c.collapse();
        } else {
          c.setIslandMinimized(true);
        }
      } else if (dy > 22 || v.dy > 300) {
        // Geser ke bawah: pil -> kartu.
        HapticFeedback.mediumImpact();
        if (!c.isExpanded) c.expand();
      }
    } else if (!c.isExpanded) {
      if (dx < -36 || v.dx < -500) {
        _next();
      } else if (dx > 36 || v.dx > 500) {
        _previous();
      }
    } else if (_hasModes) {
      // Kartu melebar: geser kiri/kanan = ganti mode (Pemutar / Lirik / Karaoke).
      if (dx < -36 || v.dx < -500) {
        HapticFeedback.selectionClick();
        c.cycleIslandMode();
      } else if (dx > 36 || v.dx > 500) {
        HapticFeedback.selectionClick();
        c.cycleIslandMode(reverse: true);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final track = widget.controller.currentTrack;
    if (track == null) return const SizedBox.shrink();

    final media = MediaQuery.of(context);
    final screenW = media.size.width;
    final miniW = math.min(196.0, screenW * 0.54);
    final expandedW = math.min(392.0, screenW - 20);
    final maxDx = math.max(0.0, (screenW - 20 - _bubbleSize) / 2);
    final maxDy = math.max(0.0, media.size.height - 220);

    // Geometri island dibuat tetap (tidak ikut skala font) seperti Dynamic Island asli.
    return MediaQuery(
      data: media.copyWith(textScaler: TextScaler.noScaling),
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTapDown: (_) => setState(() => _pressed = true),
        onTapUp: (_) => setState(() => _pressed = false),
        onTapCancel: () => setState(() => _pressed = false),
        onTap: _onTap,
        onLongPress: _onLongPress,
        onPanStart: _onPanStart,
        onPanUpdate: (d) => _onPanUpdate(d, maxDx, maxDy),
        onPanEnd: (d) => _onPanEnd(d, maxDx),
        child: AnimatedScale(
          scale: _pressed && !widget.controller.isExpanded ? 0.95 : 1.0,
          duration: const Duration(milliseconds: 160),
          curve: Curves.easeOutBack,
          child: RepaintBoundary(
          child: TweenAnimationBuilder<double>(
            tween: Tween<double>(end: _cardHeightFor(_mode)),
            duration: const Duration(milliseconds: 320),
            curve: Curves.easeOutCubic,
            builder: (context, expandedH, _) => AnimatedBuilder(
            animation: _spring,
            builder: (context, _) {
              final raw = _spring.value;
              final up = (raw - 1.0).clamp(0.0, 1.0); // pil -> kartu
              final width = (raw <= 1.0
                      ? _lerp(_bubbleSize, miniW, raw)
                      : _lerp(miniW, expandedW, raw - 1.0))
                  .clamp(_bubbleSize * 0.9, screenW - 6);
              final height = (raw <= 1.0
                      ? _miniH + (_bubbleSize - _miniH) * (1.0 - raw)
                      : _lerp(_miniH, expandedH, raw - 1.0))
                  .clamp(_miniH, expandedH * 1.05);
              final radius = math.min(height / 2, _lerp(20.0, 38.0, up));

              final bubbleOp = (1.0 - raw * 2.4).clamp(0.0, 1.0);
              final miniOp = raw <= 1.0
                  ? ((raw - 0.5) / 0.5).clamp(0.0, 1.0)
                  : (1.0 - (raw - 1.0) * 2.8).clamp(0.0, 1.0);
              final cardOp = ((raw - 1.3) / 0.7).clamp(0.0, 1.0);

              final bubbleFactor = (1.0 - raw).clamp(0.0, 1.0);
              return Transform.translate(
                offset: Offset(_bx, _by) * bubbleFactor,
                child: Container(
                width: width,
                height: height,
                decoration: BoxDecoration(
                  color: Colors.black,
                  borderRadius: BorderRadius.circular(radius),
                  border: Border.all(
                    color: _islandAlpha(Colors.white, _lerp(0.10, 0.16, up)),
                    width: 0.8,
                  ),
                  boxShadow: [
                    BoxShadow(
                      color: _islandAlpha(Colors.black, _lerp(0.35, 0.6, up)),
                      blurRadius: _lerp(10, 28, up),
                      offset: Offset(0, _lerp(3, 12, up)),
                    ),
                  ],
                ),
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(radius),
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      if (bubbleOp > 0)
                        Opacity(
                          opacity: bubbleOp,
                          child: Center(
                            child: _BubbleContent(
                              controller: widget.controller,
                              track: track,
                              accentColor: widget.accentColor,
                            ),
                          ),
                        ),
                      if (miniOp > 0)
                        Opacity(
                          opacity: miniOp,
                          child: OverflowBox(
                            alignment: Alignment.center,
                            minWidth: miniW,
                            maxWidth: miniW,
                            minHeight: _miniH,
                            maxHeight: _miniH,
                            child: _MiniIslandContent(
                              controller: widget.controller,
                              track: track,
                              accentColor: widget.accentColor,
                            ),
                          ),
                        ),
                      if (cardOp > 0)
                        Opacity(
                          opacity: cardOp,
                          child: OverflowBox(
                            alignment: Alignment.topCenter,
                            minWidth: expandedW,
                            maxWidth: expandedW,
                            minHeight: expandedH,
                            maxHeight: expandedH,
                            child: _ExpandedIslandContent(
                              controller: widget.controller,
                              track: track,
                              accentColor: widget.accentColor,
                              mode: _mode,
                              lyricsLoader: widget.lyricsLoader,
                              lyricOffsetProvider: widget.lyricOffsetProvider,
                              onOpenFullPlayer: widget.onOpenFullPlayer,
                              onOpenLyrics: widget.onOpenLyrics,
                              onNext: _next,
                              onPrevious: _previous,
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
          ),
          ),
        ),
      ),
    );
  }
}

/// Latar kartu ala Apple Music: cover resolusi sangat kecil di-stretch (blur murah,
/// tanpa BackdropFilter) + gradien gelap agar teks tetap terbaca.
class _IslandCardBackdrop extends StatelessWidget {
  final String? url;
  const _IslandCardBackdrop({required this.url});

  @override
  Widget build(BuildContext context) {
    return Stack(
      fit: StackFit.expand,
      children: [
        if (url != null && url!.isNotEmpty)
          Opacity(
            opacity: 0.62,
            child: Image.network(
              url!,
              fit: BoxFit.cover,
              cacheWidth: 24,
              cacheHeight: 24,
              filterQuality: FilterQuality.medium,
              gaplessPlayback: true,
              errorBuilder: (_, __, ___) => const SizedBox.shrink(),
            ),
          ),
        DecoratedBox(
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              colors: [
                _islandAlpha(Colors.black, 0.25),
                _islandAlpha(Colors.black, 0.72),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

/// Bubble bulat: cover bundar dengan cincin progres tipis.
class _BubbleContent extends StatelessWidget {
  final GemaPlayerController controller;
  final GemaTrack track;
  final Color accentColor;

  const _BubbleContent({
    required this.controller,
    required this.track,
    required this.accentColor,
  });

  @override
  Widget build(BuildContext context) {
    const d = _GemaDynamicIslandWidgetState._bubbleSize;
    return SizedBox(
      width: d,
      height: d,
      child: Stack(
        alignment: Alignment.center,
        children: [
          ValueListenableBuilder<Duration>(
            valueListenable: controller.positionNotifier,
            builder: (_, pos, __) => SizedBox(
              width: d - 4,
              height: d - 4,
              child: CircularProgressIndicator(
                value: controller.progressOf(pos),
                strokeWidth: 2,
                backgroundColor: _islandAlpha(Colors.white, 0.12),
                valueColor: AlwaysStoppedAnimation<Color>(accentColor),
              ),
            ),
          ),
          AnimatedScale(
            scale: controller.isPlaying ? 1.0 : 0.88,
            duration: const Duration(milliseconds: 300),
            curve: Curves.easeOutBack,
            child: _IslandArtwork(
              url: track.artworkUrl,
              size: d - 10,
              radius: (d - 10) / 2,
              accent: accentColor,
            ),
          ),
        ],
      ),
    );
  }
}

class _MiniIslandContent extends StatelessWidget {
  final GemaPlayerController controller;
  final GemaTrack track;
  final Color accentColor;

  const _MiniIslandContent({
    required this.controller,
    required this.track,
    required this.accentColor,
  });

  @override
  Widget build(BuildContext context) {
    return Stack(
      children: [
        Align(
          alignment: Alignment.center,
          child: SizedBox(
            height: _GemaDynamicIslandWidgetState._miniH,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(5, 0, 13, 0),
              child: Row(
                children: [
                  _IslandArtwork(url: track.artworkUrl, size: 28, radius: 9, accent: accentColor),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      track.title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        letterSpacing: -0.2,
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  _WaveBars(
                    playing: controller.isPlaying && !controller.isBuffering,
                    accent: accentColor,
                    width: 20,
                    height: 16,
                    count: 4,
                  ),
                ],
              ),
            ),
          ),
        ),
        // Garis progres tipis di tepi bawah pil
        Positioned(
          left: 16,
          right: 16,
          bottom: 1.5,
          child: ValueListenableBuilder<Duration>(
            valueListenable: controller.positionNotifier,
            builder: (_, pos, __) => ClipRRect(
              borderRadius: BorderRadius.circular(2),
              child: SizedBox(
                height: 1.6,
                child: LinearProgressIndicator(
                  value: controller.progressOf(pos),
                  backgroundColor: _islandAlpha(Colors.white, 0.08),
                  valueColor: AlwaysStoppedAnimation<Color>(accentColor),
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }
}

/// Isi kartu island yang melebar. Tiga mode (lihat [GemaIslandMode]) berganti dengan
/// cross-fade singkat; tinggi kartu ikut berubah halus (lihat [_cardHeightFor]).
class _ExpandedIslandContent extends StatelessWidget {
  final GemaPlayerController controller;
  final GemaTrack track;
  final Color accentColor;
  final GemaIslandMode mode;
  final GemaIslandLyricsLoader? lyricsLoader;
  final double Function()? lyricOffsetProvider;
  final VoidCallback? onOpenFullPlayer;
  final VoidCallback? onOpenLyrics;
  final VoidCallback onNext;
  final VoidCallback onPrevious;

  const _ExpandedIslandContent({
    required this.controller,
    required this.track,
    required this.accentColor,
    required this.mode,
    required this.lyricsLoader,
    required this.lyricOffsetProvider,
    required this.onOpenFullPlayer,
    required this.onOpenLyrics,
    required this.onNext,
    required this.onPrevious,
  });

  static String _fmt(Duration d) {
    final total = math.max(0, d.inSeconds);
    return '${total ~/ 60}:${(total % 60).toString().padLeft(2, '0')}';
  }

  bool get _hasModes => lyricsLoader != null;

  void _openFull() {
    HapticFeedback.selectionClick();
    controller.collapse();
    onOpenFullPlayer?.call();
  }

  void _openLyricsFull() {
    HapticFeedback.selectionClick();
    controller.collapse();
    (onOpenLyrics ?? onOpenFullPlayer)?.call();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedSwitcher(
      duration: const Duration(milliseconds: 240),
      switchInCurve: Curves.easeOutCubic,
      switchOutCurve: Curves.easeInCubic,
      layoutBuilder: (current, previous) => Stack(
        fit: StackFit.expand,
        alignment: Alignment.topCenter,
        children: <Widget>[...previous, if (current != null) current],
      ),
      transitionBuilder: (child, anim) => FadeTransition(opacity: anim, child: child),
      child: KeyedSubtree(
        key: ValueKey<GemaIslandMode>(mode),
        child: mode == GemaIslandMode.player
            ? _playerBody(context)
            : _lyricsBody(context),
      ),
    );
  }

  // ------------------------------------------------------------ mode Pemutar

  Widget _playerBody(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(18, 16, 18, 10),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          _header(compact: false),
          const SizedBox(height: 12),
          _progress(context),
          const SizedBox(height: 2),
          _controls(),
        ],
      ),
    );
  }

  // ------------------------------------------------- mode Lirik / Karaoke

  Widget _lyricsBody(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(18, 14, 18, 6),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          SizedBox(height: 36, child: _header(compact: true)),
          const SizedBox(height: 6),
          SizedBox(
            height: 84,
            child: GemaIslandLyricsPanel(
              key: ValueKey<String>(track.id),
              controller: controller,
              track: track,
              mode: mode,
              loader: lyricsLoader,
              offsetProvider: lyricOffsetProvider,
              onTap: _openLyricsFull,
            ),
          ),
          const SizedBox(height: 2),
          _progress(context),
          _controls(),
        ],
      ),
    );
  }

  // -------------------------------------------------------------- potongan

  /// Baris atas: cover + judul/artis + gelombang (seperti Live Activity iPhone).
  Widget _header({required bool compact}) {
    final isPlaying = controller.isPlaying;
    final isBuffering = controller.isBuffering;
    final art = compact ? 36.0 : 54.0;
    return Row(
      children: [
        GestureDetector(
          onTap: _openFull,
          child: AnimatedScale(
            scale: isPlaying ? 1.0 : 0.9,
            duration: const Duration(milliseconds: 380),
            curve: Curves.easeOutBack,
            child: _IslandArtwork(
              url: track.artworkUrl,
              size: art,
              radius: compact ? 9 : 12,
              accent: accentColor,
            ),
          ),
        ),
        SizedBox(width: compact ? 10 : 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisAlignment: MainAxisAlignment.center,
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                track.title,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: Colors.white,
                  fontSize: compact ? 13.5 : 15.5,
                  fontWeight: FontWeight.w700,
                  letterSpacing: -0.2,
                  height: compact ? 1.15 : null,
                ),
              ),
              SizedBox(height: compact ? 1 : 2),
              Text(
                track.artist,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: _islandAlpha(Colors.white, 0.6),
                  fontSize: compact ? 11.5 : 13,
                  fontWeight: FontWeight.w500,
                  height: compact ? 1.15 : null,
                ),
              ),
            ],
          ),
        ),
        const SizedBox(width: 8),
        _WaveBars(
          playing: isPlaying && !isBuffering,
          accent: Colors.white,
          width: compact ? 18 : 20,
          height: compact ? 16 : 18,
          count: compact ? 4 : 5,
        ),
      ],
    );
  }

  /// Progres tipis berbentuk kapsul + waktu.
  Widget _progress(BuildContext context) {
    return ValueListenableBuilder<Duration>(
      valueListenable: controller.positionNotifier,
      builder: (context, pos, _) {
        final rem = controller.duration - pos;
        return Row(
          children: [
            Text(_fmt(pos), style: _timeStyle),
            const SizedBox(width: 8),
            Expanded(
              child: SizedBox(
                height: 18,
                child: SliderTheme(
                  data: SliderTheme.of(context).copyWith(
                    trackHeight: 5,
                    trackShape: const RoundedRectSliderTrackShape(),
                    thumbShape: SliderComponentShape.noThumb,
                    overlayShape: SliderComponentShape.noOverlay,
                    activeTrackColor: _islandAlpha(Colors.white, 0.85),
                    inactiveTrackColor: _islandAlpha(Colors.white, 0.22),
                  ),
                  child: Slider(
                    value: controller.progressOf(pos),
                    onChangeStart: controller.beginScrub,
                    onChanged: controller.updateScrub,
                    onChangeEnd: controller.commitScrub,
                  ),
                ),
              ),
            ),
            const SizedBox(width: 8),
            Text('-${_fmt(rem.isNegative ? Duration.zero : rem)}', style: _timeStyle),
          ],
        );
      },
    );
  }

  /// Kontrol: glyph putih polos tanpa lingkaran (seperti screenshot).
  Widget _controls() {
    final isPlaying = controller.isPlaying;
    final isBuffering = controller.isBuffering;
    final cluster = Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        _IslandIconButton(
          icon: Icons.fast_rewind_rounded,
          size: 34,
          boxWidth: 40,
          tooltip: 'Sebelumnya',
          onPressed: onPrevious,
        ),
        const SizedBox(width: 8),
        _PlayPauseButton(
          isPlaying: isPlaying,
          isBuffering: isBuffering,
          onPressed: () {
            HapticFeedback.mediumImpact();
            controller.togglePlayPause();
          },
        ),
        const SizedBox(width: 8),
        _IslandIconButton(
          icon: Icons.fast_forward_rounded,
          size: 34,
          boxWidth: 40,
          tooltip: 'Berikutnya',
          onPressed: onNext,
        ),
      ],
    );
    final openFull = _IslandIconButton(
      icon: Icons.open_in_full_rounded,
      size: 18,
      tooltip: 'Buka pemutar',
      onPressed: _openFull,
    );

    if (!_hasModes) {
      // Tanpa pemuat lirik: susunan lama (ikon lirik membuka lirik layar penuh).
      return Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          _IslandIconButton(
            icon: Icons.lyrics_rounded,
            size: 19,
            tooltip: 'Lirik',
            onPressed: _openLyricsFull,
          ),
          cluster,
          openFull,
        ],
      );
    }

    // Pil mode di kiri, kontrol tepat di tengah, buka pemutar di kanan. Lebar dasar 304 dp
    // (kartu 340 dp); FittedBox menyusutkan seragam di layar yang lebih sempit.
    return FittedBox(
      fit: BoxFit.scaleDown,
      child: SizedBox(
        width: 304,
        height: 44,
        child: Stack(
          children: [
            Align(
              alignment: Alignment.centerLeft,
              child: _IslandModePill(
                mode: mode,
                onChanged: (m) {
                  HapticFeedback.selectionClick();
                  controller.setIslandMode(m);
                },
              ),
            ),
            Center(child: cluster),
            Align(alignment: Alignment.centerRight, child: openFull),
          ],
        ),
      ),
    );
  }

  static final TextStyle _timeStyle = TextStyle(
    color: _islandAlpha(Colors.white, 0.55),
    fontSize: 11,
    fontWeight: FontWeight.w600,
    fontFeatures: const [FontFeature.tabularFigures()],
  );
}

/// Pil 3 segmen untuk ganti mode: Pemutar / Lirik / Karaoke. Sorotan bergeser halus
/// (satu AnimatedAlign), tanpa blur.
class _IslandModePill extends StatelessWidget {
  final GemaIslandMode mode;
  final ValueChanged<GemaIslandMode> onChanged;

  const _IslandModePill({required this.mode, required this.onChanged});

  static const double _seg = 26.0;

  static IconData _iconOf(GemaIslandMode m) {
    switch (m) {
      case GemaIslandMode.player:
        return Icons.music_note_rounded;
      case GemaIslandMode.lyrics:
        return Icons.lyrics_rounded;
      case GemaIslandMode.karaoke:
        return Icons.mic_rounded;
    }
  }

  @override
  Widget build(BuildContext context) {
    final all = GemaIslandMode.values;
    return SizedBox(
      width: _seg * 3,
      height: 44,
      child: Stack(
        alignment: Alignment.center,
        children: [
          Container(
            width: _seg * 3,
            height: 28,
            decoration: BoxDecoration(
              color: _islandAlpha(Colors.white, 0.10),
              borderRadius: BorderRadius.circular(14),
            ),
          ),
          AnimatedAlign(
            duration: const Duration(milliseconds: 220),
            curve: Curves.easeOutCubic,
            alignment: Alignment(-1.0 + mode.index.toDouble(), 0),
            child: Container(
              width: _seg,
              height: 24,
              decoration: BoxDecoration(
                color: _islandAlpha(Colors.white, 0.24),
                borderRadius: BorderRadius.circular(12),
              ),
            ),
          ),
          Row(
            children: [
              for (final m in all)
                Semantics(
                  button: true,
                  selected: m == mode,
                  label: m.label,
                  child: GestureDetector(
                    behavior: HitTestBehavior.opaque,
                    onTap: () => onChanged(m),
                    child: SizedBox(
                      width: _seg,
                      height: 44,
                      child: Icon(
                        _iconOf(m),
                        size: 15,
                        color: _islandAlpha(Colors.white, m == mode ? 1.0 : 0.55),
                      ),
                    ),
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

class _PlayPauseButton extends StatefulWidget {
  final bool isPlaying;
  final bool isBuffering;
  final VoidCallback onPressed;

  const _PlayPauseButton({
    required this.isPlaying,
    required this.isBuffering,
    required this.onPressed,
  });

  @override
  State<_PlayPauseButton> createState() => _PlayPauseButtonState();
}

class _PlayPauseButtonState extends State<_PlayPauseButton> {
  bool _pressed = false;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTapDown: (_) => setState(() => _pressed = true),
      onTapUp: (_) => setState(() => _pressed = false),
      onTapCancel: () => setState(() => _pressed = false),
      onTap: widget.onPressed,
      child: AnimatedScale(
        scale: _pressed ? 0.88 : 1.0,
        duration: const Duration(milliseconds: 120),
        curve: Curves.easeOutCubic,
        child: SizedBox(
          width: 52,
          height: 44,
          child: widget.isBuffering
              ? const Padding(
                  padding: EdgeInsets.all(12),
                  child: CircularProgressIndicator(
                    strokeWidth: 2.4,
                    valueColor: AlwaysStoppedAnimation<Color>(Colors.white),
                  ),
                )
              : Icon(
                  widget.isPlaying ? Icons.pause_rounded : Icons.play_arrow_rounded,
                  color: Colors.white,
                  size: 42,
                ),
        ),
      ),
    );
  }
}

class _IslandIconButton extends StatefulWidget {
  final IconData icon;
  final double size;
  final double boxWidth;
  final String tooltip;
  final VoidCallback onPressed;

  const _IslandIconButton({
    required this.icon,
    required this.tooltip,
    required this.onPressed,
    this.size = 22,
    this.boxWidth = 44,
  });

  @override
  State<_IslandIconButton> createState() => _IslandIconButtonState();
}

class _IslandIconButtonState extends State<_IslandIconButton> {
  bool _pressed = false;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      label: widget.tooltip,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTapDown: (_) => setState(() => _pressed = true),
        onTapUp: (_) => setState(() => _pressed = false),
        onTapCancel: () => setState(() => _pressed = false),
        onTap: widget.onPressed,
        child: AnimatedScale(
          scale: _pressed ? 0.84 : 1.0,
          duration: const Duration(milliseconds: 110),
          curve: Curves.easeOutCubic,
          child: SizedBox(
            width: widget.boxWidth,
            height: 44,
            child: Icon(
              widget.icon,
              color: _islandAlpha(Colors.white, 0.94),
              size: widget.size,
            ),
          ),
        ),
      ),
    );
  }
}

class _IslandArtwork extends StatelessWidget {
  final String? url;
  final double size;
  final double radius;
  final Color accent;

  const _IslandArtwork({
    required this.url,
    required this.size,
    required this.radius,
    required this.accent,
  });

  @override
  Widget build(BuildContext context) {
    final dpr = MediaQuery.devicePixelRatioOf(context);
    final px = (size * dpr).round();
    final fallback = DecoratedBox(
      decoration: BoxDecoration(
        gradient: LinearGradient(
          colors: [_islandAlpha(accent, 0.9), const Color(0xFF1F2233)],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
      ),
      child: Icon(
        Icons.music_note_rounded,
        color: _islandAlpha(Colors.white, 0.85),
        size: size * 0.48,
      ),
    );
    return ClipRRect(
      borderRadius: BorderRadius.circular(radius),
      child: SizedBox(
        width: size,
        height: size,
        child: (url != null && url!.isNotEmpty)
            ? Image.network(
                url!,
                fit: BoxFit.cover,
                cacheWidth: px,
                cacheHeight: px,
                gaplessPlayback: true,
                errorBuilder: (_, __, ___) => fallback,
              )
            : fallback,
      ),
    );
  }
}

/// Gelombang audio ringan: satu CustomPainter, ticker berhenti total saat jeda.
class _WaveBars extends StatefulWidget {
  final bool playing;
  final Color accent;
  final double width;
  final double height;
  final int count;

  const _WaveBars({
    required this.playing,
    required this.accent,
    required this.width,
    required this.height,
    required this.count,
  });

  @override
  State<_WaveBars> createState() => _WaveBarsState();
}

class _WaveBarsState extends State<_WaveBars> with SingleTickerProviderStateMixin {
  late final AnimationController _anim;

  @override
  void initState() {
    super.initState();
    _anim = AnimationController(vsync: this, duration: const Duration(milliseconds: 1200));
    if (widget.playing) _anim.repeat();
  }

  @override
  void didUpdateWidget(covariant _WaveBars oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.playing && !_anim.isAnimating) {
      _anim.repeat();
    } else if (!widget.playing && _anim.isAnimating) {
      _anim.stop();
    }
  }

  @override
  void dispose() {
    _anim.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return RepaintBoundary(
      child: CustomPaint(
        size: Size(widget.width, widget.height),
        painter: _WavePainter(
          animation: _anim,
          playing: widget.playing,
          accent: widget.accent,
          count: widget.count,
        ),
      ),
    );
  }
}

class _WavePainter extends CustomPainter {
  final Animation<double> animation;
  final bool playing;
  final Color accent;
  final int count;

  _WavePainter({
    required this.animation,
    required this.playing,
    required this.accent,
    required this.count,
  }) : super(repaint: animation);

  static const List<double> _phases = [0.0, 1.4, 2.7, 0.9, 2.1, 3.4];
  static const List<double> _speeds = [1.0, 2.0, 1.0, 3.0, 2.0, 1.0];

  @override
  void paint(Canvas canvas, Size size) {
    final barW = size.width / (count * 1.7);
    final gap = (size.width - barW * count) / math.max(1, count - 1);
    final t = animation.value * math.pi * 2;
    final paint = Paint()..isAntiAlias = true;
    for (var i = 0; i < count; i++) {
      final factor = playing
          ? 0.26 +
              0.74 *
                  ((math.sin(t * _speeds[i] + _phases[i]) + 1) * 0.5 * 0.7 +
                      (math.cos(t + _phases[i] * 1.5) + 1) * 0.5 * 0.3)
          : 0.22;
      final h = size.height * factor;
      final x = i * (barW + gap);
      paint.color = playing
          ? Color.lerp(accent, const Color(0xFFFF8BA7), i / math.max(1, count - 1))!
          : _islandAlpha(Colors.white, 0.35);
      canvas.drawRRect(
        RRect.fromRectAndRadius(
          Rect.fromLTWH(x, (size.height - h) / 2, barW, h),
          Radius.circular(barW / 2),
        ),
        paint,
      );
    }
  }

  @override
  bool shouldRepaint(covariant _WavePainter old) =>
      old.playing != playing || old.accent != accent || old.count != count;
}
