import 'dart:ui' show FontFeature;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:gema_dynamic_island_player/gema_dynamic_island_player.dart';
import '../data/gema_catalog_service.dart';
import '../state/gema_app_state.dart';
import '../theme/gema_theme.dart';
import '../widgets/gema_home_widgets.dart';

/// 1:1 Apple Music Top 100 / Top 25 City / Curated Playlist Detail Screen
/// with full-bleed 4x4 luminous mosaic dissolving into rich chart-tinted body,
/// floating frosted controls, Shuffle / White Putar / + row, LAINNYA description,
/// and ranked numbered track list (`1, 2, 3, 4...`).
class ChartDetailScreen extends StatefulWidget {
  final GemaChartCollection chart;
  final GemaAppState appState;
  final VoidCallback onOpenLyrics;

  const ChartDetailScreen({
    super.key,
    required this.chart,
    required this.appState,
    required this.onOpenLyrics,
  });

  @override
  State<ChartDetailScreen> createState() => _ChartDetailScreenState();
}

class _ChartDetailScreenState extends State<ChartDetailScreen> {
  List<GemaTrack> _tracks = [];
  bool _loading = true;
  bool _descExpanded = false;
  bool _saved = false;

  static const List<List<double>> _mosaicAlpha = [
    [0.78, 0.92, 0.96, 0.85],
    [0.62, 0.86, 0.94, 0.9],
    [0.44, 0.68, 0.88, 0.92],
    [0.56, 0.76, 0.9, 0.95],
  ];

  @override
  void initState() {
    super.initState();
    _loadChart();
  }

