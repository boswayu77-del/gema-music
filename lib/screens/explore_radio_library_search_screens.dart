import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:gema_dynamic_island_player/gema_dynamic_island_player.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../data/gema_catalog_service.dart';
import '../state/gema_app_state.dart';
import '../theme/gema_theme.dart';
import '../widgets/gema_home_widgets.dart';
import 'artist_detail_screen.dart';

/// Shared reusable track list tile for Explore, Library, and Search screens.
class GemaTrackTile extends StatelessWidget {
  final GemaTrack track;
  final List<GemaTrack> queueContext;
  final GemaAppState appState;
  final VoidCallback onOpenLyrics;
  final int? rank;

  const GemaTrackTile({
    super.key,
    required this.track,
    required this.queueContext,
    required this.appState,
    required this.onOpenLyrics,
    this.rank,
  });

  @override
  Widget build(BuildContext context) {
    final active = appState.player.currentTrack?.id == track.id;
    final playing = active && appState.player.isPlaying;

    return InkWell(
      onTap: () {
        HapticFeedback.selectionClick();
        appState.playTrack(track, contextQueue: queueContext);
      },
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 9),
        child: Row(
          children: [
            if (rank != null)
              SizedBox(
                width: 28,
                child: Text(
                  '$rank',
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w800,
                    color: active
                        ? GemaColors.accent
                        : gemaAlpha(GemaColors.fg, 0.55),
                  ),
                ),
              ),
            Stack(
              alignment: Alignment.center,
              children: [
                GemaArtwork(
                  url: track.artworkUrl,
                  seed: track.id,
                  width: 50,
                  height: 50,
                  borderRadius: 8,
                ),
                if (active)
                  Container(
                    width: 50,
                    height: 50,
                    decoration: BoxDecoration(
                      color: gemaAlpha(Colors.black, 0.5),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Icon(
                      playing
                          ? Icons.graphic_eq_rounded
                          : Icons.play_arrow_rounded,
                      color: GemaColors.accent,
                      size: 22,
                    ),
                  ),
              ],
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
                      fontSize: 15,
                      fontWeight: FontWeight.w500,
                      color: active ? GemaColors.accent : GemaColors.fg,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    track.album != null && track.album!.isNotEmpty
                        ? '${track.artist} · ${track.album}'
                        : track.artist,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 12.5,
                      color: gemaAlpha(GemaColors.fg, 0.54),
                    ),
                  ),
                ],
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
                Icons.more_horiz_rounded,
                size: 21,
                color: gemaAlpha(GemaColors.fg, 0.45),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Tab 1 (`Baru`): Interactive Mood & Genre Explorer + Quick Top 100 / Top 25 Grid.
class ExploreScreen extends StatefulWidget {
  final GemaAppState appState;
  final ValueChanged<GemaChartCollection> onOpenChart;
  final VoidCallback onOpenLyrics;

  const ExploreScreen({
    super.key,
    required this.appState,
    required this.onOpenChart,
    required this.onOpenLyrics,
  });

  @override
  State<ExploreScreen> createState() => _ExploreScreenState();
}

class _ExploreScreenState extends State<ExploreScreen> {
  int _selectedMood = 0;
  List<GemaTrack> _tracks = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _loadMood(0);
  }

  Future<void> _loadMood(int index) async {
    setState(() {
      _selectedMood = index;
      _loading = true;
    });
    final mood = GemaEditorialData.moodGenres[index];
    final results = await widget.appState.catalog.searchTracks(
      mood['query'] ?? 'Pop Indonesia',
      limit: 18,
    );
    if (!mounted || _selectedMood != index) return;
    setState(() {
      _tracks = results;
      _loading = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    final hasTrack = widget.appState.player.currentTrack != null;
    final bottomPadding = hasTrack ? 176.0 : 108.0;

    return CustomScrollView(
      physics: kGemaPhysics,
      slivers: [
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
              child: Text(
                'Baru & Jelajahi',
                style: TextStyle(
                  fontSize: 33,
                  fontWeight: FontWeight.w800,
                  letterSpacing: -0.9,
                  color: GemaColors.fg,
                ),
              ),
            ),
          ),
        ),

        // Quick Top 100 Mosaic Shelf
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
                  onTap: () => widget.onOpenChart(chart),
                );
              },
            ),
          ),
        ),
        const SliverToBoxAdapter(child: SizedBox(height: 24)),

        // Mood & Genre Filter Strip
        const SliverToBoxAdapter(
          child: GemaShelfHeader(title: 'Suasana & Genre'),
        ),
        const SliverToBoxAdapter(child: SizedBox(height: 12)),
        SliverToBoxAdapter(
          child: SizedBox(
            height: 40,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              physics: kGemaPhysics,
              padding: const EdgeInsets.symmetric(horizontal: 18),
              itemCount: GemaEditorialData.moodGenres.length,
              separatorBuilder: (_, __) => const SizedBox(width: 8),
              itemBuilder: (context, idx) {
                final active = _selectedMood == idx;
                final label = GemaEditorialData.moodGenres[idx]['label'] ?? '';
                return GemaBouncyTap(
                  enableHaptic: true,
                  onTap: () => _loadMood(idx),
                  child: AnimatedContainer(
                    duration: const Duration(milliseconds: 220),
                    curve: Curves.easeOutCubic,
                    padding: const EdgeInsets.symmetric(horizontal: 15),
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: active
                          ? GemaColors.accent
                          : gemaAlpha(GemaColors.fg, 0.09),
                      borderRadius: BorderRadius.circular(999),
                      border: Border.all(
                        color: active
                            ? GemaColors.accentBright
                            : gemaAlpha(GemaColors.fg, 0.14),
                      ),
                    ),
                    child: Text(
                      label,
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                        color: active
                            ? GemaColors.fg
                            : gemaAlpha(GemaColors.fg, 0.78),
                      ),
                    ),
                  ),
                );
              },
            ),
          ),
        ),
        const SliverToBoxAdapter(child: SizedBox(height: 14)),

        if (_loading)
          const SliverToBoxAdapter(
            child: Padding(
              padding: EdgeInsets.symmetric(vertical: 44),
              child: Center(
                child: CircularProgressIndicator(color: GemaColors.accent),
              ),
            ),
          )
        else
          SliverList.separated(
            itemCount: _tracks.length,
            separatorBuilder: (_, __) => Padding(
              padding: const EdgeInsets.only(left: 80, right: 18),
              child: Divider(height: 1, color: gemaAlpha(GemaColors.fg, 0.07)),
            ),
            itemBuilder: (context, idx) {
              return GemaTrackTile(
                track: _tracks[idx],
                queueContext: _tracks,
                appState: widget.appState,
                onOpenLyrics: widget.onOpenLyrics,
              );
            },
          ),

        SliverToBoxAdapter(child: SizedBox(height: bottomPadding)),
      ],
    );
  }
}

