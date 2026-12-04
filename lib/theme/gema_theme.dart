import 'dart:io' show File;
import 'dart:ui';
import 'package:flutter/gestures.dart' show PointerDeviceKind;
import 'package:flutter/cupertino.dart' show CupertinoPageTransitionsBuilder;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../data/gema_artwork_url.dart';
import '../data/gema_offline_store.dart';

/// Cover dari file lokal bila lagu tersedia offline, selain itu dari jaringan.
ImageProvider gemaImageProvider(String url, {int? cacheWidth}) {
  final local = GemaOfflineStore.localArtworkFor(url);
  final ImageProvider base =
      local != null ? FileImage(File(local)) as ImageProvider : NetworkImage(url);
  return cacheWidth != null ? ResizeImage(base, width: cacheWidth) : base;
}

/// Shared Apple Music Liquid Glass visual tokens (dark + light) and reusable tactile widgets.
class GemaColors {
  GemaColors._();

  /// Diset oleh root app setiap build (lihat main.dart) agar semua widget membaca tema aktif.
  static bool isDark = true;

  static const Color accent = Color(0xFFFA243C);
  static const Color accentBright = Color(0xFFFF374F);

  static const Color darkBg = Color(0xFF000000);
  static const Color lightBg = Color(0xFFF2F2F7);

  static Color get bg => isDark ? darkBg : lightBg;
  static Color get surface =>
      isDark ? const Color(0xFF151518) : const Color(0xFFFFFFFF);
  static Color get surfaceElevated =>
      isDark ? const Color(0xFF1F1F24) : const Color(0xFFE9E9EF);

  /// Warna teks/ikon utama (putih di mode hitam, hitam di mode putih).
  static Color get fg => isDark ? Colors.white : const Color(0xFF0B0B0E);

  /// Warna teks/ikon utama dengan opasitas tertentu.
  static Color fgAt(double opacity) => gemaAlpha(fg, opacity);

  /// Garis tipis / pemisah.
  static Color get hairline => fgAt(isDark ? 0.10 : 0.12);

  /// Isian kaca (liquid glass) atas dan bawah.
  static Color get glassFill => isDark
      ? gemaAlpha(const Color(0xFF26262E), 0.58)
      : gemaAlpha(Colors.white, 0.62);
  static Color get glassFillDeep => isDark
      ? gemaAlpha(const Color(0xFF101014), 0.72)
      : gemaAlpha(const Color(0xFFF5F5FA), 0.74);

  static Color get shadow => gemaAlpha(Colors.black, isDark ? 0.5 : 0.14);
}

/// Saklar performa global. BackdropFilter (blur) sangat mahal di GPU HP kelas menengah,
/// jadi default-nya mati; permukaan kaca memakai isian lebih pekat sebagai gantinya.
class GemaPerf {
  GemaPerf._();
  static bool blurEnabled = false;
}

/// Version-safe alpha helper compatible with Flutter 3.19 through 3.41+ (zero deprecations).
Color gemaAlpha(Color color, double opacity) {
  final alpha = (opacity.clamp(0.0, 1.0) * 255).round();
  return color.withAlpha(alpha);
}

/// Physics scroll halus ala iOS (dipakai di semua list/scroll).
const ScrollPhysics kGemaPhysics = AlwaysScrollableScrollPhysics(
  parent: BouncingScrollPhysics(decelerationRate: ScrollDecelerationRate.normal),
);

/// Scroll behavior global: bouncing halus, tanpa glow, bisa di-drag mouse/touch/stylus.
class GemaScrollBehavior extends MaterialScrollBehavior {
  const GemaScrollBehavior();

  @override
  ScrollPhysics getScrollPhysics(BuildContext context) => kGemaPhysics;

  @override
  Widget buildOverscrollIndicator(
    BuildContext context,
    Widget child,
    ScrollableDetails details,
  ) => child;

  @override
  Set<PointerDeviceKind> get dragDevices => {
        PointerDeviceKind.touch,
        PointerDeviceKind.mouse,
        PointerDeviceKind.stylus,
        PointerDeviceKind.trackpad,
      };
}

/// Ukuran responsif: skala font/tata letak mengikuti lebar layar (HP kecil sampai tablet).
class GemaLayout {
  GemaLayout._();

  /// Lebar konten maksimum agar tidak melebar di tablet/landscape.
  static const double maxContentWidth = 720;

  static double scaleFor(double width) => (width / 390).clamp(0.86, 1.18);

