import 'dart:async';
import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import '../data/gema_artwork_url.dart';
import 'gema_theme.dart';

/// Mengambil warna dominan dari cover (di-decode 16px saja -> sangat ringan) dan
/// di-cache per URL. Hasilnya dipakai sebagai tint latar pemutar ala Apple Music.
class GemaDominantColor {
  GemaDominantColor._();

  static final Map<String, Color> _cache = <String, Color>{};
  static final Map<String, Future<Color?>> _pending = <String, Future<Color?>>{};

  static Color? peek(String? url) => url == null ? null : _cache[url];

  static Future<Color?> resolve(String? url) {
    if (url == null || url.isEmpty || isGemaVideoFrameUrl(url)) {
      return Future<Color?>.value(null);
    }
    final hit = _cache[url];
    if (hit != null) return Future<Color?>.value(hit);
    return _pending[url] ??= _compute(url).whenComplete(() => _pending.remove(url));
  }

  static Future<Color?> _compute(String url) async {
    try {
      final provider = gemaImageProvider(url, cacheWidth: 16);
      final completer = Completer<ui.Image>();
      final stream = provider.resolve(ImageConfiguration.empty);
      late final ImageStreamListener listener;
      listener = ImageStreamListener(
        (info, _) {
          if (!completer.isCompleted) completer.complete(info.image);
          stream.removeListener(listener);
        },
        onError: (Object e, StackTrace? st) {
          if (!completer.isCompleted) completer.completeError(e);
          stream.removeListener(listener);
        },
      );
      stream.addListener(listener);
      final image = await completer.future.timeout(const Duration(seconds: 8));
      final data = await image.toByteData(format: ui.ImageByteFormat.rawRgba);
      if (data == null) return null;

      double r = 0, g = 0, b = 0, wSum = 0;
      for (var i = 0; i + 3 < data.lengthInBytes; i += 4) {
        final pr = data.getUint8(i).toDouble();
        final pg = data.getUint8(i + 1).toDouble();
        final pb = data.getUint8(i + 2).toDouble();
        final mx = [pr, pg, pb].reduce((a, c) => a > c ? a : c);
        final mn = [pr, pg, pb].reduce((a, c) => a < c ? a : c);
        // Piksel yang berwarna lebih berpengaruh daripada abu-abu / putih / hitam.
        final w = 0.05 + (mx - mn) / 255.0;
        r += pr * w;
        g += pg * w;
        b += pb * w;
        wSum += w;
      }
      if (wSum <= 0) return null;
      final hsl = HSLColor.fromColor(
        Color.fromARGB(255, (r / wSum).round(), (g / wSum).round(), (b / wSum).round()),
      );
      final tuned = hsl
          .withSaturation(hsl.saturation.clamp(0.38, 0.85).toDouble())
          .withLightness(hsl.lightness.clamp(0.26, 0.46).toDouble())
          .toColor();
      _cache[url] = tuned;
      return tuned;
    } catch (_) {
      return null;
    }
  }
}

/// Memberi [builder] warna dominan cover yang berubah mulus (700 ms) saat lagu berganti.
class GemaDominantTint extends StatefulWidget {
  final String? url;
  final Color fallback;
  final Widget Function(BuildContext context, Color tint) builder;

  const GemaDominantTint({
    super.key,
    required this.url,
    required this.builder,
    this.fallback = const Color(0xFF3A1A22),
  });

  @override
  State<GemaDominantTint> createState() => _GemaDominantTintState();
}

class _GemaDominantTintState extends State<GemaDominantTint> {
  Color? _color;

  @override
  void initState() {
    super.initState();
    _color = GemaDominantColor.peek(widget.url);
    _load();
  }

  @override
  void didUpdateWidget(covariant GemaDominantTint oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.url != widget.url) {
      _color = GemaDominantColor.peek(widget.url) ?? _color; // pertahankan warna lama sampai siap
      _load();
    }
  }

  Future<void> _load() async {
    final url = widget.url;
    final c = await GemaDominantColor.resolve(url);
    if (!mounted || url != widget.url || c == null) return;
    setState(() => _color = c);
  }

  @override
  Widget build(BuildContext context) {
    return TweenAnimationBuilder<Color?>(
      tween: ColorTween(end: _color ?? widget.fallback),
      duration: const Duration(milliseconds: 700),
      curve: Curves.easeOutCubic,
      builder: (context, c, _) => widget.builder(context, c ?? widget.fallback),
    );
  }
}
