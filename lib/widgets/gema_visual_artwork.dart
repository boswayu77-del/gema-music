import 'package:flutter/material.dart';
import 'package:gema_dynamic_island_player/gema_dynamic_island_player.dart';
import '../data/gema_artwork_url.dart';
import '../theme/gema_theme.dart';

/// Cover pemutar: FOTO HD saja (tanpa cuplikan video / frame YouTube).
///
/// Mirip Apple Music, dengan sentuhan Gema: sudut lebih bulat, cincin tipis,
/// dan kilau gradasi lembut di atas foto. Ringan: satu gambar, tanpa blur/filter.
class GemaVisualArtwork extends StatelessWidget {
  final GemaTrack track;
  final double side;

  const GemaVisualArtwork({
    super.key,
    required this.track,
    required this.side,
  });

  static const double radius = 22;

  @override
  Widget build(BuildContext context) {
    final hd = gemaHdImageUrl(track.artworkUrl);
    return SizedBox(
      width: side,
      height: side,
      child: ClipRRect(
        borderRadius: BorderRadius.circular(radius),
        child: Stack(
          fit: StackFit.expand,
          children: [
            // Tampil dulu (gradasi/cover kecil) selagi foto HD dimuat.
            GemaArtwork(
              url: track.artworkUrl,
              seed: track.id,
              width: side,
              height: side,
              borderRadius: radius,
            ),
            if (hd.isNotEmpty)
              Image.network(
                hd,
                fit: BoxFit.cover,
                filterQuality: FilterQuality.high,
                cacheWidth: 1080,
                gaplessPlayback: true,
                frameBuilder: (context, child, frame, sync) => AnimatedOpacity(
                  opacity: (frame != null || sync) ? 1 : 0,
                  duration: const Duration(milliseconds: 350),
                  curve: Curves.easeOut,
                  child: child,
                ),
                errorBuilder: (_, __, ___) => const SizedBox.shrink(),
              ),
            // Kilau lembut khas Gema (gradasi statis, tanpa filter).
            IgnorePointer(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: [
                      gemaAlpha(Colors.white, 0.12),
                      const Color(0x00000000),
                      gemaAlpha(Colors.black, 0.10),
                    ],
                    stops: const [0, 0.45, 1],
                  ),
                ),
              ),
            ),
            // Cincin tipis di tepi.
            IgnorePointer(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(radius),
                  border: Border.all(color: gemaAlpha(Colors.white, 0.14), width: 1),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
