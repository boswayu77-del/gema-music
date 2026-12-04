import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:gema_dynamic_island_player/gema_dynamic_island_player.dart';
import '../data/gema_catalog_service.dart';
import '../state/gema_app_state.dart';
import '../theme/gema_theme.dart';
import 'explore_radio_library_search_screens.dart';

/// Buka halaman detail artis (dipakai dari pencarian & dari subjudul pemutar).
void openGemaArtist(
  BuildContext context,
  GemaAppState appState,
  String name, {
  String? browseId,
  String? imageUrl,
  VoidCallback? onOpenLyrics,
}) {
  final clean = name.split(',').first.split('&').first.trim();
  Navigator.of(context).push(
    MaterialPageRoute<void>(
      builder: (_) => ArtistDetailScreen(
        appState: appState,
        name: clean.isEmpty ? name : clean,
        browseId: browseId,
        imageUrl: imageUrl,
        onOpenLyrics: onOpenLyrics ?? () {},
      ),
    ),
  );
}

/// Halaman artis ala Apple Music: foto hero besar + nama, Putar/Acak, Lagu Teratas,
/// Album, Single & EP, Tentang, dan Artis Serupa.
class ArtistDetailScreen extends StatefulWidget {
  final GemaAppState appState;
  final String name;
  final String? browseId;
  final String? imageUrl;
  final VoidCallback onOpenLyrics;

  const ArtistDetailScreen({
    super.key,
    required this.appState,
    required this.name,
    required this.onOpenLyrics,
    this.browseId,
    this.imageUrl,
  });

  @override
  State<ArtistDetailScreen> createState() => _ArtistDetailScreenState();
}

