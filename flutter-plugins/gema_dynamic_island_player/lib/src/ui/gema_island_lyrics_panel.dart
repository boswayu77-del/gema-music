import 'dart:async';
import 'dart:math' as math;
import 'dart:ui' show LineMetrics;

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';

import '../controller/gema_player_controller.dart';
import '../models/gema_island_lyrics.dart';
import '../models/gema_track.dart';

Color _a(Color color, double opacity) =>
    color.withAlpha((opacity.clamp(0.0, 1.0) * 255).round());

/// Panel lirik untuk kartu Dynamic Island. Dua mode (lihat [GemaIslandMode]):
///
/// - `lyrics`  : baris lirik bergulir halus (aktif terang, tetangga redup).
/// - `karaoke` : satu baris besar yang terisi putih mengikuti lagu + baris berikutnya.
///
/// Dibuat ringan secara sengaja:
/// - TANPA blur, TANPA BackdropFilter, TANPA saveLayer/Opacity (redup = alpha warna teks),
/// - gulir baris hanya `Transform` (tidak ada relayout teks tiap frame),
/// - satu `AnimationController` untuk gulir, satu painter untuk isi karaoke,
/// - jam lirik berjalan HANYA saat lagu diputar: mode lirik memakai Timer 90 ms
///   (tidak memaksa frame), hanya karaoke yang memakai Ticker,
/// - widget tidak rebuild tiap tick; rebuild hanya saat baris aktif berganti.
class GemaIslandLyricsPanel extends StatefulWidget {
  final GemaPlayerController controller;
  final GemaTrack track;
  final GemaIslandMode mode;
  final GemaIslandLyricsLoader? loader;

  /// Offset lirik dalam detik (mis. dari pengaturan sinkronisasi). Boleh null.
  final double Function()? offsetProvider;

  /// Ketuk area lirik (mis. buka lirik layar penuh).
  final VoidCallback? onTap;

  const GemaIslandLyricsPanel({
    super.key,
    required this.controller,
    required this.track,
    required this.mode,
    this.loader,
    this.offsetProvider,
    this.onTap,
  });

  @override
  State<GemaIslandLyricsPanel> createState() => _GemaIslandLyricsPanelState();
}