/// Tab 2 (`Radio`): Live Nonstop Radio Stations matching GemaMusic web RadioView.
class RadioScreen extends StatefulWidget {
  final GemaAppState appState;

  const RadioScreen({super.key, required this.appState});

  @override
  State<RadioScreen> createState() => _RadioScreenState();
}

class _RadioScreenState extends State<RadioScreen> {
  String? _loadingStationId;
  String? _activeStationId;

  Future<void> _tuneStation(GemaRadioStation station) async {
    HapticFeedback.mediumImpact();
    setState(() => _loadingStationId = station.id);
    final tracks = await widget.appState.catalog.searchTracks(
      station.query,
      limit: 20,
    );
    if (!mounted) return;
    setState(() => _loadingStationId = null);
    if (tracks.isNotEmpty) {
      setState(() => _activeStationId = station.id);
      await widget.appState.playQueue(tracks, shuffle: true);
    } else {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Gagal memuat stasiun radio. Periksa koneksi internet.'),
          behavior: SnackBarBehavior.floating,
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final hasTrack = widget.appState.player.currentTrack != null;
    final bottomPadding = hasTrack ? 176.0 : 108.0;

    return CustomScrollView(
      physics: kGemaPhysics,
      slivers: [
        SliverToBoxAdapter(
          child: SafeArea(
            bottom: false,
            child: Padding(
              padding: EdgeInsets.fromLTRB(
                18,
                14,
                18,
                6,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Radio',
                    style: TextStyle(
                      fontSize: 33,
                      fontWeight: FontWeight.w800,
                      letterSpacing: -0.9,
                      color: GemaColors.fg,
                    ),
                  ),
                  SizedBox(height: 4),
                  Text(
                    'Stasiun nonstop pilihan GemaMusic — langsung putar tanpa jeda.',
                    style: TextStyle(
                      fontSize: 13.5,
                      color: GemaColors.fgAt(0.60),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
        const SliverToBoxAdapter(child: SizedBox(height: 16)),

        SliverPadding(
          padding: const EdgeInsets.symmetric(horizontal: 18),
          sliver: SliverList.separated(
            itemCount: GemaEditorialData.radioStations.length,
            separatorBuilder: (_, __) => const SizedBox(height: 14),
            itemBuilder: (context, idx) {
              final station = GemaEditorialData.radioStations[idx];
              final isLoading = _loadingStationId == station.id;
              final isActive = _activeStationId == station.id;

              return GemaBouncyTap(
                enableHaptic: true,
                pressedScale: 0.98,
                onTap: () => _tuneStation(station),
                child: Container(
                  height: 136,
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(24),
                    gradient: LinearGradient(
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                      colors: station.gradient,
                    ),
                    border: Border.all(
                      color: isActive
                          ? Colors.white
                          : gemaAlpha(Colors.white, 0.16),
                      width: isActive ? 1.5 : 1,
                    ),
                    boxShadow: [
                      BoxShadow(
                        color: gemaAlpha(station.gradient.first, 0.25),
                        blurRadius: 20,
                        offset: const Offset(0, 8),
                      ),
                    ],
                  ),
                  child: Padding(
                    padding: const EdgeInsets.all(18),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Row(
                                children: [
                                  Container(
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 8,
                                      vertical: 3,
                                    ),
                                    decoration: BoxDecoration(
                                      color: gemaAlpha(Colors.black, 0.32),
                                      borderRadius: BorderRadius.circular(999),
                                    ),
                                    child: Row(
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        Icon(
                                          Icons.sensors_rounded,
                                          size: 13,
                                          color: isActive
                                              ? GemaColors.accentBright
                                              : Colors.white,
                                        ),
                                        const SizedBox(width: 4),
                                        Text(
                                          isActive ? 'MENGUDARA' : 'LIVE RADIO',
                                          style: const TextStyle(
                                            fontSize: 10,
                                            fontWeight: FontWeight.w800,
                                            letterSpacing: 0.6,
                                            color: Colors.white,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                ],
                              ),
                              Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    station.title,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontSize: 21,
                                      fontWeight: FontWeight.w800,
                                      letterSpacing: -0.4,
                                      color: Colors.white,
                                    ),
                                  ),
                                  const SizedBox(height: 3),
                                  Text(
                                    station.subtitle,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      fontSize: 12.5,
                                      color: gemaAlpha(Colors.white, 0.8),
                                    ),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(width: 12),
                        Container(
                          width: 48,
                          height: 48,
                          decoration: const BoxDecoration(
                            shape: BoxShape.circle,
                            color: Colors.white,
                          ),
                          child: isLoading
                              ? Padding(
                                  padding: const EdgeInsets.all(13),
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2.5,
                                    color: station.gradient.first,
                                  ),
                                )
                              : Icon(
                                  isActive && widget.appState.player.isPlaying
                                      ? Icons.graphic_eq_rounded
                                      : Icons.play_arrow_rounded,
                                  color: station.gradient.first,
                                  size: 28,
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
        SliverToBoxAdapter(child: SizedBox(height: bottomPadding)),
      ],
    );
  }
}

/// Tab 3 (`Pustaka`): Favorites, Custom Playlists, Recently Played & Replay Stats.
class LibraryScreen extends StatefulWidget {
  final GemaAppState appState;
  final VoidCallback onOpenLyrics;
  final VoidCallback onOpenReplay;

  const LibraryScreen({
    super.key,
    required this.appState,
    required this.onOpenLyrics,
    required this.onOpenReplay,
  });

  @override
  State<LibraryScreen> createState() => _LibraryScreenState();
}

class _LibraryScreenState extends State<LibraryScreen> {
  int _segment = 0; // 0 = Favorit, 1 = Playlist, 2 = Riwayat, 3 = Offline

  void _showCreatePlaylistDialog() {
    final controller = TextEditingController();
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: GemaColors.surfaceElevated,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        title: const Text(
          'Buat Playlist Baru',
          style: TextStyle(fontWeight: FontWeight.w800),
        ),
        content: TextField(
          controller: controller,
          autofocus: true,
          style: TextStyle(color: GemaColors.fg),
          decoration: InputDecoration(
            hintText: 'Contoh: Malam Santai',
            hintStyle: TextStyle(color: gemaAlpha(GemaColors.fg, 0.4)),
            filled: true,
            fillColor: gemaAlpha(GemaColors.fg, 0.07),
            border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(14),
              borderSide: BorderSide.none,
            ),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: Text('Batal', style: TextStyle(color: GemaColors.fgAt(0.70))),
          ),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: GemaColors.accent),
            onPressed: () {
              widget.appState.createPlaylist(controller.text);
              Navigator.pop(ctx);
            },
            child: const Text('Buat'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final app = widget.appState;
    final hasTrack = app.player.currentTrack != null;
    final bottomPadding = hasTrack ? 176.0 : 108.0;

    return CustomScrollView(
      physics: kGemaPhysics,
      slivers: [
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
                      'Pustaka',
                      style: TextStyle(
                        fontSize: 33,
                        fontWeight: FontWeight.w800,
                        letterSpacing: -0.9,
                        color: GemaColors.fg,
                      ),
                    ),
                  ),
                  GemaBouncyTap(
                    enableHaptic: true,
                    onTap: _showCreatePlaylistDialog,
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 13,
                        vertical: 8,
                      ),
                      decoration: BoxDecoration(
                        color: GemaColors.accent,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(Icons.add_rounded, size: 17, color: GemaColors.fg),
                          SizedBox(width: 4),
                          Text(
                            'Playlist',
                            style: TextStyle(
                              fontSize: 12.5,
                              fontWeight: FontWeight.w800,
                              color: GemaColors.fg,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),

        // Replay Summary Banner
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(18, 0, 18, 16),
            child: GemaBouncyTap(
              enableHaptic: true,
              onTap: widget.onOpenReplay,
              child: GemaGlassSurface(
                borderRadius: 22,
                padding: const EdgeInsets.all(16),
                child: Row(
                  children: [
                    Container(
                      width: 46,
                      height: 46,
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(14),
                        gradient: const LinearGradient(
                          colors: [GemaColors.accent, Color(0xFF9F1239)],
                        ),
                      ),
                      child: Icon(
                        Icons.bar_chart_rounded,
                        color: GemaColors.fg,
                        size: 24,
                      ),
                    ),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Replay & Statistik Gema',
                            style: TextStyle(
                              fontSize: 15.5,
                              fontWeight: FontWeight.w700,
                              color: GemaColors.fg,
                            ),
                          ),
                          Text(
                            '${app.totalPlayCount} pemutaran · ${app.favorites.length} favorit · ${app.playlists.length} playlist',
                            style: TextStyle(
                              fontSize: 12,
                              color: gemaAlpha(GemaColors.fg, 0.56),
                            ),
                          ),
                        ],
                      ),
                    ),
                    Icon(
                      Icons.chevron_right_rounded,
                      color: gemaAlpha(GemaColors.fg, 0.45),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),

        // Segmented Filter Pills
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(18, 0, 18, 14),
            child: Row(
              children: [
                _SegmentChip(
                  label: 'Favorit (${app.favorites.length})',
                  active: _segment == 0,
                  onTap: () => setState(() => _segment = 0),
                ),
                const SizedBox(width: 8),
                _SegmentChip(
                  label: 'Playlist (${app.playlists.length})',
                  active: _segment == 1,
                  onTap: () => setState(() => _segment = 1),
                ),
                const SizedBox(width: 8),
                _SegmentChip(
                  label: 'Riwayat (${app.recentlyPlayed.length})',
                  active: _segment == 2,
                  onTap: () => setState(() => _segment = 2),
                ),
                const SizedBox(width: 8),
                _SegmentChip(
                  label: 'Offline (${app.offline.count})',
                  active: _segment == 3,
                  onTap: () => setState(() => _segment = 3),
                ),
              ],
            ),
          ),
        ),

        if (_segment == 0)
          ..._buildTrackListSlivers(
            app.favorites,
            emptyIcon: Icons.favorite_border_rounded,
            emptyTitle: 'Belum ada lagu favorit',
            emptySubtitle: 'Ketuk ikon hati di pemutar atau menu lagu untuk menyimpan favoritmu.',
          )
        else if (_segment == 3) ...[
          if (app.offline.count > 0)
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(18, 0, 18, 8),
                child: Row(
                  children: [
                    Icon(Icons.download_done_rounded, size: 18, color: GemaColors.accent),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        'Bisa diputar tanpa internet',
                        style: TextStyle(
                          fontSize: 12.5,
                          color: gemaAlpha(GemaColors.fg, 0.6),
                        ),
                      ),
                    ),
                    TextButton(
                      onPressed: () => app.offline.clearAll(),
                      child: Text(
                        'Hapus semua',
                        style: TextStyle(color: gemaAlpha(GemaColors.fg, 0.6), fontSize: 12.5),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ..._buildTrackListSlivers(
            app.offline.tracks,
            emptyIcon: Icons.download_for_offline_rounded,
            emptyTitle: 'Belum ada lagu offline',
            emptySubtitle:
                'Dengarkan sebuah lagu sampai selesai dan lagu itu otomatis tersimpan, bisa diputar tanpa internet.',
          ),
        ]
        else if (_segment == 2)
          ..._buildTrackListSlivers(
            app.recentlyPlayed,
            emptyIcon: Icons.history_rounded,
            emptyTitle: 'Belum ada riwayat putar',
            emptySubtitle: 'Lagu yang kamu putar akan muncul otomatis di sini.',
          )
        else if (app.playlists.isEmpty)
          SliverToBoxAdapter(
            child: _EmptyLibraryCard(
              icon: Icons.queue_music_rounded,
              title: 'Belum ada playlist pribadi',
              subtitle: 'Tekan tombol "+ Playlist" di atas atau simpan Top 100 ke Perpus.',
            ),
          )
        else
          SliverPadding(
            padding: const EdgeInsets.symmetric(horizontal: 18),
            sliver: SliverList.separated(
              itemCount: app.playlists.length,
              separatorBuilder: (_, __) => const SizedBox(height: 10),
              itemBuilder: (context, idx) {
                final pl = app.playlists[idx];
                final art = pl.tracks.isNotEmpty ? pl.tracks.first.artworkUrl : null;
                return GemaGlassSurface(
                  borderRadius: 18,
                  enableBlur: false,
                  child: ListTile(
                    contentPadding: const EdgeInsets.fromLTRB(12, 6, 8, 6),
                    leading: GemaArtwork(
                      url: art,
                      seed: pl.id,
                      width: 52,
                      height: 52,
                      borderRadius: 12,
                    ),
                    title: Text(
                      pl.name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontWeight: FontWeight.w700,
                        color: GemaColors.fg,
                      ),
                    ),
                    subtitle: Text(
                      '${pl.tracks.length} lagu',
                      style: TextStyle(
                        fontSize: 12.5,
                        color: gemaAlpha(GemaColors.fg, 0.56),
                      ),
                    ),
                    trailing: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        if (pl.tracks.isNotEmpty)
                          IconButton(
                            icon: const Icon(
                              Icons.play_circle_fill_rounded,
                              color: GemaColors.accent,
                              size: 32,
                            ),
                            onPressed: () => app.playQueue(pl.tracks),
                          ),
                        IconButton(
                          icon: Icon(
                            Icons.delete_outline_rounded,
                            color: gemaAlpha(GemaColors.fg, 0.45),
                            size: 20,
                          ),
                          onPressed: () => app.deletePlaylist(pl.id),
                        ),
                      ],
                    ),
                    onTap: () {
                      if (pl.tracks.isNotEmpty) {
                        app.playQueue(pl.tracks);
                      }
                    },
                  ),
                );
              },
            ),
          ),

        SliverToBoxAdapter(child: SizedBox(height: bottomPadding)),
      ],
    );
  }

  List<Widget> _buildTrackListSlivers(
    List<GemaTrack> tracks, {
    required IconData emptyIcon,
    required String emptyTitle,
    required String emptySubtitle,
  }) {
    if (tracks.isEmpty) {
      return [
        SliverToBoxAdapter(
          child: _EmptyLibraryCard(
            icon: emptyIcon,
            title: emptyTitle,
            subtitle: emptySubtitle,
          ),
        ),
      ];
    }
    return [
      SliverList.separated(
        itemCount: tracks.length,
        separatorBuilder: (_, __) => Padding(
          padding: const EdgeInsets.only(left: 80, right: 18),
          child: Divider(height: 1, color: gemaAlpha(GemaColors.fg, 0.07)),
        ),
        itemBuilder: (context, idx) => GemaTrackTile(
          track: tracks[idx],
          queueContext: tracks,
          appState: widget.appState,
          onOpenLyrics: widget.onOpenLyrics,
        ),
      ),
    ];
  }
}

class _SegmentChip extends StatelessWidget {
  final String label;
  final bool active;
  final VoidCallback onTap;

  const _SegmentChip({
    required this.label,
    required this.active,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: GemaBouncyTap(
        enableHaptic: true,
        onTap: onTap,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 200),
          padding: const EdgeInsets.symmetric(vertical: 10),
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: active
                ? gemaAlpha(GemaColors.fg, 0.16)
                : gemaAlpha(GemaColors.fg, 0.06),
            borderRadius: BorderRadius.circular(14),
            border: Border.all(
              color: active
                  ? gemaAlpha(GemaColors.fg, 0.24)
                  : gemaAlpha(GemaColors.fg, 0.08),
            ),
          ),
          child: Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w700,
              color: active ? GemaColors.fg : gemaAlpha(GemaColors.fg, 0.62),
            ),
          ),
        ),
      ),
    );
  }
}

class _EmptyLibraryCard extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;

  const _EmptyLibraryCard({
    required this.icon,
    required this.title,
    required this.subtitle,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 34),
      child: Column(
        children: [
          Icon(icon, size: 42, color: gemaAlpha(GemaColors.fg, 0.3)),
          const SizedBox(height: 12),
          Text(
            title,
            style: TextStyle(
              fontSize: 16.5,
              fontWeight: FontWeight.w700,
              color: GemaColors.fg,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            subtitle,
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 13,
              height: 1.4,
              color: gemaAlpha(GemaColors.fg, 0.52),
            ),
          ),
        ],
      ),
    );
  }
}

/// Tab 4 (`Cari`): halaman pencarian ala Apple Music.
/// - Judul besar + kolom cari abu-abu dengan tombol "Batal"
/// - Sebelum mengetik: pencarian terakhir + grid "Telusuri Kategori" berwarna
/// - Hasil: Hasil Teratas, Artis (lingkaran), lalu daftar Lagu
/// - State error jaringan dengan tombol "Coba Lagi" (tidak lagi loading selamanya)
class SearchScreen extends StatefulWidget {
  final GemaAppState appState;
  final String initialQuery;
  final VoidCallback onOpenLyrics;

  const SearchScreen({
    super.key,
    required this.appState,
    required this.initialQuery,
    required this.onOpenLyrics,
  });

  @override
  State<SearchScreen> createState() => _SearchScreenState();
}

class _SearchCategory {
  final String label;
  final String query;
  final Color color;
  final IconData icon;

  const _SearchCategory(this.label, this.query, this.color, this.icon);
}

class _SearchScreenState extends State<SearchScreen> {
  static const String _recentKey = 'gema_recent_searches';

  static const List<_SearchCategory> _categories = [
    _SearchCategory('Pop Indonesia', 'pop indonesia terbaik', Color(0xFFFA243C), Icons.star_rounded),
    _SearchCategory('Hip-Hop', 'hip hop hits', Color(0xFFFF8A00), Icons.mic_rounded),
    _SearchCategory('Galau', 'lagu galau indonesia', Color(0xFF5E5CE6), Icons.cloud_rounded),
    _SearchCategory('K-Pop', 'kpop hits', Color(0xFFFF2D87), Icons.favorite_rounded),
    _SearchCategory('Santai', 'chill acoustic', Color(0xFF30B0C7), Icons.spa_rounded),
    _SearchCategory('Rock', 'rock classics', Color(0xFFB4262C), Icons.bolt_rounded),
    _SearchCategory('R&B', 'r&b soul', Color(0xFF8E4EC6), Icons.nightlife_rounded),
    _SearchCategory('Dance', 'dance electronic hits', Color(0xFF0A84FF), Icons.graphic_eq_rounded),
    _SearchCategory('Dangdut', 'dangdut populer', Color(0xFF34A853), Icons.music_note_rounded),
    _SearchCategory('Jazz', 'jazz santai', Color(0xFFC7872B), Icons.piano_rounded),
    _SearchCategory('Akustik', 'akustik indonesia', Color(0xFF6D8B3A), Icons.queue_music_rounded),
    _SearchCategory('Tahun 2000-an', 'hits 2000an', Color(0xFFE5484D), Icons.album_rounded),
  ];

  final TextEditingController _controller = TextEditingController();
  final FocusNode _focus = FocusNode();
  Timer? _debounce;
  int _requestSeq = 0;

  List<GemaTrack> _results = const [];
  List<GemaArtistCard> _artistCards = const [];
  List<String> _recent = const [];
  bool _loading = false;
  String? _error;
  String _lastQuery = '';

  @override
  void initState() {
    super.initState();
    _focus.addListener(() {
      if (mounted) setState(() {});
    });
    _loadRecent();
    final seed = widget.initialQuery.trim();
    if (seed.isNotEmpty) {
      _controller.text = seed;
      _runSearch(seed);
    }
  }

  @override
  void didUpdateWidget(covariant SearchScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    final seed = widget.initialQuery.trim();
    if (seed.isNotEmpty && seed != oldWidget.initialQuery.trim()) {
      _controller.text = seed;
      _runSearch(seed);
    }
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _controller.dispose();
    _focus.dispose();
    super.dispose();
  }

  Future<void> _loadRecent() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final saved = prefs.getStringList(_recentKey) ?? const <String>[];
      if (mounted) setState(() => _recent = saved);
    } catch (_) {}
  }

