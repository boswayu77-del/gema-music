import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import '../data/gema_catalog_service.dart';
import '../theme/gema_theme.dart';

/// Satu baris lirik ala Apple Music, dibuat sangat ringan:
/// - hanya mendengarkan [activeIndex] (tidak ikut setState seluruh pemutar),
/// - efek aktif/redup hanya `opacity` + `scale` (transform GPU, tanpa relayout teks),
/// - tanpa blur per-baris, tanpa shadow animasi, tanpa AnimatedDefaultTextStyle,
/// - tiap baris dibungkus RepaintBoundary sehingga hanya baris yang berubah digambar ulang.
class GemaLyricRow extends StatelessWidget {
  final GemaLyricLine line;
  final int index;
  final ValueListenable<int> activeIndex;
  final bool sing;
  final bool userScrolled;
  final String? translatedText;
  final ValueChanged<int> onTap;

  const GemaLyricRow({
    super.key,
    required this.line,
    required this.index,
    required this.activeIndex,
    required this.sing,
    required this.userScrolled,
    required this.onTap,
    this.translatedText,
  });

  static const Duration _dur = Duration(milliseconds: 460);
  static const Curve _curve = Curves.easeOutCubic;

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<int>(
      valueListenable: activeIndex,
      builder: (context, active, _) {
        final isActive = index == active;
        final isLead = active == -1 && index == 0;
        final isNext = active > -1 && index == active + 1;
        final isPast = active > -1 && index < active;
        final align = sing ? Alignment.center : Alignment.centerLeft;

        if (line.isInterlude || line.text.isEmpty) {
          return AnimatedSize(
            duration: _dur,
            curve: _curve,
            alignment: Alignment.topCenter,
            child: isActive
                ? Padding(
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    child: Row(
                      mainAxisAlignment: sing
                          ? MainAxisAlignment.center
                          : MainAxisAlignment.start,
                      children: [
                        for (var d = 0; d < 3; d++)
                          const Padding(
                            padding: EdgeInsets.only(right: 8),
                            child: SizedBox(
                              width: 9,
                              height: 9,
                              child: DecoratedBox(
                                decoration: BoxDecoration(
                                  shape: BoxShape.circle,
                                  color: Colors.white,
                                ),
                              ),
                            ),
                          ),
                      ],
                    ),
                  )
                : const SizedBox(width: double.infinity),
          );
        }

        final double opacity = isActive || isLead
            ? 1.0
            : isNext
                    ? 0.46
                    : isPast
                        ? 0.26
                        : 0.34;
        final double scale =
            isActive || isLead ? 1.0 : 0.9;

        return GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: () => onTap(index),
          child: RepaintBoundary(
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 10),
              child: AnimatedScale(
                scale: scale,
                alignment: align,
                duration: _dur,
                curve: _curve,
                child: AnimatedOpacity(
                  opacity: opacity,
                  duration: _dur,
                  curve: _curve,
                  child: SizedBox(
                    width: double.infinity,
                    child: Column(
                      crossAxisAlignment: sing
                          ? CrossAxisAlignment.center
                          : CrossAxisAlignment.start,
                      children: [
                        Text(
                          line.text,
                          textAlign: sing ? TextAlign.center : TextAlign.left,
                          style: TextStyle(
                            fontSize: sing ? 28 : 25,
                            fontWeight: FontWeight.w800,
                            height: 1.22,
                            letterSpacing: -0.5,
                            color: Colors.white,
                          ),
                        ),
                        if (translatedText != null && translatedText!.isNotEmpty)
                          Padding(
                            padding: const EdgeInsets.only(top: 6),
                            child: Text(
                              translatedText!,
                              textAlign:
                                  sing ? TextAlign.center : TextAlign.left,
                              style: TextStyle(
                                fontSize: sing ? 14.5 : 13,
                                fontWeight: FontWeight.w600,
                                height: 1.35,
                                color: gemaAlpha(Colors.white, 0.8),
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        );
      },
    );
  }
}