class _GemaIslandLyricsPanelState extends State<GemaIslandLyricsPanel>
    with TickerProviderStateMixin {
  /// Cache ringan agar pindah mode / buka-tutup island tidak memuat ulang & tidak berkedip.
  static final Map<String, GemaIslandLyrics> _cache = <String, GemaIslandLyrics>{};

  static void _remember(String id, GemaIslandLyrics lyrics) {
    if (lyrics.isEmpty) return;
    _cache.remove(id);
    _cache[id] = lyrics;
    while (_cache.length > 12) {
      _cache.remove(_cache.keys.first);
    }
  }

  /// Lirik tampil sedikit lebih awal agar terasa pas dengan suara (sama dengan pemutar penuh).
  static const double _lead = 0.28;
  static const double _pitch = 28.0;
  static const double _slotH = 26.0;

  List<GemaIslandLyricLine> _lines = const <GemaIslandLyricLine>[];
  bool _loading = true;

  int _active = -1;
  final ValueNotifier<int> _activeN = ValueNotifier<int>(-1);
  final ValueNotifier<double> _fillN = ValueNotifier<double>(0.0);

  late final AnimationController _scroll;
  double _scrollFrom = -1.0;

  double _anchorSec = 0.0;
  final Stopwatch _clock = Stopwatch();
  bool _wasPlaying = false;
  Ticker? _ticker;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _scroll = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 380),
      value: 1.0,
    );
    _wasPlaying = widget.controller.isPlaying;
    widget.controller.positionNotifier.addListener(_onPosition);
    widget.controller.addListener(_onController);
    _anchor();
    _load();
  }

  @override
  void didUpdateWidget(covariant GemaIslandLyricsPanel oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.mode != widget.mode) {
      _scrollFrom = _active.toDouble();
      _scroll.value = 1.0;
      _startClock();
      _update();
    }
  }

  @override
  void dispose() {
    widget.controller.positionNotifier.removeListener(_onPosition);
    widget.controller.removeListener(_onController);
    _stopClock();
    _scroll.dispose();
    _activeN.dispose();
    _fillN.dispose();
    super.dispose();
  }

  // ---------------------------------------------------------------- data

  void _load() {
    final track = widget.track;
    final cached = _cache[track.id];
    if (cached != null) {
      _applyLyrics(cached, notify: false);
      return;
    }
    final loader = widget.loader;
    if (loader == null) {
      _loading = false;
      return;
    }
    _loading = true;
    Future<GemaIslandLyrics>.sync(() => loader(track)).then<void>((res) {
      _remember(track.id, res);
      if (!mounted) return;
      _applyLyrics(res);
    }).catchError((Object _) {
      if (!mounted) return;
      _applyLyrics(GemaIslandLyrics.empty);
    });
  }

  void _applyLyrics(GemaIslandLyrics res, {bool notify = true}) {
    _lines = res.lines;
    _loading = false;
    _anchor();
    final eff = _effectiveSec();
    _active = _indexAt(eff);
    _scrollFrom = _active.toDouble();
    _scroll.value = 1.0;
    _activeN.value = _active;
    if (widget.mode == GemaIslandMode.karaoke) {
      _fillN.value = _fillFor(_active, eff);
    }
    _startClock();
    if (notify && mounted) setState(() {});
  }

  // ---------------------------------------------------------------- clock

  void _anchor() {
    _anchorSec = widget.controller.positionNotifier.value.inMilliseconds / 1000.0;
    _clock
      ..reset()
      ..start();
  }

  double _nowSec() {
    final c = widget.controller;
    if (!c.isPlaying || c.isScrubbing) return _anchorSec;
    final elapsed = _clock.elapsedMilliseconds / 1000.0;
    // Tick native tiap ~500 ms; batasi interpolasi agar tidak melenceng jauh.
    return _anchorSec + math.min(elapsed, 0.9);
  }

  double _effectiveSec() =>
      _nowSec() + (widget.offsetProvider?.call() ?? 0.0) + _lead;

  /// Tick posisi dari native (~500 ms) atau saat scrub: jadikan jangkar jam interpolasi.
  void _onPosition() {
    _anchor();
    final c = widget.controller;
    if (!c.isPlaying || c.isScrubbing) _update();
  }

  void _onController() {
    final playing = widget.controller.isPlaying;
    if (playing == _wasPlaying) return;
    _wasPlaying = playing;
    _anchor();
    _startClock();
    _update();
  }

  void _startClock() {
    _stopClock();
    if (!mounted || _lines.isEmpty || !widget.controller.isPlaying) return;
    if (widget.mode == GemaIslandMode.karaoke) {
      _ticker = createTicker((_) => _update())..start();
    } else {
      _timer = Timer.periodic(const Duration(milliseconds: 90), (_) => _update());
    }
  }

  void _stopClock() {
    _ticker?.dispose();
    _ticker = null;
    _timer?.cancel();
    _timer = null;
  }

  void _update() {
    if (!mounted || _lines.isEmpty) return;
    final eff = _effectiveSec();
    final idx = _indexAt(eff);
    if (idx != _active) _setActive(idx);
    if (widget.mode == GemaIslandMode.karaoke) {
      _fillN.value = _fillFor(idx, eff);
    }
  }

  int _indexAt(double t) {
    var lo = 0;
    var hi = _lines.length - 1;
    var ans = -1;
    while (lo <= hi) {
      final mid = (lo + hi) >> 1;
      if (_lines[mid].timeSec <= t) {
        ans = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    return ans;
  }

  /// Seberapa penuh baris [idx] terisi (0..1). Tanpa timestamp per kata, durasi isi
  /// diperkirakan dari panjang teks dan jarak ke baris berikutnya.
  double _fillFor(int idx, double eff) {
    if (idx < 0 || idx >= _lines.length) return 0.0;
    final line = _lines[idx];
    final nextStart =
        idx + 1 < _lines.length ? _lines[idx + 1].timeSec : line.timeSec + 5.0;
    final span = math.max(0.4, nextStart - line.timeSec);
    final chars = line.text.trim().length;
    final dur = math.max(0.5, math.min(span * 0.92, math.max(1.4, chars * 0.12)));
    return ((eff - line.timeSec) / dur).clamp(0.0, 1.0);
  }

  void _setActive(int idx) {
    _scrollFrom = _scrollPos();
    _active = idx;
    _activeN.value = idx;
    if (widget.mode == GemaIslandMode.lyrics) {
      _scroll.forward(from: 0.0);
    } else {
      _scrollFrom = idx.toDouble();
      _scroll.value = 1.0;
    }
  }

  /// Posisi gulir kontinu (indeks pecahan) agar transisi antar baris mulus.
  double _scrollPos() {
    final t = Curves.easeOutCubic.transform(_scroll.value.clamp(0.0, 1.0));
    return _scrollFrom + (_active - _scrollFrom) * t;
  }

  // ---------------------------------------------------------------- build

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: widget.onTap,
      child: RepaintBoundary(child: _body()),
    );
  }

  Widget _body() {
    if (_loading) return _message('Memuat lirik…');
    if (_lines.isEmpty) return _message('Lirik belum tersedia');
    return widget.mode == GemaIslandMode.karaoke ? _karaoke() : _rolling();
  }

  Widget _message(String text) {
    return Center(
      child: Text(
        text,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: TextStyle(
          color: _a(Colors.white, 0.45),
          fontSize: 13,
          fontWeight: FontWeight.w600,
        ),
      ),
    );
  }

  // ------------------------------------------------- mode: Lirik (bergulir)

  Widget _rolling() {
    return LayoutBuilder(
      builder: (context, box) {
        final w = box.maxWidth.isFinite ? box.maxWidth : 300.0;
        final h = box.maxHeight.isFinite ? box.maxHeight : 84.0;
        return ClipRect(
          child: AnimatedBuilder(
            animation: _scroll,
            builder: (context, _) {
              final pos = _scrollPos();
              final base = pos.floor();
              final slots = <Widget>[];
              for (var k = base - 2; k <= base + 3; k++) {
                if (k < 0 || k >= _lines.length) continue;
                final d = k - pos;
                if (d.abs() > 2.0) continue;
                slots.add(_slot(k, d, w, h));
              }
              return Stack(clipBehavior: Clip.hardEdge, children: slots);
            },
          ),
        );
      },
    );
  }

  Widget _slot(int k, double d, double w, double h) {
    final ad = d.abs();
    final scale = ad <= 1.0 ? 1.0 - 0.24 * ad : 0.76;
    final alpha = ad <= 1.0
        ? 1.0 - 0.60 * ad
        : (0.40 * (1.0 - (ad - 1.0))).clamp(0.0, 0.40);
    final top = h / 2 - _slotH / 2 + d * _pitch;
    final line = _lines[k];
    final text = line.isBlank ? '• • •' : line.text.trim();
    return Positioned(
      key: ValueKey<int>(k),
      left: 0,
      top: top,
      width: w / scale,
      height: _slotH,
      child: Transform.scale(
        scale: scale,
        alignment: Alignment.centerLeft,
        child: FittedBox(
          fit: BoxFit.scaleDown,
          alignment: Alignment.centerLeft,
          child: Text(
            text,
            maxLines: 1,
            softWrap: false,
            style: TextStyle(
              color: _a(Colors.white, alpha),
              fontSize: 17,
              fontWeight: FontWeight.w800,
              height: 1.15,
              letterSpacing: -0.3,
            ),
          ),
        ),
      ),
    );
  }

  // -------------------------------------------------------- mode: Karaoke

  int _nextTextIndex(int from) {
    for (var i = from + 1; i < _lines.length; i++) {
      if (!_lines[i].isBlank) return i;
    }
    return -1;
  }

  Widget _karaoke() {
    return ValueListenableBuilder<int>(
      valueListenable: _activeN,
      builder: (context, idx, _) {
        final cur = idx < 0 ? 0 : idx;
        final line = _lines[cur];
        final blank = line.isBlank;
        final nextIdx = _nextTextIndex(cur);
        return Column(
          children: [
            Expanded(
              child: Center(
                child: AnimatedSwitcher(
                  duration: const Duration(milliseconds: 240),
                  switchInCurve: Curves.easeOutCubic,
                  switchOutCurve: Curves.easeInCubic,
                  transitionBuilder: (child, anim) => FadeTransition(
                    opacity: anim,
                    child: SlideTransition(
                      position: Tween<Offset>(
                        begin: const Offset(0, 0.22),
                        end: Offset.zero,
                      ).animate(anim),
                      child: child,
                    ),
                  ),
                  child: _KaraokeLine(
                    key: ValueKey<int>(cur),
                    text: blank ? '• • •' : line.text.trim(),
                    lineIndex: cur,
                    fillable: !blank,
                    activeN: _activeN,
                    fillN: _fillN,
                  ),
                ),
              ),
            ),
            const SizedBox(height: 4),
            SizedBox(
              height: 18,
              child: AnimatedSwitcher(
                duration: const Duration(milliseconds: 200),
                child: Text(
                  nextIdx < 0 ? '' : _lines[nextIdx].text.trim(),
                  key: ValueKey<int>(nextIdx),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: _a(Colors.white, 0.42),
                    fontSize: 12.5,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ),
          ],
        );
      },
    );
  }
}

/// Satu baris karaoke: teks redup + teks putih yang di-clip sebesar progres.
/// TextPainter di-layout sekali (bukan tiap frame); per frame hanya clipRect + paint.
class _KaraokeLine extends StatefulWidget {
  final String text;
  final int lineIndex;
  final bool fillable;
  final ValueListenable<int> activeN;
  final ValueListenable<double> fillN;

  const _KaraokeLine({
    super.key,
    required this.text,
    required this.lineIndex,
    required this.fillable,
    required this.activeN,
    required this.fillN,
  });

  @override
  State<_KaraokeLine> createState() => _KaraokeLineState();
}

class _KaraokeLineState extends State<_KaraokeLine> {
  static const TextStyle _style = TextStyle(
    fontSize: 20,
    fontWeight: FontWeight.w800,
    height: 1.2,
    letterSpacing: -0.4,
  );

  TextPainter? _dim;
  TextPainter? _bright;
  List<LineMetrics> _metrics = const <LineMetrics>[];
  double _w = -1;

  TextPainter _make(Color color, double w) {
    return TextPainter(
      text: TextSpan(text: widget.text, style: _style.copyWith(color: color)),
      textAlign: TextAlign.center,
      textDirection: TextDirection.ltr,
      maxLines: 2,
      ellipsis: '…',
    )..layout(minWidth: w, maxWidth: w);
  }

  void _ensure(double w) {
    if (_dim != null && (_w - w).abs() < 0.5) return;
    _dim?.dispose();
    _bright?.dispose();
    _dim = _make(_a(Colors.white, 0.34), w);
    _bright = _make(Colors.white, w);
    _metrics = _bright!.computeLineMetrics();
    _w = w;
  }

  @override
  void didUpdateWidget(covariant _KaraokeLine oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.text != widget.text) _w = -1;
  }

  @override
  void dispose() {
    _dim?.dispose();
    _bright?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, box) {
        final w = box.maxWidth.isFinite ? box.maxWidth : 300.0;
        _ensure(w);
        return SizedBox(
          width: w,
          height: _dim!.height,
          child: CustomPaint(
            painter: _FillPainter(
              dim: _dim!,
              bright: _bright!,
              metrics: _metrics,
              lineIndex: widget.lineIndex,
              fillable: widget.fillable,
              activeN: widget.activeN,
              fillN: widget.fillN,
            ),
          ),
        );
      },
    );
  }
}

