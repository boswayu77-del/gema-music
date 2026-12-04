import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:gema_dynamic_island_player/gema_dynamic_island_player.dart';
import 'data/gema_catalog_service.dart';
import 'screens/chart_detail_screen.dart';
import 'screens/explore_radio_library_search_screens.dart';
import 'screens/full_screen_player_sheet.dart';
import 'screens/home_screen.dart';
import 'screens/splash_screen.dart';
import 'state/gema_app_state.dart';
import 'theme/gema_theme.dart';
import 'update/gema_updater.dart';
import 'widgets/gema_bottom_chrome.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: Colors.transparent,
      statusBarIconBrightness: Brightness.light,
      systemNavigationBarColor: Colors.transparent,
      systemNavigationBarIconBrightness: Brightness.light,
      systemNavigationBarContrastEnforced: false,
    ),
  );
  runApp(const GemaMusicFlutterApp());
}

/// Aplikasi GemaMusic: Apple Music style, liquid glass, tema putih/hitam,
/// ditenagai service Kotlin Media3 native.
class GemaMusicFlutterApp extends StatefulWidget {
  const GemaMusicFlutterApp({super.key});

  @override
  State<GemaMusicFlutterApp> createState() => _GemaMusicFlutterAppState();
}

class _GemaMusicFlutterAppState extends State<GemaMusicFlutterApp>
    with WidgetsBindingObserver, SingleTickerProviderStateMixin {
  final GemaAppState _appState = GemaAppState();
  final GlobalKey<NavigatorState> _navKey = GlobalKey<NavigatorState>();
  bool _showSplash = true;
  StreamSubscription<String>? _commandSub;

  // Fade halus saat tema diganti putih <-> hitam.
  late final AnimationController _themeFade = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 420),
    value: 1.0,
  );
  bool? _lastDark;
  Color _fadeFrom = GemaColors.darkBg;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    // Next/Previous dari notifikasi & island melayang -> antrean dikelola di Dart.
    _commandSub = _appState.player.commands.listen((cmd) {
      if (cmd == 'next') {
        _appState.nextInQueue();
      } else if (cmd == 'previous') {
        _appState.previousInQueue();
      }
    });
    Future<void>.delayed(const Duration(milliseconds: 1200), () {
      if (mounted) setState(() => _showSplash = false);
    });
    // Cek update otomatis setelah splash selesai.
    Future<void>.delayed(const Duration(milliseconds: 2500), () {
      final ctx = _navKey.currentContext;
      if (mounted && ctx != null) GemaUpdater.checkAndPrompt(ctx);
    });
  }

  @override
  void didChangePlatformBrightness() {
    if (_appState.themePref == GemaThemePref.system && mounted) {
      setState(() {});
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _commandSub?.cancel();
    _themeFade.dispose();
    _appState.dispose();
    super.dispose();
  }

  bool get _isDark {
    switch (_appState.themePref) {
      case GemaThemePref.light:
        return false;
      case GemaThemePref.dark:
        return true;
      case GemaThemePref.system:
        return WidgetsBinding.instance.platformDispatcher.platformBrightness ==
            Brightness.dark;
    }
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _appState,
      builder: (context, _) {
        final dark = _isDark;
        if (_lastDark != null && _lastDark != dark) {
          _fadeFrom = _lastDark! ? GemaColors.darkBg : GemaColors.lightBg;
          _themeFade.forward(from: 0);
        }
        _lastDark = dark;
        GemaColors.isDark = dark;

        final overlay = SystemUiOverlayStyle(
          statusBarColor: Colors.transparent,
          statusBarIconBrightness: dark ? Brightness.light : Brightness.dark,
          statusBarBrightness: dark ? Brightness.dark : Brightness.light,
          systemNavigationBarColor: Colors.transparent,
          systemNavigationBarIconBrightness:
              dark ? Brightness.light : Brightness.dark,
          systemNavigationBarContrastEnforced: false,
        );

        return MaterialApp(
          debugShowCheckedModeBanner: false,
          title: 'GemaMusic',
          theme: buildGemaTheme(dark),
          scrollBehavior: const GemaScrollBehavior(),
          navigatorKey: _navKey,
          builder: (context, child) {
            final mq = MediaQuery.of(context);
            return AnnotatedRegion<SystemUiOverlayStyle>(
              value: overlay,
              child: MediaQuery(
                // Batasi skala font sistem supaya layout tetap rapi di semua device.
                data: mq.copyWith(
                  textScaler: mq.textScaler.clamp(
                    minScaleFactor: 0.9,
                    maxScaleFactor: 1.15,
                  ),
                ),
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    GemaDynamicIslandOverlay(
                      controller: _appState.player,
                      visible: !_appState.fullPlayerOpen,
                      accentColor: GemaColors.accent,
                      // Mode Lirik & Karaoke di kartu island memakai sumber lirik yang sama
                      // dengan pemutar layar penuh (LRCLIB, sudah ter-cache di katalog).
                      lyricsLoader: (track) async {
                        final res = await _appState.catalog.fetchSyncedLyrics(track);
                        return GemaIslandLyrics(
                          synced: res.synced,
                          lines: [
                            for (final l in res.lines)
                              GemaIslandLyricLine(
                                timeSec: l.timeSec,
                                text: l.text,
                                isInterlude: l.isInterlude,
                              ),
                          ],
                        );
                      },
                      lyricOffsetProvider: () => _appState.lyricOffset,
                      onOpenFullPlayer: () {
                        final ctx = _navKey.currentContext;
                        if (ctx != null) showGemaFullScreenPlayer(ctx, _appState);
                      },
                      onOpenLyrics: () {
                        final ctx = _navKey.currentContext;
                        if (ctx != null) {
                          showGemaFullScreenPlayer(ctx, _appState, initialTab: 1);
                        }
                      },
                      child: child ?? const SizedBox.shrink(),
                    ),
                    AnimatedBuilder(
                      animation: _themeFade,
                      builder: (context, _) {
                        if (_themeFade.isCompleted) return const SizedBox.shrink();
                        final t = Curves.easeInOut.transform(_themeFade.value);
                        return IgnorePointer(
                          child: Opacity(
                            opacity: 1 - t,
                            child: ColoredBox(color: _fadeFrom),
                          ),
                        );
                      },
                    ),
                  ],
                ),
              ),
            );
          },
          home: AnimatedSwitcher(
            duration: const Duration(milliseconds: 700),
            switchInCurve: Curves.easeOutCubic,
            switchOutCurve: Curves.easeInCubic,
            transitionBuilder: (child, anim) => FadeTransition(
              opacity: anim,
              child: ScaleTransition(
                scale: Tween<double>(begin: 0.985, end: 1.0).animate(anim),
                child: child,
              ),
            ),
            child: _showSplash
                ? const GemaSplashScreen(key: ValueKey<String>('splash'))
                : _GemaMainShell(
                    key: const ValueKey<String>('shell'),
                    appState: _appState,
                  ),
          ),
        );
      },
    );
  }
}

