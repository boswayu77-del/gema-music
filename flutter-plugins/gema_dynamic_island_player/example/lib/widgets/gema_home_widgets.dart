import 'dart:ui';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:gema_dynamic_island_player/gema_dynamic_island_player.dart';
import '../data/gema_artwork_url.dart';
import '../data/gema_catalog_service.dart';
import '../state/gema_app_state.dart';
import '../theme/gema_theme.dart';

/// Shows the Apple Music Liquid Glass Track Action Sheet.
void showGemaTrackActionSheet({
  required BuildContext context,
  required GemaAppState appState,
  required GemaTrack track,
  required VoidCallback onOpenLyrics,
}) {
  HapticFeedback.lightImpact();
  showModalBottomSheet<void>(
    context: context,
    backgroundColor: Colors.transparent,
    builder: (ctx) {
      final isFav = appState.isFavorite(track.id);
      return SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
          child: GemaGlassSurface(
            borderRadius: 28,
            blurSigma: 24,
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 12),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Row(
                  children: [
                    GemaArtwork(
                      url: track.artworkUrl,
                      seed: track.id,
                      width: 52,
                      height: 52,
                      borderRadius: 12,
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
                            style: TextStyle(
                              fontSize: 15.5,
                              fontWeight: FontWeight.w700,
                              color: GemaColors.fg,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            track.artist,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 13,
                              color: gemaAlpha(GemaColors.fg, 0.6),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 14),
                Divider(height: 1, color: gemaAlpha(GemaColors.fg, 0.08)),
                _SheetActionRow(
                  icon: Icons.play_arrow_rounded,
                  label: 'Putar Sekarang',
                  onTap: () {
                    Navigator.pop(ctx);
                    appState.playTrack(track);
                  },
                ),
                _SheetActionRow(
                  icon: isFav ? Icons.favorite_rounded : Icons.favorite_border_rounded,
                  iconColor: isFav ? GemaColors.accent : GemaColors.fg,
                  label: isFav ? 'Hapus dari Favorit' : 'Tambahkan ke Favorit',
                  onTap: () {
                    appState.toggleFavorite(track);
                    Navigator.pop(ctx);
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: Text(
                          isFav ? 'Dihapus dari Favorit' : 'Ditambahkan ke Favorit',
                        ),
                        behavior: SnackBarBehavior.floating,
                        duration: const Duration(milliseconds: 1400),
                      ),
                    );
                  },
                ),
                _SheetActionRow(
                  icon: Icons.lyrics_rounded,
                  label: 'Lihat Lirik Tersinkronisasi',
                  onTap: () {
                    Navigator.pop(ctx);
                    if (appState.player.currentTrack?.id != track.id) {
                      appState.playTrack(track);
                    }
                    onOpenLyrics();
                  },
                ),
                _SheetActionRow(
                  icon: Icons.playlist_add_rounded,
                  label: 'Simpan ke Playlist',
                  onTap: () {
                    Navigator.pop(ctx);
                    if (appState.playlists.isEmpty) {
                      appState.createPlaylist(
                        'Favorit Pilihan',
                        description: 'Koleksi lagu pilihan di GemaMusic',
                        initialTracks: [track],
                      );
                    } else {
                      appState.addTrackToPlaylist(appState.playlists.first.id, track);
                    }
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        content: Text('Disimpan ke Playlist'),
                        behavior: SnackBarBehavior.floating,
                        duration: Duration(milliseconds: 1400),
                      ),
                    );
                  },
                ),
              ],
            ),
          ),
        ),
      );
    },
  );
}

class _SheetActionRow extends StatelessWidget {
  final IconData icon;
  final String label;
  final Color? iconColor;
  final VoidCallback onTap;

  const _SheetActionRow({
    required this.icon,
    required this.label,
    required this.onTap,
    this.iconColor,
  });