class _FillPainter extends CustomPainter {
  final TextPainter dim;
  final TextPainter bright;
  final List<LineMetrics> metrics;
  final int lineIndex;
  final bool fillable;
  final ValueListenable<int> activeN;
  final ValueListenable<double> fillN;

  _FillPainter({
    required this.dim,
    required this.bright,
    required this.metrics,
    required this.lineIndex,
    required this.fillable,
    required this.activeN,
    required this.fillN,
  }) : super(repaint: Listenable.merge(<Listenable>[activeN, fillN]));

  @override
  void paint(Canvas canvas, Size size) {
    dim.paint(canvas, Offset.zero);
    if (!fillable) return;

    // Baris lama (sedang memudar keluar) penuh; baris yang belum tiba kosong.
    final active = activeN.value;
    final double p = active == lineIndex
        ? fillN.value
        : (active > lineIndex ? 1.0 : 0.0);
    if (p <= 0.0) return;
    if (p >= 1.0) {
      bright.paint(canvas, Offset.zero);
      return;
    }

    // Isi berurutan per baris visual (bila teks terbungkus jadi 2 baris).
    var total = 0.0;
    for (final m in metrics) {
      total += m.width;
    }
    var remaining = total * p;
    for (final m in metrics) {
      if (remaining <= 0) break;
      final seg = math.min(m.width, remaining);
      remaining -= seg;
      final rect = Rect.fromLTWH(
        m.left,
        m.baseline - m.ascent - 1,
        seg,
        m.ascent + m.descent + 2,
      );
      canvas.save();
      canvas.clipRect(rect);
      bright.paint(canvas, Offset.zero);
      canvas.restore();
    }
  }

  @override
  bool shouldRepaint(covariant _FillPainter old) =>
      old.dim != dim ||
      old.bright != bright ||
      old.lineIndex != lineIndex ||
      old.fillable != fillable;
}