  static EdgeInsets dockMargin(double width) {
    final side = width >= 600 ? (width - 520) / 2 : 12.0;
    return EdgeInsets.fromLTRB(side, 0, side, 10);
  }
}

ThemeData buildGemaTheme([bool dark = true]) {
  final bg = dark ? GemaColors.darkBg : GemaColors.lightBg;
  final base = dark ? ThemeData.dark(useMaterial3: true) : ThemeData.light(useMaterial3: true);
  return base.copyWith(
    scaffoldBackgroundColor: bg,
    colorScheme: (dark ? const ColorScheme.dark() : const ColorScheme.light()).copyWith(
      primary: GemaColors.accent,
      secondary: GemaColors.accentBright,
      surface: dark ? const Color(0xFF151518) : Colors.white,
    ),
    splashFactory: NoSplash.splashFactory,
    highlightColor: Colors.transparent,
    textTheme: base.textTheme.apply(
      bodyColor: dark ? Colors.white : const Color(0xFF0B0B0E),
      displayColor: dark ? Colors.white : const Color(0xFF0B0B0E),
    ),
    pageTransitionsTheme: const PageTransitionsTheme(
      builders: {
        TargetPlatform.android: CupertinoPageTransitionsBuilder(),
        TargetPlatform.iOS: CupertinoPageTransitionsBuilder(),
      },
    ),
  );
}

/// Tactile spring-scale button wrapper for smooth Apple Music press physics.
class GemaBouncyTap extends StatefulWidget {
  final Widget child;
  final VoidCallback? onTap;
  final VoidCallback? onLongPress;
  final double pressedScale;
  final bool enableHaptic;

  const GemaBouncyTap({
    super.key,
    required this.child,
    this.onTap,
    this.onLongPress,
    this.pressedScale = 0.96,
    this.enableHaptic = false,
  });

  @override
  State<GemaBouncyTap> createState() => _GemaBouncyTapState();
}

class _GemaBouncyTapState extends State<GemaBouncyTap> {
  bool _pressed = false;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTapDown: (_) => setState(() => _pressed = true),
      onTapUp: (_) => setState(() => _pressed = false),
      onTapCancel: () => setState(() => _pressed = false),
      onTap: widget.onTap == null
          ? null
          : () {
              if (widget.enableHaptic) {
                HapticFeedback.selectionClick();
              }
              widget.onTap?.call();
            },
      onLongPress: widget.onLongPress,
      child: AnimatedScale(
        scale: _pressed ? widget.pressedScale : 1.0,
        duration: const Duration(milliseconds: 180),
        curve: Curves.easeOutBack,
        child: widget.child,
      ),
    );
  }
}

/// Liquid Glass: blur + isian tembus + highlight specular di tepi atas (putih/hitam).
class GemaGlassSurface extends StatelessWidget {
  final Widget child;
  final double borderRadius;
  final double blurSigma;
  final EdgeInsetsGeometry? padding;
  final Color? tintColor;
  final double borderOpacity;
  final bool enableBlur;

  /// Paksa tampilan gelap (dipakai di pemutar layar penuh yang selalu di atas artwork).
  final bool forceDark;

  const GemaGlassSurface({
    super.key,
    required this.child,
    this.borderRadius = 22,
    this.blurSigma = 18,
    this.padding,
    this.tintColor,
    this.borderOpacity = 0.12,
    this.enableBlur = true,
    this.forceDark = false,
  });

  @override
  Widget build(BuildContext context) {
    final dark = forceDark || GemaColors.isDark;
    final radius = BorderRadius.circular(borderRadius);
    final useBlur = enableBlur && GemaPerf.blurEnabled;
    // Tanpa blur: isian dibuat hampir pekat agar konten di belakang tidak "bocor".
    final top = tintColor ??
        (dark
            ? gemaAlpha(const Color(0xFF2A2A31), useBlur ? 0.58 : 0.96)
            : gemaAlpha(Colors.white, useBlur ? 0.66 : 0.97));
    final bottom = tintColor ??
        (dark
            ? gemaAlpha(const Color(0xFF1B1B20), useBlur ? 0.74 : 0.97)
            : gemaAlpha(const Color(0xFFF3F3F8), useBlur ? 0.72 : 0.97));
    final rim = dark ? Colors.white : Colors.white;
    final inner = Container(
      padding: padding,
      decoration: BoxDecoration(
        borderRadius: radius,
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [top, bottom],
        ),
        border: Border.all(
          color: gemaAlpha(rim, dark ? borderOpacity : 0.85),
          width: dark ? 1 : 0.8,
        ),
      ),
      child: child,
    );

