import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../state/gema_app_state.dart';
import '../theme/gema_theme.dart';

/// Mini-player liquid glass ala Apple Music: swipe atas = buka pemutar,
/// swipe kiri/kanan = lagu berikutnya/sebelumnya.
class GemaMiniPlayerBar extends StatelessWidget {
  final GemaAppState appState;
  final VoidCallback onOpenFullPlayer;

  const GemaMiniPlayerBar({
    super.key,
    required this.appState,
    required this.onOpenFullPlayer,
  });

  @override
  Widget build(BuildContext context) {
    final track = appState.player.currentTrack;
    if (track == null) return const SizedBox.shrink();

    final width = MediaQuery.sizeOf(context).width;
    final side = width >= 600 ? (width - 520) / 2 : 12.0;
    final isPlaying = appState.player.isPlaying;
    final busy = appState.resolvingStream || appState.player.isBuffering;

    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onVerticalDragEnd: (d) {
        if ((d.primaryVelocity ?? 0) < -250) {
          HapticFeedback.selectionClick();
          onOpenFullPlayer();
        }
      },
      onHorizontalDragEnd: (d) {
        final v = d.primaryVelocity ?? 0;
        if (v < -320) {
          HapticFeedback.selectionClick();
          appState.nextInQueue();
        } else if (v > 320) {
          HapticFeedback.selectionClick();
          appState.previousInQueue();
        }
      },
      child: GemaBouncyTap(
        pressedScale: 0.985,
        enableHaptic: true,
        onTap: onOpenFullPlayer,
        child: Container(
          margin: EdgeInsets.symmetric(horizontal: side),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(24),
            boxShadow: [
              BoxShadow(
                color: GemaColors.shadow,
                blurRadius: 18,
                offset: const Offset(0, 6),
              ),
            ],
          ),
          child: GemaGlassSurface(
            borderRadius: 24,
            blurSigma: 26,
            borderOpacity: 0.16,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(9, 8, 6, 7),
                  child: Row(
                    children: [
                      AnimatedSwitcher(
                        duration: const Duration(milliseconds: 320),
                        switchInCurve: Curves.easeOutCubic,
                        transitionBuilder: (child, anim) => FadeTransition(
                          opacity: anim,
                          child: ScaleTransition(
                            scale: Tween<double>(begin: 0.9, end: 1).animate(anim),
                            child: child,
                          ),
                        ),
                        child: AnimatedScale(
                          key: ValueKey<String>(track.id),
                          scale: isPlaying ? 1.0 : 0.92,
                          duration: const Duration(milliseconds: 380),
                          curve: Curves.easeOutBack,
                          child: GemaArtwork(
                            url: track.artworkUrl,
                            seed: track.id,
                            width: 46,
                            height: 46,
                            borderRadius: 13,
                          ),
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: AnimatedSwitcher(
                          duration: const Duration(milliseconds: 260),
                          child: Column(
                            key: ValueKey<String>('t-${track.id}'),
                            crossAxisAlignment: CrossAxisAlignment.start,
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Text(
                                track.title,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  fontSize: 14.5,
                                  fontWeight: FontWeight.w700,
                                  color: GemaColors.fg,
                                  letterSpacing: -0.2,
                                ),
                              ),
                              const SizedBox(height: 1),
                              Text(
                                track.artist,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  fontSize: 12.2,
                                  color: GemaColors.fgAt(0.58),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      _MiniIconButton(
                        onTap: () {
                          HapticFeedback.lightImpact();
                          appState.player.togglePlayPause();
                        },
                        child: busy
                            ? SizedBox(
                                width: 22,
                                height: 22,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2.2,
                                  color: GemaColors.fg,
                                ),
                              )
                            : AnimatedSwitcher(
                                duration: const Duration(milliseconds: 200),
                                transitionBuilder: (c, a) => ScaleTransition(
                                  scale: a,
                                  child: FadeTransition(opacity: a, child: c),
                                ),
                                child: Icon(
                                  isPlaying
                                      ? Icons.pause_rounded
                                      : Icons.play_arrow_rounded,
                                  key: ValueKey<bool>(isPlaying),
                                  color: GemaColors.fg,
                                  size: 30,
                                ),
                              ),
                      ),
                      _MiniIconButton(
                        onTap: () {
                          HapticFeedback.lightImpact();
                          appState.nextInQueue();
                        },
                        child: Icon(
                          Icons.skip_next_rounded,
                          color: GemaColors.fgAt(0.85),
                          size: 27,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _MiniIconButton extends StatelessWidget {
  final VoidCallback onTap;
  final Widget child;

  const _MiniIconButton({required this.onTap, required this.child});

  @override
  Widget build(BuildContext context) {
    return GemaBouncyTap(
      pressedScale: 0.86,
      onTap: onTap,
      child: SizedBox(width: 44, height: 44, child: Center(child: child)),
    );
  }
}

/// Dock kapsul 5 tab liquid glass dengan indikator geser yang halus.
class GemaBottomGlassDock extends StatelessWidget {
  final int currentIndex;
  final ValueChanged<int> onSelectTab;

  const GemaBottomGlassDock({
    super.key,
    required this.currentIndex,
    required this.onSelectTab,
  });

  static const List<({String label, IconData icon})> _items = [
    (label: 'Beranda', icon: Icons.home_rounded),
    (label: 'Baru', icon: Icons.grid_view_rounded),
    (label: 'Radio', icon: Icons.sensors_rounded),
    (label: 'Pustaka', icon: Icons.library_music_rounded),
    (label: 'Cari', icon: Icons.search_rounded),
  ];

  @override
  Widget build(BuildContext context) {
    final width = MediaQuery.sizeOf(context).width;
    final compact = width < 340;
    final n = _items.length;

    return Container(
      margin: GemaLayout.dockMargin(width),
      height: compact ? 58 : 64,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(999),
        boxShadow: [
          BoxShadow(
            color: GemaColors.shadow,
            blurRadius: 20,
            offset: const Offset(0, 6),
          ),
        ],
      ),
      child: GemaGlassSurface(
        borderRadius: 999,
        blurSigma: 28,
        borderOpacity: 0.18,
        padding: const EdgeInsets.all(5),
        child: Stack(
          children: [
            AnimatedAlign(
              duration: const Duration(milliseconds: 380),
              curve: Curves.easeOutCubic,
              alignment: Alignment(-1 + 2 * currentIndex / (n - 1), 0),
              child: FractionallySizedBox(
                widthFactor: 1 / n,
                heightFactor: 1,
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    color: GemaColors.fgAt(GemaColors.isDark ? 0.14 : 0.08),
                    borderRadius: BorderRadius.circular(999),
                  ),
                ),
              ),
            ),
            Row(
              children: [
                for (var i = 0; i < n; i++)
                  Expanded(
                    child: GemaBouncyTap(
                      pressedScale: 0.92,
                      onTap: () {
                        if (i != currentIndex) HapticFeedback.selectionClick();
                        onSelectTab(i);
                      },
                      child: _DockItem(
                        icon: _items[i].icon,
                        label: _items[i].label,
                        active: currentIndex == i,
                        compact: compact,
                      ),
                    ),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _DockItem extends StatelessWidget {
  final IconData icon;
  final String label;
  final bool active;
  final bool compact;

  const _DockItem({
    required this.icon,
    required this.label,
    required this.active,
    required this.compact,
  });

  @override
  Widget build(BuildContext context) {
    final color = active ? GemaColors.accent : GemaColors.fgAt(0.62);
    return TweenAnimationBuilder<Color?>(
      tween: ColorTween(end: color),
      duration: const Duration(milliseconds: 260),
      builder: (context, c, _) {
        return Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            AnimatedScale(
              scale: active ? 1.1 : 1.0,
              duration: const Duration(milliseconds: 320),
              curve: Curves.easeOutBack,
              child: Icon(icon, size: compact ? 20 : 22, color: c),
            ),
            const SizedBox(height: 2),
            Text(
              label,
              maxLines: 1,
              style: TextStyle(
                fontSize: compact ? 9.5 : 10.5,
                fontWeight: FontWeight.w700,
                letterSpacing: -0.1,
                color: c,
              ),
            ),
          ],
        );
      },
    );
  }
}