  Future<void> _loadChart({bool force = false}) async {
    setState(() => _loading = true);
    final result = await widget.appState.catalog.fetchChartTracks(
      widget.chart,
      forceRefresh: force,
    );
    if (!mounted) return;
    setState(() {
      _tracks = result;
      _loading = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    final chart = widget.chart;
    // Angka di judul selalu sama dengan jumlah lagu yang benar-benar tampil.
    final displayTitle = _loading
        ? chart.title
        : GemaCatalogService.chartDisplayTitle(chart, _tracks.length);
    final numbered = chart.kind != 'curated';

    return Scaffold(
      backgroundColor: chart.bodyColor,
      body: AnimatedBuilder(
        animation: widget.appState,
        builder: (context, _) {
          final currentId = widget.appState.player.currentTrack?.id;
          final isChartPlaying =
              widget.appState.player.isPlaying &&
              _tracks.any((t) => t.id == currentId);

          return CustomScrollView(
            physics: kGemaPhysics,
            slivers: [
              // Full-bleed luminous mosaic / gradient header + floating frosted controls
              SliverToBoxAdapter(
                child: Stack(
                  children: [
                    // 4x4 Luminous Mosaic / City Backdrop
                    SizedBox(
                      height: 410,
                      width: double.infinity,
                      child: Stack(
                        fit: StackFit.expand,
                        children: [
                          if (chart.kind == 'top100')
                            Column(
                              children: [
                                for (var r = 0; r < 4; r++)
                                  Expanded(
                                    child: Row(
                                      children: [
                                        for (var c = 0; c < 4; c++)
                                          Expanded(
                                            child: Container(
                                              color: Color.lerp(
                                                Colors.white,
                                                chart.palette[(r + c) % chart.palette.length],
                                                _mosaicAlpha[r][c],
                                              ),
                                            ),
                                          ),
                                      ],
                                    ),
                                  ),
                              ],
                            )
                          else
                            DecoratedBox(
                              decoration: BoxDecoration(
                                gradient: LinearGradient(
                                  begin: Alignment.topLeft,
                                  end: Alignment.bottomRight,
                                  colors: [
                                    chart.palette[0],
                                    chart.palette[1],
                                    chart.bodyColor,
                                  ],
                                ),
                              ),
                            ),

                          // Smooth dissolution gradient into continuous chart bodyColor
                          DecoratedBox(
                            decoration: BoxDecoration(
                              gradient: LinearGradient(
                                begin: Alignment.topCenter,
                                end: Alignment.bottomCenter,
                                stops: const [0.0, 0.32, 0.68, 1.0],
                                colors: [
                                  gemaAlpha(Colors.black, 0.16),
                                  Colors.transparent,
                                  gemaAlpha(chart.bodyColor, 0.72),
                                  chart.bodyColor,
                                ],
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),

                    // Floating top frosted buttons + centered title + 3-button action row
                    SafeArea(
                      bottom: false,
                      child: Column(
                        children: [
                          Padding(
                            padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
                            child: Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                _FrostedCircleBtn(
                                  icon: Icons.arrow_back_rounded,
                                  onTap: () => Navigator.of(context).pop(),
                                ),
                                Row(
                                  children: [
                                    _FrostedCircleBtn(
                                      icon: Icons.share_rounded,
                                      onTap: () {
                                        Clipboard.setData(
                                          ClipboardData(
                                            text: '${chart.title} — GemaMusic',
                                          ),
                                        );
                                        ScaffoldMessenger.of(context).showSnackBar(
                                          SnackBar(
                                            content: Text('Tautan ${chart.title} disalin'),
                                            behavior: SnackBarBehavior.floating,
                                            duration: const Duration(milliseconds: 1400),
                                          ),
                                        );
                                      },
                                    ),
                                    const SizedBox(width: 10),
                                    _FrostedCircleBtn(
                                      icon: Icons.refresh_rounded,
                                      onTap: () => _loadChart(force: true),
                                    ),
                                  ],
                                ),
                              ],
                            ),
                          ),

                          const SizedBox(height: 128),

                          // Centered Apple Music Chart Lockup
                          Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 24),
                            child: Column(
                              children: [
                                Text(
                                  displayTitle,
                                  textAlign: TextAlign.center,
                                  style: const TextStyle(
                                    fontSize: 28,
                                    fontWeight: FontWeight.w800,
                                    letterSpacing: -0.7,
                                    color: Colors.white,
                                    height: 1.12,
                                  ),
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  chart.curator,
                                  style: TextStyle(
                                    fontSize: 16.5,
                                    fontWeight: FontWeight.w600,
                                    color: gemaAlpha(Colors.white, 0.92),
                                  ),
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  (_loading || _tracks.isEmpty)
                                      ? chart.updatedLabel
                                      : '${_tracks.length} lagu · ${chart.updatedLabel}',
                                  key: const ValueKey<String>('chart-count-line'),
                                  style: TextStyle(
                                    fontSize: 12.5,
                                    fontWeight: FontWeight.w500,
                                    color: gemaAlpha(Colors.white, 0.72),
                                  ),
                                ),
                              ],
                            ),
                          ),

                          const SizedBox(height: 22),

                          // Iconic 3-button centered row: Shuffle | White Putar Pill | + Save
                          Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              _FrostedCircleBtn(
                                icon: Icons.shuffle_rounded,
                                size: 48,
                                onTap: () {
                                  if (_tracks.isNotEmpty) {
                                    widget.appState.playQueue(_tracks, shuffle: true);
                                  }
                                },
                              ),
                              const SizedBox(width: 16),
                              GemaBouncyTap(
                                enableHaptic: true,
                                onTap: () {
                                  if (_tracks.isEmpty) return;
                                  if (isChartPlaying) {
                                    widget.appState.player.togglePlayPause();
                                  } else {
                                    widget.appState.playQueue(_tracks, initialIndex: 0);
                                  }
                                },
                                child: Container(
                                  height: 50,
                                  width: 174,
                                  decoration: BoxDecoration(
                                    color: Colors.white,
                                    borderRadius: BorderRadius.circular(999),
                                    boxShadow: [
                                      BoxShadow(
                                        color: gemaAlpha(Colors.black, 0.25),
                                        blurRadius: 20,
                                        offset: const Offset(0, 8),
                                      ),
                                    ],
                                  ),
                                  child: Row(
                                    mainAxisAlignment: MainAxisAlignment.center,
                                    children: [
                                      Icon(
                                        isChartPlaying
                                            ? Icons.pause_rounded
                                            : Icons.play_arrow_rounded,
                                        size: 24,
                                        color: chart.playButtonTextColor,
                                      ),
                                      const SizedBox(width: 6),
                                      Text(
                                        isChartPlaying ? 'Jeda' : 'Putar',
                                        style: TextStyle(
                                          fontSize: 16,
                                          fontWeight: FontWeight.w800,
                                          color: chart.playButtonTextColor,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                              const SizedBox(width: 16),
                              _FrostedCircleBtn(
                                icon: _saved ? Icons.check_rounded : Icons.add_rounded,
                                size: 48,
                                onTap: () {
                                  if (_tracks.isEmpty) return;
                                  if (!_saved) {
                                    widget.appState.createPlaylist(
                                      displayTitle,
                                      description: chart.description,
                                      initialTracks: _tracks,
                                    );
                                    setState(() => _saved = true);
                                  }
                                  ScaffoldMessenger.of(context).showSnackBar(
                                    SnackBar(
                                      content: Text('$displayTitle disimpan ke Pustaka'),
                                      behavior: SnackBarBehavior.floating,
                                      duration: const Duration(milliseconds: 1400),
                                    ),
                                  );
                                },
                              ),
                            ],
                          ),

                          const SizedBox(height: 22),

                          // Editorial description + LAINNYA toggle
                          Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 20),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  chart.description,
                                  maxLines: _descExpanded ? 8 : 2,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                    fontSize: 13.5,
                                    height: 1.45,
                                    color: gemaAlpha(Colors.white, 0.86),
                                  ),
                                ),
                                const SizedBox(height: 4),
                                GestureDetector(
                                  onTap: () =>
                                      setState(() => _descExpanded = !_descExpanded),
                                  child: Text(
                                    _descExpanded ? 'TUTUP' : 'LAINNYA',
                                    style: const TextStyle(
                                      fontSize: 12,
                                      fontWeight: FontWeight.w800,
                                      letterSpacing: 0.5,
                                      color: Colors.white,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 14),
                        ],
                      ),
                    ),
                  ],
                ),
              ),

              // Ranked Numbered Track List (`1, 2, 3, 4...`)
              if (_loading)
                const SliverToBoxAdapter(
                  child: Padding(
                    padding: EdgeInsets.symmetric(vertical: 48),
                    child: Center(
                      child: CircularProgressIndicator(color: Colors.white),
                    ),
                  ),
                )
              else if (_tracks.isEmpty)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 32, vertical: 40),
                    child: Column(
                      children: [
                        Text(
                          'Lagu belum bisa dimuat. Periksa koneksi lalu coba lagi.',
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            fontSize: 14,
                            height: 1.4,
                            color: gemaAlpha(Colors.white, 0.8),
                          ),
                        ),
                        const SizedBox(height: 14),
                        TextButton(
                          onPressed: () => _loadChart(force: true),
                          child: const Text(
                            'Coba lagi',
                            style: TextStyle(
                              color: Colors.white,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                )
              else
                SliverList.separated(
                  itemCount: _tracks.length,
                  separatorBuilder: (_, __) => Padding(
                    padding: EdgeInsets.only(left: numbered ? 102 : 74, right: 16),
                    child: Divider(
                      height: 1,
                      color: gemaAlpha(Colors.white, 0.14),
                    ),
                  ),
                  itemBuilder: (context, idx) {
                    final track = _tracks[idx];
                    final active = currentId == track.id;
                    final playing = active && widget.appState.player.isPlaying;

                    return InkWell(
                      onTap: () {
                        HapticFeedback.selectionClick();
                        if (active) {
                          widget.appState.player.togglePlayPause();
                        } else {
                          widget.appState.playQueue(_tracks, initialIndex: idx);
                        }
                      },
                      child: Padding(
                        padding: const EdgeInsets.fromLTRB(16, 10, 8, 10),
                        child: Row(
                          children: [
                            Stack(
                              alignment: Alignment.center,
                              children: [
                                GemaArtwork(
                                  url: track.artworkUrl,
                                  seed: track.id,
                                  width: 48,
                                  height: 48,
                                  borderRadius: 10,
                                ),
                                if (active)
                                  Container(
                                    width: 48,
                                    height: 48,
                                    decoration: BoxDecoration(
                                      color: gemaAlpha(Colors.black, 0.45),
                                      borderRadius: BorderRadius.circular(10),
                                    ),
                                    child: Icon(
                                      playing
                                          ? Icons.graphic_eq_rounded
                                          : Icons.play_arrow_rounded,
                                      color: Colors.white,
                                      size: 22,
                                    ),
                                  ),
                              ],
                            ),
                            SizedBox(
                              width: numbered ? 40 : 14,
                              child: numbered
                                  ? Text(
                                      '${idx + 1}',
                                      textAlign: TextAlign.center,
                                      style: TextStyle(
                                        fontSize: 15,
                                        fontWeight: FontWeight.w800,
                                        color: active
                                            ? Colors.white
                                            : gemaAlpha(Colors.white, 0.92),
                                        fontFeatures: const [FontFeature.tabularFigures()],
                                      ),
                                    )
                                  : null,
                            ),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    track.title,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontSize: 15.5,
                                      fontWeight: FontWeight.w700,
                                      color: Colors.white,
                                    ),
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    track.artist,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      fontSize: 13,
                                      color: gemaAlpha(Colors.white, 0.72),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            IconButton(
                              onPressed: () => showGemaTrackActionSheet(
                                context: context,
                                appState: widget.appState,
                                track: track,
                                onOpenLyrics: widget.onOpenLyrics,
                              ),
                              icon: Icon(
                                Icons.more_vert_rounded,
                                size: 20,
                                color: gemaAlpha(Colors.white, 0.8),
                              ),
                            ),
                          ],
                        ),
                      ),
                    );
                  },
                ),

              const SliverToBoxAdapter(child: SizedBox(height: 150)),
            ],
          );
        },
      ),
    );
  }
}

class _FrostedCircleBtn extends StatelessWidget {
  final IconData icon;
  final VoidCallback onTap;
  final double size;

  const _FrostedCircleBtn({
    required this.icon,
    required this.onTap,
    this.size = 42,
  });

  @override
  Widget build(BuildContext context) {
    return GemaBouncyTap(
      enableHaptic: true,
      onTap: onTap,
      child: Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: gemaAlpha(Colors.white, 0.2),
          border: Border.all(color: gemaAlpha(Colors.white, 0.2)),
        ),
        child: Icon(icon, color: Colors.white, size: size * 0.48),
      ),
    );
  }
}