    if (!useBlur) {
      return ClipRRect(borderRadius: radius, child: inner);
    }

    return ClipRRect(
      borderRadius: radius,
      child: BackdropFilter(
        filter: ImageFilter.blur(sigmaX: blurSigma, sigmaY: blurSigma),
        child: inner,
      ),
    );
  }
}

/// Deterministic high-contrast fallback gradient artwork with smooth fade-in.
class GemaArtwork extends StatelessWidget {
  final String? url;
  final String seed;
  final double? width;
  final double? height;
  final double borderRadius;
  final bool circular;

  const GemaArtwork({
    super.key,
    required this.url,
    required this.seed,
    this.width,
    this.height,
    this.borderRadius = 14,
    this.circular = false,
  });

  static const List<List<Color>> _fallbackPalettes = [
    [Color(0xFFFA243C), Color(0xFF311022)],
    [Color(0xFF6366F1), Color(0xFF1E1B4B)],
    [Color(0xFF0EA5E9), Color(0xFF0C2A4A)],
    [Color(0xFFEC4899), Color(0xFF4A0E2E)],
    [Color(0xFFF59E0B), Color(0xFF451A03)],
    [Color(0xFF10B981), Color(0xFF064E3B)],
  ];

  List<Color> _paletteForSeed() {
    var hash = 0;
    for (final code in seed.codeUnits) {
      hash = (hash * 31 + code) & 0x7fffffff;
    }
    return _fallbackPalettes[hash % _fallbackPalettes.length];
  }

  @override
  Widget build(BuildContext context) {
    final colors = _paletteForSeed();
    final radius = circular
        ? BorderRadius.circular(999)
        : BorderRadius.circular(borderRadius);

    final fallback = DecoratedBox(
      decoration: BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: colors,
        ),
      ),
      child: Center(
        child: Icon(
          Icons.music_note_rounded,
          color: gemaAlpha(Colors.white, 0.8),
          size: (width != null && width! < 54) ? 20 : 30,
        ),
      ),
    );

    // Decode gambar sesuai ukuran tampil (bukan resolusi penuh) -> memori & CPU jauh lebih hemat.
    final dpr = MediaQuery.devicePixelRatioOf(context);
    final cacheW = (width != null && width!.isFinite) ? (width! * dpr).round() : 360;

    return ClipRRect(
      borderRadius: radius,
      child: SizedBox(
        width: width,
        height: height,
        child: (url != null && url!.trim().isNotEmpty && !isGemaVideoFrameUrl(url))
            ? Image(
                image: gemaImageProvider(url!, cacheWidth: cacheW),
                width: width,
                height: height,
                fit: BoxFit.cover,
                filterQuality: FilterQuality.low,
                gaplessPlayback: true,
                frameBuilder: (context, child, frame, wasSyncLoaded) {
                  if (wasSyncLoaded) return child;
                  return AnimatedOpacity(
                    opacity: frame == null ? 0.0 : 1.0,
                    duration: const Duration(milliseconds: 220),
                    curve: Curves.easeOut,
                    child: child,
                  );
                },
                errorBuilder: (_, __, ___) => fallback,
              )
            : fallback,
      ),
    );
  }
}

/// Latar "blur" murah: gambar di-decode sangat kecil lalu diregangkan (interpolasi halus
/// menghasilkan efek blur tanpa ImageFilter/BackdropFilter yang berat).
class GemaBlurBackdrop extends StatelessWidget {
  final String? url;
  final Color fallback;
  final double opacity;

  const GemaBlurBackdrop({
    super.key,
    required this.url,
    this.fallback = const Color(0xFF1A1A22),
    this.opacity = 1.0,
  });

  @override
  Widget build(BuildContext context) {
    if (url == null || url!.trim().isEmpty || isGemaVideoFrameUrl(url)) {
      return ColoredBox(color: fallback);
    }
    return RepaintBoundary(
      child: Opacity(
        opacity: opacity,
        child: Image(
          image: gemaImageProvider(url!, cacheWidth: 36),
          fit: BoxFit.cover,
          filterQuality: FilterQuality.medium,
          gaplessPlayback: true,
          errorBuilder: (_, __, ___) => ColoredBox(color: fallback),
        ),
      ),
    );
  }
}