  Future<void> _saveRecent(String query) async {
    final next = <String>[
      query,
      ..._recent.where((q) => q.toLowerCase() != query.toLowerCase()),
    ].take(8).toList();
    setState(() => _recent = next);
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setStringList(_recentKey, next);
    } catch (_) {}
  }

  Future<void> _clearRecent() async {
    setState(() => _recent = const []);
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove(_recentKey);
    } catch (_) {}
  }

  void _onQueryChanged(String value) {
    _debounce?.cancel();
    final trimmed = value.trim();
    if (trimmed.isEmpty) {
      _requestSeq++;
      setState(() {
        _results = const [];
        _loading = false;
        _error = null;
        _lastQuery = '';
      });
      return;
    }
    setState(() {}); // memperbarui tombol hapus (x)
    _debounce = Timer(const Duration(milliseconds: 380), () => _runSearch(trimmed));
  }

  void _submit(String value) {
    _debounce?.cancel();
    _runSearch(value);
  }

  void _searchFor(String query) {
    _controller.text = query;
    _controller.selection = TextSelection.collapsed(offset: query.length);
    _focus.unfocus();
    _runSearch(query);
  }

  void _cancel() {
    _debounce?.cancel();
    _requestSeq++;
    _controller.clear();
    _focus.unfocus();
    setState(() {
      _results = const [];
      _artistCards = const [];
      _loading = false;
      _error = null;
      _lastQuery = '';
    });
  }

  Future<void> _runSearch(String query) async {
    final trimmed = query.trim();
    if (trimmed.isEmpty) return;
    final seq = ++_requestSeq;
    setState(() {
      _loading = true;
      _error = null;
      _lastQuery = trimmed;
    });
    try {
      final artistsFuture = widget.appState.catalog
          .searchArtists(trimmed)
          .timeout(const Duration(seconds: 10))
          .catchError((_) => <GemaArtistCard>[]);
      final found = await widget.appState.catalog
          .searchTracksOrThrow(trimmed, limit: 30)
          .timeout(const Duration(seconds: 25));
      if (!mounted || seq != _requestSeq) return;
      setState(() {
        _results = found;
        _artistCards = const [];
        _loading = false;
      });
      if (found.isNotEmpty) _saveRecent(trimmed);
      final cards = await artistsFuture;
      if (!mounted || seq != _requestSeq) return;
      setState(() => _artistCards = cards);
    } on TimeoutException {
      if (!mounted || seq != _requestSeq) return;
      setState(() {
        _results = const [];
        _loading = false;
        _error = 'Pencarian terlalu lama. Periksa koneksi lalu coba lagi.';
      });
    } catch (e) {
      if (!mounted || seq != _requestSeq) return;
      setState(() {
        _results = const [];
        _loading = false;
        _error = e is GemaSearchException
            ? e.message
            : 'Terjadi kesalahan saat mencari. Coba lagi.';
      });
    }
  }

  void _openArtist(String name, {String? browseId, String? art}) {
    _focus.unfocus();
    openGemaArtist(
      context,
      widget.appState,
      name,
      browseId: browseId,
      imageUrl: art,
      onOpenLyrics: widget.onOpenLyrics,
    );
  }

  bool get _artistIsTopMatch {
    if (_artistCards.isEmpty) return false;
    String n(String x) => x.toLowerCase().replaceAll(RegExp(r'[ \t]+'), '');
    final q = n(_lastQuery);
    final a = n(_artistCards.first.name);
    return q.isNotEmpty && (a == q || a.startsWith(q) || q.startsWith(a));
  }

  Widget _artistSection() {
    final cards = _artistCards;
    return SliverToBoxAdapter(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _sectionTitle('Artis'),
          SizedBox(
            height: 140,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              physics: kGemaPhysics,
              padding: const EdgeInsets.symmetric(horizontal: 18),
              itemCount: cards.length,
              separatorBuilder: (_, __) => const SizedBox(width: 16),
              itemBuilder: (context, i) {
                final a = cards[i];
                return GemaBouncyTap(
                  onTap: () => _openArtist(a.name, browseId: a.browseId, art: a.imageUrl),
                  child: SizedBox(
                    width: 96,
                    child: Column(
                      children: [
                        GemaArtwork(
                          url: a.imageUrl,
                          seed: a.name,
                          width: 96,
                          height: 96,
                          circular: true,
                        ),
                        const SizedBox(height: 8),
                        Text(
                          a.name,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            fontSize: 13.5,
                            fontWeight: FontWeight.w600,
                            color: GemaColors.fg,
                          ),
                        ),
                        Text(
                          'Artis',
                          style: TextStyle(fontSize: 12, color: GemaColors.fgAt(0.5)),
                        ),
                      ],
                    ),
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }

  /// Artis unik dari hasil (maks 10) beserta cover lagu pertamanya.
  List<({String name, String? art})> _artistsFromResults() {
    final seen = <String>{};
    final out = <({String name, String? art})>[];
    for (final t in _results) {
      final name = t.artist.split(',').first.split('&').first.trim();
      if (name.isEmpty || !seen.add(name.toLowerCase())) continue;
      out.add((name: name, art: t.artworkUrl));
      if (out.length >= 10) break;
    }
    return out;
  }

  @override
  Widget build(BuildContext context) {
    final hasTrack = widget.appState.player.currentTrack != null;
    final keyboard = MediaQuery.viewInsetsOf(context).bottom;
    final bottomPadding = keyboard > 0 ? keyboard + 24 : (hasTrack ? 176.0 : 108.0);
    final searching = _lastQuery.isNotEmpty;

    return CustomScrollView(
      physics: kGemaPhysics,
      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
      slivers: [
        SliverToBoxAdapter(child: _buildHeader()),
        if (!searching) ..._buildBrowse() else ..._buildResults(),
        SliverToBoxAdapter(child: SizedBox(height: bottomPadding)),
      ],
    );
  }

  Widget _buildHeader() {
    final focused = _focus.hasFocus;
    return SafeArea(
      bottom: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(18, 10, 18, 12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Cari',
              style: TextStyle(
                fontSize: 34,
                fontWeight: FontWeight.w800,
                letterSpacing: -0.8,
                color: GemaColors.fg,
              ),
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: Container(
                    height: 42,
                    padding: const EdgeInsets.symmetric(horizontal: 11),
                    decoration: BoxDecoration(
                      color: GemaColors.fgAt(GemaColors.isDark ? 0.12 : 0.07),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Row(
                      children: [
                        Icon(Icons.search_rounded, size: 21, color: GemaColors.fgAt(0.55)),
                        const SizedBox(width: 7),
                        Expanded(
                          child: TextField(
                            controller: _controller,
                            focusNode: _focus,
                            onChanged: _onQueryChanged,
                            onSubmitted: _submit,
                            textInputAction: TextInputAction.search,
                            cursorColor: GemaColors.accent,
                            style: TextStyle(fontSize: 16, color: GemaColors.fg),
                            decoration: InputDecoration(
                              isCollapsed: true,
                              hintText: 'Artis, Lagu, Lirik, dan Lainnya',
                              hintStyle: TextStyle(
                                fontSize: 16,
                                color: GemaColors.fgAt(0.45),
                              ),
                              border: InputBorder.none,
                            ),
                          ),
                        ),
                        if (_controller.text.isNotEmpty)
                          GestureDetector(
                            behavior: HitTestBehavior.opaque,
                            onTap: () {
                              _controller.clear();
                              _onQueryChanged('');
                            },
                            child: Padding(
                              padding: const EdgeInsets.only(left: 6),
                              child: Icon(
                                Icons.cancel_rounded,
                                size: 18,
                                color: GemaColors.fgAt(0.45),
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                ),
                AnimatedSize(
                  duration: const Duration(milliseconds: 200),
                  curve: Curves.easeOutCubic,
                  alignment: Alignment.centerRight,
                  child: (focused || _lastQuery.isNotEmpty)
                      ? GestureDetector(
                          behavior: HitTestBehavior.opaque,
                          onTap: _cancel,
                          child: const Padding(
                            padding: EdgeInsets.only(left: 12),
                            child: Text(
                              'Batal',
                              style: TextStyle(
                                fontSize: 16,
                                color: GemaColors.accent,
                              ),
                            ),
                          ),
                        )
                      : const SizedBox.shrink(),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  List<Widget> _buildBrowse() {
    return [
      if (_recent.isNotEmpty) ...[
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(18, 8, 18, 4),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    'Pencarian Terakhir',
                    style: TextStyle(
                      fontSize: 20,
                      fontWeight: FontWeight.w800,
                      letterSpacing: -0.4,
                      color: GemaColors.fg,
                    ),
                  ),
                ),
                GestureDetector(
                  onTap: _clearRecent,
                  child: const Text(
                    'Hapus',
                    style: TextStyle(fontSize: 15, color: GemaColors.accent),
                  ),
                ),
              ],
            ),
          ),
        ),
        SliverList.builder(
          itemCount: _recent.length,
          itemBuilder: (context, i) {
            final q = _recent[i];
            return InkWell(
              onTap: () => _searchFor(q),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
                child: Row(
                  children: [
                    Icon(Icons.history_rounded, size: 20, color: GemaColors.fgAt(0.5)),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Text(
                        q,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(fontSize: 16, color: GemaColors.fg),
                      ),
                    ),
                    Icon(Icons.north_west_rounded, size: 16, color: GemaColors.fgAt(0.35)),
                  ],
                ),
              ),
            );
          },
        ),
        const SliverToBoxAdapter(child: SizedBox(height: 14)),
      ],
      SliverToBoxAdapter(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(18, 6, 18, 12),
          child: Text(
            'Telusuri Kategori',
            style: TextStyle(
              fontSize: 20,
              fontWeight: FontWeight.w800,
              letterSpacing: -0.4,
              color: GemaColors.fg,
            ),
          ),
        ),
      ),
      SliverPadding(
        padding: const EdgeInsets.symmetric(horizontal: 18),
        sliver: SliverLayoutBuilder(
          builder: (context, constraints) {
            // Responsif: 2 kolom di HP, 3 di tablet kecil, 4 di layar lebar.
            final w = constraints.crossAxisExtent;
            final cols = w >= 720 ? 4 : (w >= 520 ? 3 : 2);
            return SliverGrid.builder(
              gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                crossAxisCount: cols,
                mainAxisSpacing: 12,
                crossAxisSpacing: 12,
                childAspectRatio: 1.62,
              ),
              itemCount: _categories.length,
              itemBuilder: (context, i) => _CategoryTile(
                category: _categories[i],
                onTap: () => _searchFor(_categories[i].query),
              ),
            );
          },
        ),
      ),
    ];
  }

  List<Widget> _buildResults() {
    if (_loading) {
      return [
        SliverList.builder(
          itemCount: 7,
          itemBuilder: (_, __) => const _SearchSkeletonRow(),
        ),
      ];
    }
    if (_error != null) {
      return [
        SliverToBoxAdapter(
          child: _SearchMessage(
            icon: Icons.wifi_off_rounded,
            title: 'Pencarian Gagal',
            subtitle: _error!,
            actionLabel: 'Coba Lagi',
            onAction: () => _runSearch(_lastQuery),
          ),
        ),
      ];
    }
    if (_results.isEmpty) {
      return [
        SliverToBoxAdapter(
          child: _SearchMessage(
            icon: Icons.search_off_rounded,
            title: 'Tidak Ada Hasil',
            subtitle: 'Tidak ada hasil untuk "$_lastQuery". Coba periksa ejaan atau kata kunci lain.',
          ),
        ),
      ];
    }

    final top = _results.first;
    final artists = _artistsFromResults();
    final songs = _results;

    return [
      if (_artistIsTopMatch) _artistSection(),
      SliverToBoxAdapter(child: _sectionTitle('Hasil Teratas')),
      SliverToBoxAdapter(
        child: GemaTrackTile(
          track: top,
          queueContext: songs,
          appState: widget.appState,
          onOpenLyrics: widget.onOpenLyrics,
        ),
      ),
      if (_artistCards.isNotEmpty && !_artistIsTopMatch) _artistSection(),
      if (_artistCards.isEmpty && artists.length > 1) ...[
        SliverToBoxAdapter(child: _sectionTitle('Artis')),
        SliverToBoxAdapter(
          child: SizedBox(
            height: 128,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              physics: kGemaPhysics,
              padding: const EdgeInsets.symmetric(horizontal: 18),
              itemCount: artists.length,
              separatorBuilder: (_, __) => const SizedBox(width: 16),
              itemBuilder: (context, i) {
                final a = artists[i];
                return GemaBouncyTap(
                  onTap: () => _openArtist(a.name, art: a.art),
                  child: SizedBox(
                    width: 92,
                    child: Column(
                      children: [
                        GemaArtwork(
                          url: a.art,
                          seed: a.name,
                          width: 92,
                          height: 92,
                          circular: true,
                        ),
                        const SizedBox(height: 8),
                        Text(
                          a.name,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            fontSize: 13.5,
                            fontWeight: FontWeight.w600,
                            color: GemaColors.fg,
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
      ],
      SliverToBoxAdapter(child: _sectionTitle('Lagu')),
      SliverList.separated(
        itemCount: songs.length,
        separatorBuilder: (_, __) => Padding(
          padding: const EdgeInsets.only(left: 80, right: 18),
          child: Divider(height: 1, thickness: 0.5, color: GemaColors.hairline),
        ),
        itemBuilder: (context, i) => GemaTrackTile(
          track: songs[i],
          queueContext: songs,
          appState: widget.appState,
          onOpenLyrics: widget.onOpenLyrics,
        ),
      ),
    ];
  }

  Widget _sectionTitle(String text) => Padding(
        padding: const EdgeInsets.fromLTRB(18, 16, 18, 8),
        child: Text(
          text,
          style: TextStyle(
            fontSize: 20,
            fontWeight: FontWeight.w800,
            letterSpacing: -0.4,
            color: GemaColors.fg,
          ),
        ),
      );
}

class _CategoryTile extends StatelessWidget {
  final _SearchCategory category;
  final VoidCallback onTap;

  const _CategoryTile({required this.category, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return GemaBouncyTap(
      pressedScale: 0.97,
      onTap: onTap,
      child: ClipRRect(
        borderRadius: BorderRadius.circular(12),
        child: DecoratedBox(
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [
                category.color,
                Color.lerp(category.color, Colors.black, 0.38)!,
              ],
            ),
          ),
          child: Stack(
            children: [
              Positioned(
                right: -10,
                bottom: -8,
                child: Transform.rotate(
                  angle: 0.32,
                  child: Icon(
                    category.icon,
                    size: 62,
                    color: gemaAlpha(Colors.white, 0.28),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
                child: Text(
                  category.label,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                    letterSpacing: -0.2,
                    color: Colors.white,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _SearchSkeletonRow extends StatelessWidget {
  const _SearchSkeletonRow();

  @override
  Widget build(BuildContext context) {
    final c = GemaColors.fgAt(GemaColors.isDark ? 0.09 : 0.07);
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 9),
      child: Row(
        children: [
          Container(
            width: 50,
            height: 50,
            decoration: BoxDecoration(color: c, borderRadius: BorderRadius.circular(8)),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  height: 13,
                  width: 170,
                  decoration: BoxDecoration(color: c, borderRadius: BorderRadius.circular(6)),
                ),
                const SizedBox(height: 8),
                Container(
                  height: 11,
                  width: 110,
                  decoration: BoxDecoration(color: c, borderRadius: BorderRadius.circular(6)),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _SearchMessage extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final String? actionLabel;
  final VoidCallback? onAction;

  const _SearchMessage({
    required this.icon,
    required this.title,
    required this.subtitle,
    this.actionLabel,
    this.onAction,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(32, 56, 32, 24),
      child: Column(
        children: [
          Icon(icon, size: 46, color: GemaColors.fgAt(0.4)),
          const SizedBox(height: 14),
          Text(
            title,
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 20,
              fontWeight: FontWeight.w800,
              color: GemaColors.fg,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            subtitle,
            textAlign: TextAlign.center,
            style: TextStyle(fontSize: 14.5, height: 1.35, color: GemaColors.fgAt(0.56)),
          ),
          if (actionLabel != null) ...[
            const SizedBox(height: 18),
            FilledButton(
              style: FilledButton.styleFrom(
                backgroundColor: GemaColors.accent,
                padding: const EdgeInsets.symmetric(horizontal: 26, vertical: 12),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
              ),
              onPressed: onAction,
              child: Text(
                actionLabel!,
                style: const TextStyle(fontWeight: FontWeight.w800),
              ),
            ),
          ],
        ],
      ),
    );
  }
}