class _GemaMainShell extends StatefulWidget {
  final GemaAppState appState;

  const _GemaMainShell({super.key, required this.appState});

  @override
  State<_GemaMainShell> createState() => _GemaMainShellState();
}

class _GemaMainShellState extends State<_GemaMainShell> {
  int _currentTab = 0;
  String _searchSeed = '';

  void _switchTab(int index) {
    setState(() => _currentTab = index.clamp(0, 4));
  }

  void _openSearchForArtist(String artistName) {
    setState(() {
      _searchSeed = artistName;
      _currentTab = 4;
    });
  }

  void _openChart(GemaChartCollection chart) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => ChartDetailScreen(
          chart: chart,
          appState: widget.appState,
          onOpenLyrics: () => showGemaFullScreenPlayer(
            context,
            widget.appState,
            initialTab: 1,
          ),
        ),
      ),
    );
  }

  void _openReplaySheet() {
    final app = widget.appState;
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: Colors.transparent,
      isScrollControlled: true,
      builder: (ctx) {
        final topPlayed = List<GemaTrack>.from(app.recentlyPlayed)
          ..sort(
            (a, b) => (app.playCounts[b.id] ?? 0)
                .compareTo(app.playCounts[a.id] ?? 0),
          );

        return SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
            child: GemaGlassSurface(
              borderRadius: 28,
              blurSigma: 24,
              padding: const EdgeInsets.all(20),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          'Replay Statistik',
                          style: TextStyle(
                            fontSize: 22,
                            fontWeight: FontWeight.w800,
                            color: GemaColors.fg,
                          ),
                        ),
                      ),
                      IconButton(
                        onPressed: () => Navigator.pop(ctx),
                        icon: Icon(Icons.close_rounded, color: GemaColors.fgAt(0.70)),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      _StatTile(
                        value: '${app.totalPlayCount}',
                        label: 'Total Putar',
                      ),
                      const SizedBox(width: 10),
                      _StatTile(
                        value: '${app.favorites.length}',
                        label: 'Favorit',
                      ),
                      const SizedBox(width: 10),
                      _StatTile(
                        value: '${app.playlists.length}',
                        label: 'Playlist',
                      ),
                    ],
                  ),
                  if (topPlayed.isNotEmpty) ...[
                    const SizedBox(height: 18),
                    Text(
                      'Paling Sering Diputar',
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                        color: GemaColors.fgAt(0.70),
                      ),
                    ),
                    const SizedBox(height: 8),
                    for (final t in topPlayed.take(3))
                      ListTile(
                        dense: true,
                        contentPadding: EdgeInsets.zero,
                        leading: GemaArtwork(
                          url: t.artworkUrl,
                          seed: t.id,
                          width: 42,
                          height: 42,
                          borderRadius: 10,
                        ),
                        title: Text(
                          t.title,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontWeight: FontWeight.w700,
                            color: GemaColors.fg,
                          ),
                        ),
                        subtitle: Text(
                          t.artist,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(color: gemaAlpha(GemaColors.fg, 0.56)),
                        ),
                        trailing: Text(
                          '${app.playCounts[t.id] ?? 1}x',
                          style: const TextStyle(
                            fontWeight: FontWeight.w800,
                            color: GemaColors.accent,
                          ),
                        ),
                      ),
                  ],
                ],
              ),
            ),
          ),
        );
      },
    );
  }

  void _openSettingsSheet() {
    final app = widget.appState;
    final urlController = TextEditingController(text: app.catalog.customServerUrl);

    showModalBottomSheet<void>(
      context: context,
      backgroundColor: Colors.transparent,
      isScrollControlled: true,
      builder: (ctx) {
        return StatefulBuilder(
          builder: (ctx, setModalState) {
            return SafeArea(
              child: Padding(
                padding: EdgeInsets.fromLTRB(
                  12,
                  0,
                  12,
                  MediaQuery.viewInsetsOf(ctx).bottom + 12,
                ),
                child: GemaGlassSurface(
                  borderRadius: 28,
                  blurSigma: 24,
                  padding: const EdgeInsets.all(20),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              'Pengaturan',
                              style: TextStyle(
                                fontSize: 20,
                                fontWeight: FontWeight.w800,
                                color: GemaColors.fg,
                              ),
                            ),
                          ),
                          IconButton(
                            onPressed: () => Navigator.pop(ctx),
                            icon: Icon(
                              Icons.close_rounded,
                              color: GemaColors.fgAt(0.70),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 10),
                      Text(
                        'Tema Aplikasi',
                        style: TextStyle(
                          fontWeight: FontWeight.w700,
                          color: GemaColors.fg,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        'Pilih tampilan liquid glass putih atau hitam.',
                        style: TextStyle(
                          fontSize: 12.5,
                          color: GemaColors.fgAt(0.56),
                        ),
                      ),
                      const SizedBox(height: 12),
                      _ThemePicker(
                        value: app.themePref,
                        onChanged: (v) {
                          app.setThemePref(v);
                          setModalState(() {});
                        },
                      ),
                      const SizedBox(height: 16),
                      _OverlaySettingsRow(controller: app.player),
                      const SizedBox(height: 16),
                      Text(
                        'Server Audio Penuh (Opsional)',
                        style: TextStyle(
                          fontSize: 13.5,
                          fontWeight: FontWeight.w700,
                          color: GemaColors.fg,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        'Kosongkan untuk streaming instan bawaan. Isi URL server GemaMusic Next.js milikmu untuk stream full-length.',
                        style: TextStyle(
                          fontSize: 12,
                          color: gemaAlpha(GemaColors.fg, 0.55),
                        ),
                      ),
                      const SizedBox(height: 10),
                      TextField(
                        controller: urlController,
                        style: TextStyle(color: GemaColors.fg, fontSize: 14),
                        decoration: InputDecoration(
                          hintText: 'https://server-gemamusic-kamu.com',
                          hintStyle: TextStyle(
                            color: gemaAlpha(GemaColors.fg, 0.36),
                          ),
                          filled: true,
                          fillColor: gemaAlpha(GemaColors.fg, 0.08),
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(14),
                            borderSide: BorderSide.none,
                          ),
                        ),
                      ),
                      const SizedBox(height: 14),
                      SizedBox(
                        width: double.infinity,
                        child: FilledButton(
                          style: FilledButton.styleFrom(
                            backgroundColor: GemaColors.accent,
                            padding: const EdgeInsets.symmetric(vertical: 13),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(14),
                            ),
                          ),
                          onPressed: () {
                            app.setServerUrl(urlController.text);
                            Navigator.pop(ctx);
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(
                                content: Text('Pengaturan disimpan & katalog diperbarui'),
                                behavior: SnackBarBehavior.floating,
                              ),
                            );
                          },
                          child: const Text(
                            'Simpan Pengaturan',
                            style: TextStyle(fontWeight: FontWeight.w800),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            );
          },
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final app = widget.appState;
    final currentTrack = app.player.currentTrack;

    // Keyboard terbuka (mis. di tab Cari): dock & mini-player disembunyikan seperti Apple Music.
    final keyboardOpen = MediaQuery.viewInsetsOf(context).bottom > 0;

    return Scaffold(
      backgroundColor: GemaColors.bg,
      resizeToAvoidBottomInset: false,
      body: Stack(
        fit: StackFit.expand,
        children: [
          // Latar ringan: warna artwork di-decode super kecil lalu diregangkan (tanpa blur GPU).
          if (currentTrack?.artworkUrl != null)
            Positioned(
              left: 0,
              right: 0,
              top: 0,
              height: 300,
              child: IgnorePointer(
                child: ShaderMask(
                  blendMode: BlendMode.dstIn,
                  shaderCallback: (rect) => const LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: [Color(0x38FFFFFF), Color(0x00FFFFFF)],
                  ).createShader(rect),
                  child: GemaBlurBackdrop(url: currentTrack!.artworkUrl),
                ),
              ),
            ),

          // 5-Tab Smooth Animated Workspace (`Beranda`, `Baru`, `Radio`, `Perpus`, `Cari`)
          _GemaTabStack(
            index: _currentTab,
            onIndexChanged: (i) => setState(() => _currentTab = i.clamp(0, 4)),
            children: [
              HomeScreen(
                appState: app,
                onOpenChart: _openChart,
                onSwitchTab: _switchTab,
                onSearchArtist: _openSearchForArtist,
                onOpenLyrics: () => showGemaFullScreenPlayer(
                  context,
                  app,
                  initialTab: 1,
                ),
                onOpenReplay: _openReplaySheet,
                onOpenSettings: _openSettingsSheet,
              ),
              ExploreScreen(
                appState: app,
                onOpenChart: _openChart,
                onOpenLyrics: () => showGemaFullScreenPlayer(
                  context,
                  app,
                  initialTab: 1,
                ),
              ),
              RadioScreen(appState: app),
              LibraryScreen(
                appState: app,
                onOpenLyrics: () => showGemaFullScreenPlayer(
                  context,
                  app,
                  initialTab: 1,
                ),
                onOpenReplay: _openReplaySheet,
              ),
              SearchScreen(
                appState: app,
                initialQuery: _searchSeed,
                onOpenLyrics: () => showGemaFullScreenPlayer(
                  context,
                  app,
                  initialTab: 1,
                ),
              ),
            ],
          ),

          // Floating Liquid Glass Mini-Player + 5-Tab Bottom Capsule Dock
          if (!keyboardOpen)
          Positioned(
            left: 0,
            right: 0,
            bottom: 0,
            child: SafeArea(
              top: false,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  AnimatedSwitcher(
                    duration: const Duration(milliseconds: 280),
                    switchInCurve: Curves.easeOutCubic,
                    switchOutCurve: Curves.easeInCubic,
                    transitionBuilder: (child, anim) => SlideTransition(
                      position: Tween<Offset>(
                        begin: const Offset(0, 0.35),
                        end: Offset.zero,
                      ).animate(anim),
                      child: FadeTransition(opacity: anim, child: child),
                    ),
                    child: currentTrack != null
                        ? Padding(
                            key: const ValueKey<String>('mini-bar'),
                            padding: const EdgeInsets.only(bottom: 8),
                            child: GemaMiniPlayerBar(
                              appState: app,
                              onOpenFullPlayer: () =>
                                  showGemaFullScreenPlayer(context, app),
                            ),
                          )
                        : const SizedBox.shrink(key: ValueKey<String>('no-mini')),
                  ),
                  GemaBottomGlassDock(
                    currentIndex: _currentTab,
                    onSelectTab: _switchTab,
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _StatTile extends StatelessWidget {
  final String value;
  final String label;

  const _StatTile({required this.value, required this.label});

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 14),
        decoration: BoxDecoration(
          color: gemaAlpha(GemaColors.fg, 0.07),
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: gemaAlpha(GemaColors.fg, 0.1)),
        ),
        child: Column(
          children: [
            Text(
              value,
              style: TextStyle(
                fontSize: 22,
                fontWeight: FontWeight.w800,
                color: GemaColors.fg,
              ),
            ),
            const SizedBox(height: 2),
            Text(
              label,
              style: TextStyle(
                fontSize: 11.5,
                color: gemaAlpha(GemaColors.fg, 0.56),
              ),
            ),
          ],
        ),
      ),
    );
  }
}


/// Tab malas (lazy): tab baru dibangun saat pertama dikunjungi lalu tetap hidup
/// (scroll & state terjaga). Tab yang tidak aktif tidak di-paint & tidak menjalankan ticker.
class _GemaTabStack extends StatefulWidget {
  final int index;
  final List<Widget> children;
  final ValueChanged<int> onIndexChanged;

  const _GemaTabStack({
    required this.index,
    required this.children,
    required this.onIndexChanged,
  });

  @override
  State<_GemaTabStack> createState() => _GemaTabStackState();
}

/// Halaman tab bisa digeser (tekan lalu geser) dan berganti dengan animasi slide halus.
/// Tiap halaman dijaga hidup (keep-alive) sehingga tidak dibangun ulang saat kembali.
class _GemaTabStackState extends State<_GemaTabStack> {
  late final PageController _pc = PageController(initialPage: widget.index);
  bool _programmatic = false;

  @override
  void didUpdateWidget(covariant _GemaTabStack old) {
    super.didUpdateWidget(old);
    if (old.index != widget.index && _pc.hasClients) {
      final cur = (_pc.page ?? old.index.toDouble()).round();
      if (cur == widget.index) return;
      final far = (widget.index - cur).abs() > 1;
      _programmatic = true;
      if (far) {
        // Lompat jauh: langsung pindah (tanpa membangun halaman di antaranya).
        _pc.jumpToPage(widget.index);
        _programmatic = false;
      } else {
        _pc
            .animateToPage(
              widget.index,
              duration: const Duration(milliseconds: 320),
              curve: Curves.easeOutCubic,
            )
            .whenComplete(() => _programmatic = false);
      }
    }
  }

  @override
  void dispose() {
    _pc.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return PageView.builder(
      controller: _pc,
      physics: const BouncingScrollPhysics(parent: PageScrollPhysics()),
      itemCount: widget.children.length,
      onPageChanged: (i) {
        if (!_programmatic && i != widget.index) widget.onIndexChanged(i);
      },
      itemBuilder: (context, i) => _KeepAlivePage(
        child: RepaintBoundary(
          child: Align(
            alignment: Alignment.topCenter,
            child: ConstrainedBox(
              constraints: const BoxConstraints(
                maxWidth: GemaLayout.maxContentWidth + 140,
              ),
              child: widget.children[i],
            ),
          ),
        ),
      ),
    );
  }
}

class _KeepAlivePage extends StatefulWidget {
  final Widget child;
  const _KeepAlivePage({required this.child});

  @override
  State<_KeepAlivePage> createState() => _KeepAlivePageState();
}

class _KeepAlivePageState extends State<_KeepAlivePage>
    with AutomaticKeepAliveClientMixin {
  @override
  bool get wantKeepAlive => true;

  @override
  Widget build(BuildContext context) {
    super.build(context);
    return widget.child;
  }
}

/// Pemilih tema: Putih / Hitam / Otomatis dengan indikator geser halus.
class _ThemePicker extends StatelessWidget {
  final GemaThemePref value;
  final ValueChanged<GemaThemePref> onChanged;

  const _ThemePicker({required this.value, required this.onChanged});

  static const _opts = <({GemaThemePref pref, String label, IconData icon})>[
    (pref: GemaThemePref.light, label: 'Putih', icon: Icons.light_mode_rounded),
    (pref: GemaThemePref.dark, label: 'Hitam', icon: Icons.dark_mode_rounded),
    (pref: GemaThemePref.system, label: 'Otomatis', icon: Icons.brightness_auto_rounded),
  ];

  @override
  Widget build(BuildContext context) {
    final idx = _opts.indexWhere((o) => o.pref == value);
    return Container(
      height: 48,
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: GemaColors.fgAt(0.08),
        borderRadius: BorderRadius.circular(16),
      ),
      child: Stack(
        children: [
          AnimatedAlign(
            duration: const Duration(milliseconds: 320),
            curve: Curves.easeOutCubic,
            alignment: Alignment(-1.0 + idx, 0.0),
            child: FractionallySizedBox(
              widthFactor: 1 / 3,
              heightFactor: 1,
              child: DecoratedBox(
                decoration: BoxDecoration(
                  color: GemaColors.isDark
                      ? gemaAlpha(Colors.white, 0.18)
                      : Colors.white,
                  borderRadius: BorderRadius.circular(12),
                  boxShadow: [
                    BoxShadow(
                      color: gemaAlpha(Colors.black, 0.12),
                      blurRadius: 8,
                      offset: const Offset(0, 2),
                    ),
                  ],
                ),
              ),
            ),
          ),
          Row(
            children: [
              for (final o in _opts)
                Expanded(
                  child: GemaBouncyTap(
                    pressedScale: 0.95,
                    enableHaptic: true,
                    onTap: () => onChanged(o.pref),
                    child: Center(
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(
                            o.icon,
                            size: 17,
                            color: o.pref == value
                                ? GemaColors.accent
                                : GemaColors.fgAt(0.6),
                          ),
                          const SizedBox(width: 6),
                          Text(
                            o.label,
                            style: TextStyle(
                              fontSize: 12.5,
                              fontWeight: FontWeight.w700,
                              color: o.pref == value
                                  ? GemaColors.fg
                                  : GemaColors.fgAt(0.6),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }
}


/// Pengaturan Dynamic Island melayang di luar aplikasi (izin "Tampil di atas aplikasi lain").
class _OverlaySettingsRow extends StatefulWidget {
  final GemaPlayerController controller;

  const _OverlaySettingsRow({required this.controller});

  @override
  State<_OverlaySettingsRow> createState() => _OverlaySettingsRowState();
}

class _OverlaySettingsRowState extends State<_OverlaySettingsRow>
    with WidgetsBindingObserver {
  GemaOverlayStatus? _status;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _refresh();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // Kembali dari layar izin sistem -> perbarui status.
    if (state == AppLifecycleState.resumed) _refresh();
  }

  Future<void> _refresh() async {
    final st = await widget.controller.overlayStatus();
    if (mounted) setState(() => _status = st);
  }

  Future<void> _toggle(bool value) async {
    HapticFeedback.selectionClick();
    var st = await widget.controller.setOverlayEnabled(value);
    if (value && !st.granted) {
      st = await widget.controller.requestOverlayPermission();
    }
    if (mounted) setState(() => _status = st);
  }

  @override
  Widget build(BuildContext context) {
    final st = _status;
    if (st == null || !st.supported) {
      return const SizedBox.shrink();
    }
    final needsPermission = st.enabled && !st.granted;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Dynamic Island di Luar Aplikasi',
                    style: TextStyle(
                      fontSize: 14.5,
                      fontWeight: FontWeight.w700,
                      color: GemaColors.fg,
                    ),
                  ),
                  const SizedBox(height: 3),
                  Text(
                    'Tampil melayang di atas aplikasi lain saat musik diputar. '
                    'Tap untuk membuka kontrol, geser untuk memindahkan.',
                    style: TextStyle(
                      fontSize: 12,
                      color: GemaColors.fgAt(0.56),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 10),
            Switch.adaptive(
              value: st.enabled,
              activeTrackColor: GemaColors.accent,
              onChanged: _toggle,
            ),
          ],
        ),
        if (needsPermission) ...[
          const SizedBox(height: 8),
          GemaBouncyTap(
            onTap: () async {
              final next = await widget.controller.requestOverlayPermission();
              if (mounted) setState(() => _status = next);
            },
            child: Container(
              width: double.infinity,
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
              decoration: BoxDecoration(
                color: gemaAlpha(GemaColors.accent, 0.14),
                borderRadius: BorderRadius.circular(12),
              ),
              child: Row(
                children: [
                  const Icon(Icons.layers_rounded, size: 18, color: GemaColors.accent),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      'Izin diperlukan: ketuk untuk mengizinkan "Tampil di atas aplikasi lain".',
                      style: TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w600,
                        color: GemaColors.fg,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ],
    );
  }
}
