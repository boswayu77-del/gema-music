import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:gema_dynamic_island_player/gema_dynamic_island_player.dart';
import '../data/gema_catalog_service.dart';
import '../state/gema_app_state.dart';
import '../theme/gema_theme.dart';
import '../widgets/gema_home_widgets.dart';
import 'explore_radio_library_search_screens.dart' show GemaTrackTile;

/// 1:1 Flutter mirror of GemaMusic's Apple Music Liquid Glass HomeView.tsx.
class HomeScreen extends StatelessWidget {
  final GemaAppState appState;
  final ValueChanged<GemaChartCollection> onOpenChart;
  final ValueChanged<int> onSwitchTab;
  final ValueChanged<String> onSearchArtist;
  final VoidCallback onOpenLyrics;
  final VoidCallback onOpenReplay;
  final VoidCallback onOpenSettings;

  const HomeScreen({
    super.key,
    required this.appState,
    required this.onOpenChart,
    required this.onSwitchTab,
    required this.onSearchArtist,
    required this.onOpenLyrics,
    required this.onOpenReplay,
    required this.onOpenSettings,
  });

  @override
  Widget build(BuildContext context) {
    final feed = appState.homeFeed;
    final hasTrack = appState.player.currentTrack != null;
    final bottomPadding = hasTrack ? 176.0 : 108.0;

    return RefreshIndicator(
      color: GemaColors.accent,
      backgroundColor: GemaColors.surfaceElevated,
      onRefresh: () => appState.loadHome(forceRefresh: true),
      child: CustomScrollView(
        physics: kGemaPhysics,
        slivers: [
          // Top spacing for status bar
          SliverToBoxAdapter(
            child: SafeArea(
              bottom: false,
              child: Padding(
                padding: EdgeInsets.fromLTRB(
                  18,
                  14,
                  18,
                  14,
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        'Beranda',
                        style: TextStyle(
                          fontSize: 33,
                          fontWeight: FontWeight.w800,
                          letterSpacing: -0.9,
                          color: GemaColors.fg,
                        ),
                      ),
                    ),
                    _HeaderGlassButton(
                      icon: Icons.bar_chart_rounded,
                      tooltip: 'Replay Statistik',
                      onTap: onOpenReplay,
                    ),
                    const SizedBox(width: 10),
                    _HeaderGlassButton(
                      icon: Icons.person_rounded,
                      tooltip: 'Akun & Pengaturan',
                      onTap: onOpenSettings,
                    ),
                  ],
                ),
              ),
            ),
          ),

          // Tidak ada koneksi / feed kosong: tampilkan lagu offline agar aplikasi tetap berguna.
          if (!appState.loadingHome &&
              (feed == null ||
                  (feed.bestNewTracks.isEmpty && feed.trendingTracks.isEmpty && feed.heroTracks.isEmpty)))
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(18, 0, 18, 8),
                child: Row(
                  children: [
                    Icon(Icons.cloud_off_rounded, size: 20, color: GemaColors.accent),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text(
                        appState.offline.count > 0
                            ? 'Tidak ada koneksi. Putar lagu offline kamu di bawah, atau tarik untuk coba lagi.'
                            : 'Tidak ada koneksi. Tarik layar ke bawah untuk coba lagi. Lagu yang sudah didengar penuh akan tersedia offline.',
                        style: TextStyle(
                          fontSize: 13,
                          height: 1.35,
                          color: gemaAlpha(GemaColors.fg, 0.66),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          if (appState.offline.count > 0 &&
              (feed == null || feed.bestNewTracks.isEmpty) &&
              !appState.loadingHome)
            SliverList.builder(
              itemCount: appState.offline.count,
              itemBuilder: (context, idx) => GemaTrackTile(
                track: appState.offline.tracks[idx],
                queueContext: appState.offline.tracks,
                appState: appState,
                onOpenLyrics: onOpenLyrics,
              ),
            ),

          if (appState.loadingHome && feed == null)
            const SliverToBoxAdapter(child: _HomeSkeletonLoader())
          else ...[
            // 1. Editorial Hero Showcase Carousel
            if (feed != null && feed.heroTracks.isNotEmpty) ...[
              SliverToBoxAdapter(
                child: GemaHeroCarousel(
                  tracks: feed.heroTracks,
                  queueContext: feed.bestNewTracks,
                  appState: appState,
                  onOpenLyrics: onOpenLyrics,
                ),
              ),
              const SliverToBoxAdapter(child: SizedBox(height: 28)),
            ],

            // 2. Lagu Baru Terbaik > (4-row Apple Music swipeable columns)
            if (feed != null && feed.bestNewTracks.isNotEmpty) ...[
              SliverToBoxAdapter(
                child: GemaShelfHeader(
                  title: 'Lagu Baru Terbaik',
                  onTap: () => onSwitchTab(1),
                ),
              ),
              const SliverToBoxAdapter(child: SizedBox(height: 12)),
              SliverToBoxAdapter(
                child: GemaFourRowTrackShelf(
                  tracks: feed.bestNewTracks,
                  appState: appState,
                  onOpenLyrics: onOpenLyrics,
                ),
              ),
              const SliverToBoxAdapter(child: SizedBox(height: 28)),
            ],

            // 3. Tambahkan Hit Viral Ini > (4-row Apple Music swipeable columns)
            if (feed != null && feed.viralIndoTracks.isNotEmpty) ...[
              SliverToBoxAdapter(
                child: GemaShelfHeader(
                  title: 'Tambahkan Hit Viral Ini',
                  onTap: () => onOpenChart(GemaEditorialData.dailyTop100.first),
                ),
              ),
              const SliverToBoxAdapter(child: SizedBox(height: 12)),
              SliverToBoxAdapter(
                child: GemaFourRowTrackShelf(
                  tracks: feed.viralIndoTracks,
                  appState: appState,
                  onOpenLyrics: onOpenLyrics,
                ),
              ),
              const SliverToBoxAdapter(child: SizedBox(height: 28)),
            ],

            // 4. Daftar Putar Diperbarui >
            SliverToBoxAdapter(
              child: GemaShelfHeader(
                title: 'Daftar Putar Diperbarui',
                onTap: () => onOpenChart(GemaEditorialData.curatedPlaylists.first),
              ),
            ),
            const SliverToBoxAdapter(child: SizedBox(height: 12)),
            SliverToBoxAdapter(
              child: SizedBox(
                height: 222,
                child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  physics: kGemaPhysics,
                  padding: const EdgeInsets.symmetric(horizontal: 18),
                  itemCount: GemaEditorialData.curatedPlaylists.length,
                  separatorBuilder: (_, __) => const SizedBox(width: 14),
                  itemBuilder: (context, idx) {
                    final item = GemaEditorialData.curatedPlaylists[idx];
                    final art = (feed != null && feed.viralIndoTracks.length > idx)
                        ? feed.viralIndoTracks[idx].artworkUrl
                        : null;
                    return GemaCuratedPlaylistCard(
                      item: item,
                      artworkUrl: art,
                      onTap: () => onOpenChart(item),
                    );
                  },
                ),
              ),
            ),
            const SliverToBoxAdapter(child: SizedBox(height: 28)),

            // 5. Top 100 Harian > (4x4 Luminous Mosaic Cards)
            SliverToBoxAdapter(
              child: GemaShelfHeader(
                title: 'Top 100 Harian',
                onTap: () => onOpenChart(GemaEditorialData.dailyTop100.first),
              ),
            ),
            const SliverToBoxAdapter(child: SizedBox(height: 12)),
            SliverToBoxAdapter(
              child: SizedBox(
                height: 222,
                child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  physics: kGemaPhysics,
                  padding: const EdgeInsets.symmetric(horizontal: 18),
                  itemCount: GemaEditorialData.dailyTop100.length,
                  separatorBuilder: (_, __) => const SizedBox(width: 14),
                  itemBuilder: (context, idx) {
                    final chart = GemaEditorialData.dailyTop100[idx];
                    return GemaMosaicChartCard(
                      chart: chart,
                      onTap: () => onOpenChart(chart),
                    );
                  },
                ),
              ),
            ),
            const SliverToBoxAdapter(child: SizedBox(height: 28)),

            // 6. Tangga Lagu Kota > (Top 25 City Cards)
            SliverToBoxAdapter(
              child: GemaShelfHeader(
                title: 'Tangga Lagu Kota',
                onTap: () => onOpenChart(GemaEditorialData.cityTop25.first),
              ),
            ),
            const SliverToBoxAdapter(child: SizedBox(height: 12)),
            SliverToBoxAdapter(
              child: SizedBox(
                height: 222,
                child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  physics: kGemaPhysics,
                  padding: const EdgeInsets.symmetric(horizontal: 18),
                  itemCount: GemaEditorialData.cityTop25.length,
                  separatorBuilder: (_, __) => const SizedBox(width: 14),
                  itemBuilder: (context, idx) {
                    final chart = GemaEditorialData.cityTop25[idx];
                    return GemaCityChartCard(
                      chart: chart,
                      onTap: () => onOpenChart(chart),
                    );
                  },
                ),
              ),
            ),
            const SliverToBoxAdapter(child: SizedBox(height: 28)),

            // 7. Sedang Tren > (Square Album Art Shelf)
            if (feed != null && feed.trendingTracks.isNotEmpty) ...[
              SliverToBoxAdapter(
                child: GemaShelfHeader(
                  title: 'Sedang Tren',
                  onTap: () => onOpenChart(GemaEditorialData.dailyTop100[1]),
                ),
              ),
              const SliverToBoxAdapter(child: SizedBox(height: 12)),
              SliverToBoxAdapter(
                child: _SquareTrackShelf(
                  tracks: feed.trendingTracks,
                  appState: appState,
                  onOpenLyrics: onOpenLyrics,
                ),
              ),
              const SliverToBoxAdapter(child: SizedBox(height: 28)),
            ],

            // 8. Musik Indonesia > (Square Album Art Shelf)
            if (feed != null && feed.indonesianHits.isNotEmpty) ...[
              SliverToBoxAdapter(
                child: GemaShelfHeader(
                  title: 'Musik Indonesia',
                  onTap: () => onOpenChart(GemaEditorialData.dailyTop100.first),
                ),
              ),
              const SliverToBoxAdapter(child: SizedBox(height: 12)),
              SliverToBoxAdapter(
                child: _SquareTrackShelf(
                  tracks: feed.indonesianHits,
                  appState: appState,
                  onOpenLyrics: onOpenLyrics,
                ),
              ),
              const SliverToBoxAdapter(child: SizedBox(height: 28)),
            ],

            // 9. Artis Terpopuler > (Circular Artist Portraits)
            if (feed != null && feed.topArtists.isNotEmpty) ...[
              SliverToBoxAdapter(
                child: GemaShelfHeader(
                  title: 'Artis Terpopuler',
                  onTap: () => onSwitchTab(4),
                ),
              ),
              const SliverToBoxAdapter(child: SizedBox(height: 14)),
              SliverToBoxAdapter(
                child: SizedBox(
                  height: 146,
                  child: ListView.separated(
                    scrollDirection: Axis.horizontal,
                    physics: kGemaPhysics,
                    padding: const EdgeInsets.symmetric(horizontal: 18),
                    itemCount: feed.topArtists.length,
                    separatorBuilder: (_, __) => const SizedBox(width: 16),
                    itemBuilder: (context, idx) {
                      final artist = feed.topArtists[idx];
                      return GemaBouncyTap(
                        enableHaptic: true,
                        onTap: () => onSearchArtist(artist.name),
                        child: SizedBox(
                          width: 98,
                          child: Column(
                            children: [
                              Container(
                                padding: const EdgeInsets.all(2),
                                decoration: BoxDecoration(
                                  shape: BoxShape.circle,
                                  border: Border.all(
                                    color: gemaAlpha(GemaColors.fg, 0.16),
                                  ),
                                ),
                                child: GemaArtwork(
                                  url: artist.artworkUrl,
                                  seed: artist.name,
                                  width: 92,
                                  height: 92,
                                  circular: true,
                                ),
                              ),
                              const SizedBox(height: 8),
                              Text(
                                artist.name,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                textAlign: TextAlign.center,
                                style: TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w700,
                                  color: GemaColors.fg,
                                ),
                              ),
                              Text(
                                artist.subtitle,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                textAlign: TextAlign.center,
                                style: TextStyle(
                                  fontSize: 11,
                                  color: gemaAlpha(GemaColors.fg, 0.48),
                                ),
                              ),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
                ),
              ),
              const SliverToBoxAdapter(child: SizedBox(height: 28)),
            ],

            // 10. Lainnya untuk Dijelajahi (Apple Music Hairline Glass Directory)
            const SliverToBoxAdapter(
              child: GemaShelfHeader(title: 'Lainnya untuk Dijelajahi'),
            ),
            const SliverToBoxAdapter(child: SizedBox(height: 12)),
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 18),
                child: GemaGlassSurface(
                  borderRadius: 22,
                  blurSigma: 18,
                  child: Column(
                    children: [
                      _DirectoryLinkRow(
                        icon: Icons.grid_view_rounded,
                        label: 'Jelajahi Suasana & Genre',
                        onTap: () => onSwitchTab(1),
                      ),
                      _directoryDivider(),
                      _DirectoryLinkRow(
                        icon: Icons.leaderboard_rounded,
                        label: 'Top 100 Indonesia',
                        onTap: () => onOpenChart(GemaEditorialData.dailyTop100.first),
                      ),
                      _directoryDivider(),
                      _DirectoryLinkRow(
                        icon: Icons.sensors_rounded,
                        label: 'Stasiun Radio Nonstop',
                        onTap: () => onSwitchTab(2),
                      ),
                      _directoryDivider(),
                      _DirectoryLinkRow(
                        icon: Icons.bar_chart_rounded,
                        label: 'Replay & Statistik Putar',
                        onTap: onOpenReplay,
                      ),
                      _directoryDivider(),
                      _DirectoryLinkRow(
                        icon: Icons.palette_rounded,
                        label: 'Tampilan & Server Audio',
                        onTap: onOpenSettings,
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ],

          SliverToBoxAdapter(child: SizedBox(height: bottomPadding)),
        ],
      ),
    );
  }

  Widget _directoryDivider() => Padding(
        padding: const EdgeInsets.only(left: 52, right: 16),
        child: Divider(height: 1, color: gemaAlpha(GemaColors.fg, 0.08)),
      );
}

class _HeaderGlassButton extends StatelessWidget {
  final IconData icon;
  final String tooltip;
  final VoidCallback onTap;
  final bool spinning;

  const _HeaderGlassButton({
    required this.icon,
    required this.tooltip,
    required this.onTap,
    this.spinning = false,
  });

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: tooltip,
      child: GemaBouncyTap(
        enableHaptic: true,
        onTap: onTap,
        child: Container(
          width: 38,
          height: 38,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: gemaAlpha(GemaColors.fg, 0.1),
            border: Border.all(color: gemaAlpha(GemaColors.fg, 0.14)),
          ),
          child: spinning
              ? Padding(
                  padding: EdgeInsets.all(10),
                  child: CircularProgressIndicator(
                    strokeWidth: 2,
                    color: GemaColors.fg,
                  ),
                )
              : Icon(icon, size: 19, color: GemaColors.fg),
        ),
      ),
    );
  }
}

class _SquareTrackShelf extends StatelessWidget {
  final List<GemaTrack> tracks;
  final GemaAppState appState;
  final VoidCallback onOpenLyrics;

  const _SquareTrackShelf({
    required this.tracks,
    required this.appState,
    required this.onOpenLyrics,
  });

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 214,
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

          return GemaBouncyTap(
            enableHaptic: true,
            onTap: () => appState.playTrack(track, contextQueue: tracks),
            onLongPress: () => showGemaTrackActionSheet(
              context: context,
              appState: appState,
              track: track,
              onOpenLyrics: onOpenLyrics,
            ),
            child: SizedBox(
              width: 156,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Stack(
                    children: [
                      GemaArtwork(
                        url: track.artworkUrl,
                        seed: track.id,
                        width: 156,
                        height: 156,
                        borderRadius: 18,
                      ),
                      Positioned(
                        right: 9,
                        bottom: 9,
                        child: Container(
                          width: 34,
                          height: 34,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: active
                                ? GemaColors.accent
                                : gemaAlpha(Colors.black, 0.56),
                            border: Border.all(
                              color: gemaAlpha(Colors.white, 0.24),
                            ),
                          ),
                          child: Icon(
                            playing
                                ? Icons.pause_rounded
                                : Icons.play_arrow_rounded,
                            color: Colors.white,
                            size: 20,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text(
                    track.title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 13.5,
                      fontWeight: FontWeight.w700,
                      color: active ? GemaColors.accent : GemaColors.fg,
                    ),
                  ),
                  const SizedBox(height: 1),
                  Text(
                    track.artist,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 12,
                      color: gemaAlpha(GemaColors.fg, 0.54),
                    ),
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}

class _DirectoryLinkRow extends StatelessWidget {
  final IconData icon;
  final String label;
  final VoidCallback onTap;

  const _DirectoryLinkRow({
    required this.icon,
    required this.label,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: () {
        HapticFeedback.selectionClick();
        onTap();
      },
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        child: Row(
          children: [
            Icon(icon, color: GemaColors.accent, size: 21),
            const SizedBox(width: 14),
            Expanded(
              child: Text(
                label,
                style: TextStyle(
                  fontSize: 15.5,
                  fontWeight: FontWeight.w600,
                  color: GemaColors.fg,
                ),
              ),
            ),
            Icon(
              Icons.chevron_right_rounded,
              color: gemaAlpha(GemaColors.fg, 0.4),
              size: 21,
            ),
          ],
        ),
      ),
    );
  }
}

class _HomeSkeletonLoader extends StatelessWidget {
  const _HomeSkeletonLoader();

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 18),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            height: 224,
            width: double.infinity,
            decoration: BoxDecoration(
              color: gemaAlpha(GemaColors.fg, 0.07),
              borderRadius: BorderRadius.circular(22),
            ),
          ),
          const SizedBox(height: 26),
          Container(
            height: 22,
            width: 170,
            decoration: BoxDecoration(
              color: gemaAlpha(GemaColors.fg, 0.08),
              borderRadius: BorderRadius.circular(8),
            ),
          ),
          const SizedBox(height: 14),
          for (var i = 0; i < 4; i++)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Row(
                children: [
                  Container(
                    width: 52,
                    height: 52,
                    decoration: BoxDecoration(
                      color: gemaAlpha(GemaColors.fg, 0.08),
                      borderRadius: BorderRadius.circular(11),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Container(
                          height: 14,
                          width: 160,
                          decoration: BoxDecoration(
                            color: gemaAlpha(GemaColors.fg, 0.08),
                            borderRadius: BorderRadius.circular(6),
                          ),
                        ),
                        const SizedBox(height: 6),
                        Container(
                          height: 11,
                          width: 100,
                          decoration: BoxDecoration(
                            color: gemaAlpha(GemaColors.fg, 0.05),
                            borderRadius: BorderRadius.circular(6),
                          ),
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
  }
}