class _ArtistDetailScreenState extends State<ArtistDetailScreen> {
  GemaArtistDetail? _detail;
  bool _loading = true;
  bool _failed = false;
  bool _allSongs = false;
  bool _descOpen = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failed = false;
    });
    GemaArtistDetail? d;
    try {
      d = await widget.appState.catalog
          .fetchArtistDetail(widget.name, browseId: widget.browseId)
          .timeout(const Duration(seconds: 20));
    } catch (_) {
      d = null;
    }
    if (!mounted) return;
    setState(() {
      _detail = d;
      _loading = false;
      _failed = d == null;
    });
  }

  void _play({bool shuffle = false}) {
    final songs = _detail?.topSongs ?? const <GemaTrack>[];
    if (songs.isEmpty) return;
    HapticFeedback.mediumImpact();
    widget.appState.playQueue(songs, shuffle: shuffle);
  }

  void _openAlbum(GemaAlbumCard a) {
    final id = a.browseId;
    if (id == null || id.isEmpty) return;
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => AlbumDetailScreen(
          appState: widget.appState,
          browseId: id,
          title: a.title,
          artist: _detail?.name ?? widget.name,
          imageUrl: a.imageUrl,
          onOpenLyrics: widget.onOpenLyrics,
        ),
      ),
    );
  }

  Widget _title(String text, {Widget? trailing}) => Padding(
        padding: const EdgeInsets.fromLTRB(18, 22, 18, 10),
        child: Row(
          children: [
            Expanded(
              child: Text(
                text,
                style: TextStyle(
                  fontSize: 22,
                  fontWeight: FontWeight.w800,
                  letterSpacing: -0.4,
                  color: GemaColors.fg,
                ),
              ),
            ),
            if (trailing != null) trailing,
          ],
        ),
      );

  Widget _albumRow(List<GemaAlbumCard> items) {
    return SizedBox(
      height: 214,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        physics: kGemaPhysics,
        padding: const EdgeInsets.symmetric(horizontal: 18),
        itemCount: items.length,
        separatorBuilder: (_, __) => const SizedBox(width: 14),
        itemBuilder: (context, i) {
          final a = items[i];
          return GemaBouncyTap(
            onTap: () => _openAlbum(a),
            child: SizedBox(
              width: 148,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  GemaArtwork(
                    url: a.imageUrl,
                    seed: a.title,
                    width: 148,
                    height: 148,
                    borderRadius: 10,
                  ),
                  const SizedBox(height: 8),
                  Text(
                    a.title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                      color: GemaColors.fg,
                    ),
                  ),
                  Text(
                    a.subtitle,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(fontSize: 12.5, color: GemaColors.fgAt(0.55)),
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final d = _detail;
    final name = d?.name ?? widget.name;
    final heroUrl = d?.imageUrl ?? widget.imageUrl;
    final songs = d?.topSongs ?? const <GemaTrack>[];
    final shown = _allSongs ? songs : songs.take(5).toList();
    final hasTrack = widget.appState.player.currentTrack != null;

    return Scaffold(
      backgroundColor: GemaColors.bg,
      body: CustomScrollView(
        physics: kGemaPhysics,
        slivers: [
          SliverAppBar(
            pinned: true,
            stretch: true,
            expandedHeight: 400,
            backgroundColor: GemaColors.bg,
            surfaceTintColor: Colors.transparent,
            elevation: 0,
            leading: Padding(
              padding: const EdgeInsets.all(6),
              child: GemaBouncyTap(
                onTap: () => Navigator.of(context).pop(),
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: gemaAlpha(Colors.black, 0.4),
                  ),
                  child: const Icon(Icons.arrow_back_ios_new_rounded, size: 18, color: Colors.white),
                ),
              ),
            ),
            flexibleSpace: FlexibleSpaceBar(
              stretchModes: const [StretchMode.zoomBackground],
              titlePadding: const EdgeInsetsDirectional.only(start: 18, bottom: 14, end: 18),
              expandedTitleScale: 1.7,
              title: Text(
                name,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 20,
                  fontWeight: FontWeight.w800,
                  letterSpacing: -0.5,
                  color: GemaColors.fg,
                ),
              ),
              background: Stack(
                fit: StackFit.expand,
                children: [
                  GemaArtwork(
                    url: heroUrl,
                    seed: name,
                    width: double.infinity,
                    height: 400,
                    borderRadius: 0,
                  ),
                  if (heroUrl != null && heroUrl.isNotEmpty)
                    Image.network(
                      GemaCatalogService.hdImageUrl(heroUrl, size: 1200),
                      fit: BoxFit.cover,
                      alignment: Alignment.topCenter,
                      gaplessPlayback: true,
                      frameBuilder: (c, child, frame, sync) => AnimatedOpacity(
                        opacity: (frame != null || sync) ? 1 : 0,
                        duration: const Duration(milliseconds: 350),
                        child: child,
                      ),
                      errorBuilder: (_, __, ___) => const SizedBox.shrink(),
                    ),
                  DecoratedBox(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.topCenter,
                        end: Alignment.bottomCenter,
                        stops: const [0.0, 0.45, 1.0],
                        colors: [
                          gemaAlpha(Colors.black, 0.28),
                          Colors.transparent,
                          GemaColors.bg,
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),

          if (_loading)
            const SliverToBoxAdapter(
              child: Padding(
                padding: EdgeInsets.symmetric(vertical: 60),
                child: Center(child: CircularProgressIndicator(strokeWidth: 2.4)),
              ),
            )
          else if (_failed)
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 48),
                child: Column(
                  children: [
                    Text(
                      'Detail artis tidak bisa dimuat.',
                      style: TextStyle(fontSize: 15, color: GemaColors.fgAt(0.7)),
                    ),
                    const SizedBox(height: 14),
                    GemaBouncyTap(
                      onTap: _load,
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 11),
                        decoration: BoxDecoration(
                          color: GemaColors.accent,
                          borderRadius: BorderRadius.circular(22),
                        ),
                        child: const Text(
                          'Coba lagi',
                          style: TextStyle(fontWeight: FontWeight.w700, color: Colors.white),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            )
          else ...[
            if ((d?.stat ?? '').isNotEmpty)
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(18, 0, 18, 0),
                  child: Text(
                    d!.stat,
                    style: TextStyle(fontSize: 13.5, color: GemaColors.fgAt(0.6)),
                  ),
                ),
              ),
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(18, 14, 18, 0),
                child: Row(
                  children: [
                    Expanded(
                      child: GemaBouncyTap(
                        onTap: () => _play(),
                        child: Container(
                          height: 48,
                          decoration: BoxDecoration(
                            color: GemaColors.fgAt(0.1),
                            borderRadius: BorderRadius.circular(14),
                          ),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Icon(Icons.play_arrow_rounded, color: GemaColors.accent, size: 26),
                              const SizedBox(width: 4),
                              Text(
                                'Putar',
                                style: TextStyle(
                                  fontSize: 16,
                                  fontWeight: FontWeight.w700,
                                  color: GemaColors.accent,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: GemaBouncyTap(
                        onTap: () => _play(shuffle: true),
                        child: Container(
                          height: 48,
                          decoration: BoxDecoration(
                            color: GemaColors.fgAt(0.1),
                            borderRadius: BorderRadius.circular(14),
                          ),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Icon(Icons.shuffle_rounded, color: GemaColors.accent, size: 22),
                              const SizedBox(width: 6),
                              Text(
                                'Acak',
                                style: TextStyle(
                                  fontSize: 16,
                                  fontWeight: FontWeight.w700,
                                  color: GemaColors.accent,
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

            if (songs.isNotEmpty) ...[
              SliverToBoxAdapter(
                child: _title(
                  'Lagu Teratas',
                  trailing: songs.length > 5
                      ? GestureDetector(
                          onTap: () => setState(() => _allSongs = !_allSongs),
                          child: Text(
                            _allSongs ? 'Ciutkan' : 'Lihat Semua',
                            style: TextStyle(
                              fontSize: 15,
                              fontWeight: FontWeight.w600,
                              color: GemaColors.accent,
                            ),
                          ),
                        )
                      : null,
                ),
              ),
              SliverList.separated(
                itemCount: shown.length,
                separatorBuilder: (_, __) => Padding(
                  padding: const EdgeInsets.only(left: 80, right: 18),
                  child: Divider(height: 1, thickness: 0.5, color: GemaColors.hairline),
                ),
                itemBuilder: (context, i) => GemaTrackTile(
                  track: shown[i],
                  queueContext: songs,
                  appState: widget.appState,
                  onOpenLyrics: widget.onOpenLyrics,
                ),
              ),
            ],

            if ((d?.albums ?? const []).isNotEmpty) ...[
              SliverToBoxAdapter(child: _title('Album')),
              SliverToBoxAdapter(child: _albumRow(d!.albums)),
            ],
            if ((d?.singles ?? const []).isNotEmpty) ...[
              SliverToBoxAdapter(child: _title('Single & EP')),
              SliverToBoxAdapter(child: _albumRow(d!.singles)),
            ],

            if ((d?.description ?? '').isNotEmpty) ...[
              SliverToBoxAdapter(child: _title('Tentang $name')),
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 18),
                  child: GestureDetector(
                    onTap: () => setState(() => _descOpen = !_descOpen),
                    child: Container(
                      padding: const EdgeInsets.all(16),
                      decoration: BoxDecoration(
                        color: GemaColors.fgAt(0.07),
                        borderRadius: BorderRadius.circular(16),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          AnimatedSize(
                            duration: const Duration(milliseconds: 260),
                            curve: Curves.easeOutCubic,
                            alignment: Alignment.topCenter,
                            child: Text(
                              d!.description,
                              maxLines: _descOpen ? null : 5,
                              overflow: _descOpen ? TextOverflow.visible : TextOverflow.ellipsis,
                              style: TextStyle(
                                fontSize: 14.5,
                                height: 1.45,
                                color: GemaColors.fgAt(0.82),
                              ),
                            ),
                          ),
                          const SizedBox(height: 8),
                          Text(
                            _descOpen ? 'Sembunyikan' : 'Selengkapnya',
                            style: TextStyle(
                              fontSize: 13.5,
                              fontWeight: FontWeight.w700,
                              color: GemaColors.accent,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ],

            if ((d?.similar ?? const []).isNotEmpty) ...[
              SliverToBoxAdapter(child: _title('Artis Serupa')),
              SliverToBoxAdapter(
                child: SizedBox(
                  height: 136,
                  child: ListView.separated(
                    scrollDirection: Axis.horizontal,
                    physics: kGemaPhysics,
                    padding: const EdgeInsets.symmetric(horizontal: 18),
                    itemCount: d!.similar.length,
                    separatorBuilder: (_, __) => const SizedBox(width: 16),
                    itemBuilder: (context, i) {
                      final a = d.similar[i];
                      return GemaBouncyTap(
                        onTap: () => openGemaArtist(
                          context,
                          widget.appState,
                          a.name,
                          browseId: a.browseId,
                          imageUrl: a.imageUrl,
                          onOpenLyrics: widget.onOpenLyrics,
                        ),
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
                            ],
                          ),
                        ),
                      );
                    },
                  ),
                ),
              ),
            ],
          ],

          SliverToBoxAdapter(child: SizedBox(height: hasTrack ? 150 : 60)),
        ],
      ),
    );
  }
}

/// Detail album: cover besar, judul, artis, Putar/Acak, dan daftar lagu bernomor.
class AlbumDetailScreen extends StatefulWidget {
  final GemaAppState appState;
  final String browseId;
  final String title;
  final String artist;
  final String? imageUrl;
  final VoidCallback onOpenLyrics;

  const AlbumDetailScreen({
    super.key,
    required this.appState,
    required this.browseId,
    required this.title,
    required this.artist,
    required this.onOpenLyrics,
    this.imageUrl,
  });

  @override
  State<AlbumDetailScreen> createState() => _AlbumDetailScreenState();
}

class _AlbumDetailScreenState extends State<AlbumDetailScreen> {
  GemaAlbumDetail? _album;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    GemaAlbumDetail? a;
    try {
      a = await widget.appState.catalog
          .fetchAlbumDetail(
            widget.browseId,
            fallbackTitle: widget.title,
            fallbackArtist: widget.artist,
            fallbackImage: widget.imageUrl,
          )
          .timeout(const Duration(seconds: 20));
    } catch (_) {
      a = null;
    }
    if (!mounted) return;
    setState(() {
      _album = a;
      _loading = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    final a = _album;
    final tracks = a?.tracks ?? const <GemaTrack>[];
    final img = a?.imageUrl ?? widget.imageUrl;
    final hasTrack = widget.appState.player.currentTrack != null;

    return Scaffold(
      backgroundColor: GemaColors.bg,
      appBar: AppBar(
        backgroundColor: GemaColors.bg,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        leading: IconButton(
          icon: Icon(Icons.arrow_back_ios_new_rounded, size: 20, color: GemaColors.fg),
          onPressed: () => Navigator.of(context).pop(),
        ),
      ),
      body: CustomScrollView(
        physics: kGemaPhysics,
        slivers: [
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(40, 4, 40, 0),
              child: Column(
                children: [
                  DecoratedBox(
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(12),
                      boxShadow: [
                        BoxShadow(
                          color: GemaColors.shadow,
                          blurRadius: 28,
                          offset: const Offset(0, 14),
                        ),
                      ],
                    ),
                    child: GemaArtwork(
                      url: img,
                      seed: widget.title,
                      width: 250,
                      height: 250,
                      borderRadius: 12,
                    ),
                  ),
                  const SizedBox(height: 18),
                  Text(
                    a?.title ?? widget.title,
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontSize: 22,
                      fontWeight: FontWeight.w800,
                      letterSpacing: -0.4,
                      color: GemaColors.fg,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    (a?.artist.isNotEmpty ?? false) ? a!.artist : widget.artist,
                    style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w500,
                      color: GemaColors.accent,
                    ),
                  ),
                  if ((a?.subtitle ?? '').isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.only(top: 4),
                      child: Text(
                        a!.subtitle,
                        textAlign: TextAlign.center,
                        style: TextStyle(fontSize: 12.5, color: GemaColors.fgAt(0.5)),
                      ),
                    ),
                ],
              ),
            ),
          ),
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(18, 18, 18, 8),
              child: Row(
                children: [
                  for (final shuffle in const [false, true]) ...[
                    if (shuffle) const SizedBox(width: 12),
                    Expanded(
                      child: GemaBouncyTap(
                        onTap: () {
                          if (tracks.isEmpty) return;
                          HapticFeedback.mediumImpact();
                          widget.appState.playQueue(tracks, shuffle: shuffle);
                        },
                        child: Container(
                          height: 48,
                          decoration: BoxDecoration(
                            color: GemaColors.fgAt(0.1),
                            borderRadius: BorderRadius.circular(14),
                          ),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Icon(
                                shuffle ? Icons.shuffle_rounded : Icons.play_arrow_rounded,
                                color: GemaColors.accent,
                                size: shuffle ? 22 : 26,
                              ),
                              const SizedBox(width: 5),
                              Text(
                                shuffle ? 'Acak' : 'Putar',
                                style: TextStyle(
                                  fontSize: 16,
                                  fontWeight: FontWeight.w700,
                                  color: GemaColors.accent,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
          if (_loading)
            const SliverToBoxAdapter(
              child: Padding(
                padding: EdgeInsets.symmetric(vertical: 40),
                child: Center(child: CircularProgressIndicator(strokeWidth: 2.4)),
              ),
            )
          else if (tracks.isEmpty)
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.all(32),
                child: Center(
                  child: Text(
                    'Daftar lagu album tidak tersedia.',
                    style: TextStyle(color: GemaColors.fgAt(0.6)),
                  ),
                ),
              ),
            )
          else
            SliverList.separated(
              itemCount: tracks.length,
              separatorBuilder: (_, __) => Padding(
                padding: const EdgeInsets.only(left: 80, right: 18),
                child: Divider(height: 1, thickness: 0.5, color: GemaColors.hairline),
              ),
              itemBuilder: (context, i) => GemaTrackTile(
                track: tracks[i],
                queueContext: tracks,
                appState: widget.appState,
                onOpenLyrics: widget.onOpenLyrics,
                rank: i + 1,
              ),
            ),
          SliverToBoxAdapter(child: SizedBox(height: hasTrack ? 150 : 60)),
        ],
      ),
    );
  }
}