  @override
  Widget build(BuildContext context) {
    return ListTile(
      dense: true,
      contentPadding: const EdgeInsets.symmetric(horizontal: 4, vertical: 2),
      leading: Icon(icon, color: iconColor ?? GemaColors.fg, size: 22),
      title: Text(
        label,
        style: TextStyle(
          fontSize: 14.5,
          fontWeight: FontWeight.w600,
          color: GemaColors.fg,
        ),
      ),
      onTap: onTap,
    );
  }
}

/// Apple Music horizontal shelf header with bold title + subtle `>` chevron.
class GemaShelfHeader extends StatelessWidget {
  final String title;
  final VoidCallback? onTap;

  const GemaShelfHeader({
    super.key,
    required this.title,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 18),
      child: GestureDetector(
        onTap: onTap,
        behavior: HitTestBehavior.opaque,
        child: Row(
          children: [
            Flexible(
              child: Text(
                title,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 21,
                  fontWeight: FontWeight.w800,
                  letterSpacing: -0.5,
                  color: GemaColors.fg,
                ),
              ),
            ),
            if (onTap != null) ...[
              const SizedBox(width: 4),
              Icon(
                Icons.chevron_right_rounded,
                size: 24,
                color: gemaAlpha(GemaColors.fg, 0.45),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

/// Editorial Showcase Hero Carousel matching `HomeView.tsx` 1:1.
class GemaHeroCarousel extends StatelessWidget {
  final List<GemaTrack> tracks;
  final List<GemaTrack> queueContext;
  final GemaAppState appState;
  final VoidCallback onOpenLyrics;

  const GemaHeroCarousel({
    super.key,
    required this.tracks,
    required this.queueContext,
    required this.appState,
    required this.onOpenLyrics,
  });

  static const List<String> _kickers = [
    'SOROTAN UTAMA',
    'SINGLE PILIHAN',
    'TREN GLOBAL',
    'REKOMENDASI EDITOR',
  ];

  static const List<List<Color>> _accents = [
    [Color(0xFF9F1239), Color(0xFF1F1228)],
    [Color(0xFF3730A3), Color(0xFF131325)],
    [Color(0xFF0E7490), Color(0xFF0F172A)],
    [Color(0xFFB45309), Color(0xFF23140A)],
  ];

  @override
  Widget build(BuildContext context) {
    final cardWidth = (MediaQuery.sizeOf(context).width * 0.85).clamp(290.0, 420.0);
    return SizedBox(
      height: 338,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        physics: kGemaPhysics,
        padding: const EdgeInsets.symmetric(horizontal: 18),
        itemCount: tracks.length,
        separatorBuilder: (_, __) => const SizedBox(width: 14),
        itemBuilder: (context, idx) {
          final track = tracks[idx];
          final active = appState.player.currentTrack?.id == track.id;
          final playing = active && appState.player.isPlaying;
          final colors = _accents[idx % _accents.length];
          final hd = gemaHdImageUrl(track.artworkUrl, size: 800);

          return SizedBox(
            width: cardWidth,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  _kickers[idx % _kickers.length],
                  style: const TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w800,
                    letterSpacing: 0.4,
                    color: GemaColors.accent,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  track.title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 19,
                    fontWeight: FontWeight.w800,
                    letterSpacing: -0.4,
                    color: Colors.white,
                  ),
                ),
                Text(
                  track.artist,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 13.5,
                    color: gemaAlpha(Colors.white, 0.58),
                  ),
                ),
                const SizedBox(height: 10),
                Expanded(
                  child: GemaBouncyTap(
                    pressedScale: 0.98,
                    enableHaptic: true,
                    onTap: () => appState.playTrack(
                      track,
                      contextQueue: queueContext.isNotEmpty ? queueContext : tracks,
                    ),
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(24),
                      child: Stack(
                        fit: StackFit.expand,
                        children: [
                          // Foto HD penuh (tanpa video, tanpa blur) -> tajam & ringan.
                          DecoratedBox(
                            decoration: BoxDecoration(
                              gradient: LinearGradient(
                                begin: Alignment.topLeft,
                                end: Alignment.bottomRight,
                                colors: colors,
                              ),
                            ),
                          ),
                          GemaArtwork(
                            url: track.artworkUrl,
                            seed: track.id,
                            borderRadius: 0,
                          ),
                          if (hd.isNotEmpty)
                            Image(
                              image: gemaImageProvider(hd, cacheWidth: 900),
                              fit: BoxFit.cover,
                              filterQuality: FilterQuality.medium,
                              gaplessPlayback: true,
                              frameBuilder: (context, child, frame, sync) => AnimatedOpacity(
                                opacity: (frame != null || sync) ? 1 : 0,
                                duration: const Duration(milliseconds: 300),
                                curve: Curves.easeOut,
                                child: child,
                              ),
                              errorBuilder: (_, __, ___) => const SizedBox.shrink(),
                            ),
                          DecoratedBox(
                            decoration: BoxDecoration(
                              gradient: LinearGradient(
                                begin: Alignment.topCenter,
                                end: Alignment.bottomCenter,
                                stops: const [0.0, 0.5, 1.0],
                                colors: [
                                  gemaAlpha(Colors.black, 0.0),
                                  gemaAlpha(Colors.black, 0.22),
                                  gemaAlpha(Colors.black, 0.82),
                                ],
                              ),
                              border: Border.all(
                                color: gemaAlpha(Colors.white, 0.16),
                                width: 1,
                              ),
                              borderRadius: BorderRadius.circular(24),
                            ),
                          ),
                          Padding(
                            padding: const EdgeInsets.all(16),
                            child: Column(
                              mainAxisAlignment: MainAxisAlignment.end,
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  idx == 0
                                      ? 'Putar audio jernih dengan lirik tersinkronisasi dari ${track.artist}.'
                                      : 'Pilihan terbaik yang sedang ramai diputar hari ini di GemaMusic.',
                                  maxLines: 2,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                    fontSize: 12.5,
                                    height: 1.35,
                                    fontWeight: FontWeight.w500,
                                    color: gemaAlpha(Colors.white, 0.9),
                                  ),
                                ),
                                const SizedBox(height: 10),
                                Row(
                                  children: [
                                    GemaBouncyTap(
                                      enableHaptic: true,
                                      onTap: () => appState.playTrack(
                                        track,
                                        contextQueue:
                                            queueContext.isNotEmpty ? queueContext : tracks,
                                      ),
                                      child: Container(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 16,
                                          vertical: 9,
                                        ),
                                        decoration: BoxDecoration(
                                          color: Colors.white,
                                          borderRadius: BorderRadius.circular(999),
                                        ),
                                        child: Row(
                                          mainAxisSize: MainAxisSize.min,
                                          children: [
                                            Icon(
                                              playing
                                                  ? Icons.pause_rounded
                                                  : Icons.play_arrow_rounded,
                                              size: 17,
                                              color: Colors.black,
                                            ),
                                            const SizedBox(width: 4),
                                            Text(
                                              playing ? 'Jeda' : 'Putar',
                                              style: const TextStyle(
                                                fontSize: 13,
                                                fontWeight: FontWeight.w800,
                                                color: Colors.black,
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                    ),
                                    const SizedBox(width: 8),
                                    GemaBouncyTap(
                                      enableHaptic: true,
                                      onTap: () {
                                        if (!active) {
                                          appState.playTrack(
                                            track,
                                            contextQueue: queueContext.isNotEmpty
                                                ? queueContext
                                                : tracks,
                                          );
                                        }
                                        onOpenLyrics();
                                      },
                                      child: Container(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 13,
                                          vertical: 9,
                                        ),
                                        decoration: BoxDecoration(
                                          color: gemaAlpha(Colors.black, 0.42),
                                          borderRadius: BorderRadius.circular(999),
                                          border: Border.all(
                                            color: gemaAlpha(Colors.white, 0.22),
                                          ),
                                        ),
                                        child: const Row(
                                          mainAxisSize: MainAxisSize.min,
                                          children: [
                                            Icon(
                                              Icons.lyrics_rounded,
                                              size: 14,
                                              color: Colors.white,
                                            ),
                                            SizedBox(width: 5),
                                            Text(
                                              'Lirik',
                                              style: TextStyle(
                                                fontSize: 12.5,
                                                fontWeight: FontWeight.w700,
                                                color: Colors.white,
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}

/// Apple Music 4-row horizontal swipeable track columns (matches `FourRowTrackColumn`).
class GemaFourRowTrackShelf extends StatelessWidget {
  final List<GemaTrack> tracks;
  final GemaAppState appState;
  final VoidCallback onOpenLyrics;

  const GemaFourRowTrackShelf({
    super.key,
    required this.tracks,
    required this.appState,
    required this.onOpenLyrics,
  });

  @override
  Widget build(BuildContext context) {
    final columns = <List<GemaTrack>>[];
    for (var i = 0; i < tracks.length; i += 4) {
      columns.add(tracks.sublist(i, (i + 4).clamp(0, tracks.length)));
    }
    final colWidth = (MediaQuery.sizeOf(context).width * 0.84).clamp(285.0, 360.0);

    return SizedBox(
      height: 274,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        physics: kGemaPhysics,
        padding: const EdgeInsets.symmetric(horizontal: 18),
        itemCount: columns.length,
        separatorBuilder: (_, __) => const SizedBox(width: 14),
        itemBuilder: (context, colIdx) {
          final col = columns[colIdx];
          return SizedBox(
            width: colWidth,
            child: Column(
              children: [
                for (var row = 0; row < col.length; row++) ...[
                  _CompactTrackRow(
                    track: col[row],
                    queueContext: tracks,
                    appState: appState,
                    onOpenLyrics: onOpenLyrics,
                  ),
                  if (row < col.length - 1)
                    Padding(
                      padding: const EdgeInsets.only(left: 64),
                      child: Divider(
                        height: 1,
                        color: gemaAlpha(GemaColors.fg, 0.08),
                      ),
                    ),
                ],
              ],
            ),
          );
        },
      ),
    );
  }
}

class _CompactTrackRow extends StatelessWidget {
  final GemaTrack track;
  final List<GemaTrack> queueContext;
  final GemaAppState appState;
  final VoidCallback onOpenLyrics;

  const _CompactTrackRow({
    required this.track,
    required this.queueContext,
    required this.appState,
    required this.onOpenLyrics,
  });

  @override
  Widget build(BuildContext context) {
    final active = appState.player.currentTrack?.id == track.id;
    final playing = active && appState.player.isPlaying;

    return SizedBox(
      height: 67,
      child: Row(
        children: [
          Expanded(
            child: GemaBouncyTap(
              pressedScale: 0.98,
              enableHaptic: true,
              onTap: () => appState.playTrack(track, contextQueue: queueContext),
              child: Row(
                children: [
                  Stack(
                    alignment: Alignment.center,
                    children: [
                      GemaArtwork(
                        url: track.artworkUrl,
                        seed: track.id,
                        width: 52,
                        height: 52,
                        borderRadius: 11,
                      ),
                      if (active)
                        Container(
                          width: 52,
                          height: 52,
                          decoration: BoxDecoration(
                            color: gemaAlpha(Colors.black, 0.48),
                            borderRadius: BorderRadius.circular(11),
                          ),
                          child: Icon(
                            playing
                                ? Icons.graphic_eq_rounded
                                : Icons.play_arrow_rounded,
                            color: GemaColors.accent,
                            size: 24,
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          track.title,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 14.5,
                            fontWeight: FontWeight.w600,
                            color: active ? GemaColors.accent : GemaColors.fg,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          track.artist,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 12.5,
                            color: gemaAlpha(GemaColors.fg, 0.55),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
          IconButton(
            onPressed: () => showGemaTrackActionSheet(
              context: context,
              appState: appState,
              track: track,
              onOpenLyrics: onOpenLyrics,
            ),
            icon: Icon(
              Icons.more_vert_rounded,
              size: 19,
              color: gemaAlpha(GemaColors.fg, 0.45),
            ),
          ),
        ],
      ),
    );
  }
}

/// Authentic Apple Music Top 100 Harian 4x4 Luminous Mosaic Card.
class GemaMosaicChartCard extends StatelessWidget {
  final GemaChartCollection chart;
  final VoidCallback onTap;

  const GemaMosaicChartCard({
    super.key,
    required this.chart,
    required this.onTap,
  });

  static const List<List<double>> _tileOpacities = [
    [0.85, 0.95, 0.72, 0.9],
    [0.62, 0.88, 0.96, 0.78],
    [0.48, 0.74, 0.92, 0.86],
    [0.7, 0.9, 0.82, 0.98],
  ];

  @override
  Widget build(BuildContext context) {
    return GemaBouncyTap(
      enableHaptic: true,
      onTap: onTap,
      child: SizedBox(
        width: 170,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(20),
              child: Container(
                width: 170,
                height: 170,
                decoration: BoxDecoration(
                  color: const Color(0xFFF6F6F8),
                  border: Border.all(color: gemaAlpha(Colors.white, 0.18)),
                ),
                child: Column(
                  children: [
                    Padding(
                      padding: const EdgeInsets.fromLTRB(12, 10, 12, 8),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              const Text(
                                'Top 100',
                                style: TextStyle(
                                  fontSize: 13.5,
                                  fontWeight: FontWeight.w900,
                                  letterSpacing: -0.4,
                                  color: Color(0xFF111116),
                                ),
                              ),
                              Text(
                                'Gema',
                                style: TextStyle(
                                  fontSize: 10.5,
                                  fontWeight: FontWeight.w800,
                                  color: chart.palette.first,
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 1),
                          Text(
                            chart.region,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: Color(0xFF26262E),
                            ),
                          ),
                        ],
                      ),
                    ),
                    Expanded(
                      child: Padding(
                        padding: const EdgeInsets.fromLTRB(10, 0, 10, 10),
                        child: ClipRRect(
                          borderRadius: BorderRadius.circular(10),
                          child: Column(
                            children: [
                              for (var r = 0; r < 4; r++)
                                Expanded(
                                  child: Row(
                                    children: [
                                      for (var c = 0; c < 4; c++)
                                        Expanded(
                                          child: Container(
                                            color: gemaAlpha(
                                              chart.palette[(r + c) % chart.palette.length],
                                              _tileOpacities[r][c],
                                            ),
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
                  ],
                ),
              ),
            ),
            const SizedBox(height: 7),
            Text(
              chart.title,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontSize: 13.5,
                fontWeight: FontWeight.w700,
                color: Colors.white,
              ),
            ),
            Text(
              chart.subtitle,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 11.5,
                color: gemaAlpha(Colors.white, 0.5),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Authentic Apple Music Top 25 City Chart Card.
class GemaCityChartCard extends StatelessWidget {
  final GemaChartCollection chart;
  final VoidCallback onTap;

  const GemaCityChartCard({
    super.key,
    required this.chart,
    required this.onTap,
  });

  static const List<double> _skyline = [0.35, 0.62, 0.45, 0.85, 0.55, 0.72, 0.4];

  @override
  Widget build(BuildContext context) {
    return GemaBouncyTap(
      enableHaptic: true,
      onTap: onTap,
      child: SizedBox(
        width: 170,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(20),
              child: Container(
                width: 170,
                height: 170,
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                    colors: [chart.palette[0], chart.palette[1], chart.palette[3]],
                  ),
                  border: Border.all(color: gemaAlpha(Colors.white, 0.16)),
                ),
                child: Stack(
                  children: [
                    Positioned(
                      left: 10,
                      right: 10,
                      bottom: 0,
                      height: 74,
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          for (final h in _skyline)
                            Expanded(
                              child: Padding(
                                padding: const EdgeInsets.symmetric(horizontal: 2),
                                child: FractionallySizedBox(
                                  heightFactor: h,
                                  child: Container(
                                    decoration: BoxDecoration(
                                      color: gemaAlpha(Colors.white, 0.16),
                                      borderRadius: const BorderRadius.vertical(
                                        top: Radius.circular(4),
                                      ),
                                    ),
                                  ),
                                ),
                              ),
                            ),
                        ],
                      ),
                    ),
                    Padding(
                      padding: const EdgeInsets.all(13),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 8,
                                  vertical: 3,
                                ),
                                decoration: BoxDecoration(
                                  color: gemaAlpha(Colors.black, 0.28),
                                  borderRadius: BorderRadius.circular(999),
                                ),
                                child: const Text(
                                  'Top 25',
                                  style: TextStyle(
                                    fontSize: 10.5,
                                    fontWeight: FontWeight.w800,
                                    color: Colors.white,
                                  ),
                                ),
                              ),
                              Text(
                                'Gema',
                                style: TextStyle(
                                  fontSize: 10.5,
                                  fontWeight: FontWeight.w800,
                                  color: gemaAlpha(Colors.white, 0.8),
                                ),
                              ),
                            ],
                          ),
                          const Spacer(),
                          Text(
                            chart.region,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 22,
                              fontWeight: FontWeight.w900,
                              letterSpacing: -0.6,
                              color: Colors.white,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 7),
            Text(
              chart.title,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontSize: 13.5,
                fontWeight: FontWeight.w700,
                color: Colors.white,
              ),
            ),
            Text(
              chart.subtitle,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 11.5,
                color: gemaAlpha(Colors.white, 0.5),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Editorial Curated Playlist Card matching `Daftar Putar Diperbarui`.
class GemaCuratedPlaylistCard extends StatelessWidget {
  final GemaChartCollection item;
  final String? artworkUrl;
  final VoidCallback onTap;

  const GemaCuratedPlaylistCard({
    super.key,
    required this.item,
    required this.artworkUrl,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GemaBouncyTap(
      enableHaptic: true,
      onTap: onTap,
      child: SizedBox(
        width: 170,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(20),
              child: Container(
                width: 170,
                height: 170,
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                    colors: [item.palette[0], item.palette[2]],
                  ),
                ),
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    if (artworkUrl != null)
                      Opacity(
                        opacity: 0.34,
                        child: Image(
                          image: gemaImageProvider(artworkUrl!, cacheWidth: 360),
                          fit: BoxFit.cover,
                          errorBuilder: (_, __, ___) => const SizedBox.shrink(),
                        ),
                      ),
                    DecoratedBox(
                      decoration: BoxDecoration(
                        gradient: LinearGradient(
                          begin: Alignment.topCenter,
                          end: Alignment.bottomCenter,
                          colors: [
                            gemaAlpha(Colors.black, 0.08),
                            gemaAlpha(Colors.black, 0.65),
                          ],
                        ),
                      ),
                    ),
                    Padding(
                      padding: const EdgeInsets.all(13),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Text(
                                item.badge,
                                style: const TextStyle(
                                  fontSize: 10.5,
                                  fontWeight: FontWeight.w900,
                                  letterSpacing: 0.7,
                                  color: Colors.white,
                                ),
                              ),
                              Text(
                                'Gema',
                                style: TextStyle(
                                  fontSize: 10.5,
                                  fontWeight: FontWeight.w800,
                                  color: gemaAlpha(Colors.white, 0.8),
                                ),
                              ),
                            ],
                          ),
                          const Spacer(),
                          Text(
                            item.title,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 16.5,
                              fontWeight: FontWeight.w800,
                              height: 1.15,
                              letterSpacing: -0.3,
                              color: Colors.white,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 7),
            Text(
              item.title,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontSize: 13.5,
                fontWeight: FontWeight.w700,
                color: Colors.white,
              ),
            ),
            Text(
              item.subtitle,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 11.5,
                color: gemaAlpha(Colors.white, 0.5),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
