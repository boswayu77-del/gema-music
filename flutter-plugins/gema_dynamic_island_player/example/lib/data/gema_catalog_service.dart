import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:gema_dynamic_island_player/gema_dynamic_island_player.dart';
import 'gema_artwork_url.dart';

/// Represents a Top 100, Top 25 City, or Curated Editorial collection matching web `lib/home-sections.ts`.
class GemaChartCollection {
  final String id;
  final String kind; // 'top100' | 'city' | 'curated'
  final String badge;
  final String region;
  final String title;
  final String subtitle;
  final String curator;
  final String updatedLabel;
  final String description;
  final String query;
  final List<Color> palette;
  final Color bodyColor;
  final Color playButtonTextColor;

  const GemaChartCollection({
    required this.id,
    required this.kind,
    required this.badge,
    required this.region,
    required this.title,
    required this.subtitle,
    required this.curator,
    required this.updatedLabel,
    required this.description,
    required this.query,
    required this.palette,
    required this.bodyColor,
    required this.playButtonTextColor,
  });
}

class GemaArtistProfile {
  final String name;
  final String subtitle;
  final String? artworkUrl;

  const GemaArtistProfile({
    required this.name,
    required this.subtitle,
    this.artworkUrl,
  });
}

class GemaRadioStation {
  final String id;
  final String title;
  final String subtitle;
  final String query;
  final List<Color> gradient;

  const GemaRadioStation({
    required this.id,
    required this.title,
    required this.subtitle,
    required this.query,
    required this.gradient,
  });
}

class GemaLyricLine {
  final double timeSec;
  final String text;
  final bool isInterlude;

  const GemaLyricLine({
    required this.timeSec,
    required this.text,
    this.isInterlude = false,
  });
}

class GemaLyricsResult {
  final List<GemaLyricLine> lines;
  final bool synced;
  final String source;

  const GemaLyricsResult({
    required this.lines,
    required this.synced,
    this.source = 'LRCLIB · Sinkronisasi Presisi',
  });
}

/// Kartu artis (hasil pencarian / artis serupa).
class GemaArtistCard {
  final String name;
  final String? browseId;
  final String? imageUrl;
  final String subtitle;

  const GemaArtistCard({
    required this.name,
    this.browseId,
    this.imageUrl,
    this.subtitle = '',
  });
}

/// Kartu album / single di halaman artis.
class GemaAlbumCard {
  final String title;
  final String subtitle;
  final String? browseId;
  final String? imageUrl;

  const GemaAlbumCard({
    required this.title,
    this.subtitle = '',
    this.browseId,
    this.imageUrl,
  });
}

/// Detail lengkap artis ala Apple Music.
class GemaArtistDetail {
  final String name;
  final String? browseId;
  final String? imageUrl;
  final String description;
  final String stat; // mis. "12,5 jt subscriber"
  final List<GemaTrack> topSongs;
  final List<GemaAlbumCard> albums;
  final List<GemaAlbumCard> singles;
  final List<GemaArtistCard> similar;

  const GemaArtistDetail({
    required this.name,
    this.browseId,
    this.imageUrl,
    this.description = '',
    this.stat = '',
    this.topSongs = const [],
    this.albums = const [],
    this.singles = const [],
    this.similar = const [],
  });
}

class GemaAlbumDetail {
  final String title;
  final String artist;
  final String subtitle;
  final String? imageUrl;
  final List<GemaTrack> tracks;

  const GemaAlbumDetail({
    required this.title,
    required this.artist,
    this.subtitle = '',
    this.imageUrl,
    this.tracks = const [],
  });
}

class GemaHomeFeed {
  final List<GemaTrack> heroTracks;
  final List<GemaTrack> bestNewTracks;
  final List<GemaTrack> viralIndoTracks;
  final List<GemaTrack> trendingTracks;
  final List<GemaTrack> indonesianHits;
  final List<GemaArtistProfile> topArtists;

  const GemaHomeFeed({
    required this.heroTracks,
    required this.bestNewTracks,
    required this.viralIndoTracks,
    required this.trendingTracks,
    required this.indonesianHits,
    required this.topArtists,
  });
}

class _ResolvedAudioEntry {
  final String url;
  final int? durationMs;
  final DateTime expiresAt;

  const _ResolvedAudioEntry({
    required this.url,
    required this.durationMs,
    required this.expiresAt,
  });
}

/// Exact Top 100 Harian, Tangga Lagu Kota, and Daftar Putar Diperbarui catalog matching GemaMusic web.
class GemaEditorialData {
  GemaEditorialData._();

  static const List<GemaChartCollection> dailyTop100 = [
    GemaChartCollection(
      id: 'top100-id',
      kind: 'top100',
      badge: 'Top 100',
      region: 'Indonesia',
      title: 'Top 100: Indonesia',
      subtitle: 'GemaMusic Tangga Lagu',
      curator: 'GemaMusic',
      updatedLabel: 'Diperbarui hari ini',
      description:
          'Lagu-lagu yang paling sering diputar di Indonesia. Daftar putar ini diperbarui secara berkala berdasarkan tren harian pendengar lokal dari pop, balada, hingga viral terkini.',
      query: 'Bernadya Tulus Mahalini Sal Priadi Indonesia',
      palette: [
        Color(0xFFFA243C),
        Color(0xFFE11D48),
        Color(0xFFDC2626),
        Color(0xFF9F1239),
      ],
      bodyColor: Color(0xFF8C1429),
      playButtonTextColor: Color(0xFFB11732),
    ),
    GemaChartCollection(
      id: 'top100-global',
      kind: 'top100',
      badge: 'Top 100',
      region: 'Global',
      title: 'Top 100: Global',
      subtitle: 'GemaMusic Tangga Lagu',
      curator: 'GemaMusic',
      updatedLabel: 'Diperbarui hari ini',
      description:
          'Deretan lagu terpopuler yang paling banyak diputar di seluruh dunia hari ini. Diperbarui setiap hari dengan rilisan pop, R&B, dan hit global teratas.',
      query: 'Billie Eilish Bruno Mars The Weeknd Lady Gaga',
      palette: [
        Color(0xFFEC4899),
        Color(0xFF8B5CF6),
        Color(0xFF3B82F6),
        Color(0xFF4C1D95),
      ],
      bodyColor: Color(0xFF4A1D72),
      playButtonTextColor: Color(0xFF6B21A8),
    ),
    GemaChartCollection(
      id: 'top100-us',
      kind: 'top100',
      badge: 'Top 100',
      region: 'Amerika Serikat',
      title: 'Top 100: USA',
      subtitle: 'GemaMusic Tangga Lagu',
      curator: 'GemaMusic',
      updatedLabel: 'Diperbarui hari ini',
      description:
          'Tangga lagu harian paling banyak diputar di Amerika Serikat, merangkum hit pop, hip-hop, dan R&B yang mendominasi tangga lagu.',
      query: 'Sabrina Carpenter Taylor Swift SZA Kendrick Lamar',
      palette: [
        Color(0xFFDC2626),
        Color(0xFF2563EB),
        Color(0xFF6366F1),
        Color(0xFF1E3A8A),
      ],
      bodyColor: Color(0xFF1F2B6C),
      playButtonTextColor: Color(0xFF1D4ED8),
    ),
    GemaChartCollection(
      id: 'top100-uk',
      kind: 'top100',
      badge: 'Top 100',
      region: 'Inggris',
      title: 'Top 100: UK',
      subtitle: 'GemaMusic Tangga Lagu',
      curator: 'GemaMusic',
      updatedLabel: 'Diperbarui hari ini',
      description:
          'Lagu-lagu paling ramai didengarkan di Inggris hari ini, mulai dari pop modern, electronic, hingga balada alternatif.',
      query: 'Dua Lipa Coldplay Adele Ed Sheeran',
      palette: [
        Color(0xFF4F46E5),
        Color(0xFFEC4899),
        Color(0xFFF43F5E),
        Color(0xFF312E81),
      ],
      bodyColor: Color(0xFF34226E),
      playButtonTextColor: Color(0xFF4338CA),
    ),
    GemaChartCollection(
      id: 'top100-jp',
      kind: 'top100',
      badge: 'Top 100',
      region: 'Jepang',
      title: 'Top 100: Jepang',
      subtitle: 'GemaMusic Tangga Lagu',
      curator: 'GemaMusic',
      updatedLabel: 'Diperbarui hari ini',
      description:
          'Pilihan J-Pop, city pop modern, dan soundtrack anime paling sering diputar di Jepang hari ini.',
      query: 'YOASOBI Fujii Kaze Kenshi Yonezu Ado',
      palette: [
        Color(0xFFFB7185),
        Color(0xFFF43F5E),
        Color(0xFFFDBA74),
        Color(0xFF881337),
      ],
      bodyColor: Color(0xFF881B3F),
      playButtonTextColor: Color(0xFFBE123C),
    ),
    GemaChartCollection(
      id: 'top100-kr',
      kind: 'top100',
      badge: 'Top 100',
      region: 'Korea Selatan',
      title: 'Top 100: Korea',
      subtitle: 'GemaMusic Tangga Lagu',
      curator: 'GemaMusic',
      updatedLabel: 'Diperbarui hari ini',
      description:
          'Deretan K-Pop, R&B Korea, dan OST drama paling populer di tangga lagu harian Korea Selatan.',
      query: 'NewJeans aespa IU Jungkook BLACKPINK',
      palette: [
        Color(0xFF06B6D4),
        Color(0xFF3B82F6),
        Color(0xFFA855F7),
        Color(0xFF1E3A8A),
      ],
      bodyColor: Color(0xFF173A69),
      playButtonTextColor: Color(0xFF0369A1),
    ),
  ];

  static const List<GemaChartCollection> cityTop25 = [
    GemaChartCollection(
      id: 'city-jakarta',
      kind: 'city',
      badge: 'Top 25',
      region: 'Jakarta',
      title: 'Top 25: Jakarta',
      subtitle: 'Tangga Lagu Kota',
      curator: 'GemaMusic Kota',
      updatedLabel: 'Diperbarui hari ini',
      description:
          '25 lagu yang paling sering diputar di Jakarta hari ini—energi pop ibu kota, R&B malam, dan rilisan lokal favorit.',
      query: 'Bernadya Juicy Luicy Hindia Rizky Febian',
      palette: [
        Color(0xFFEA580C),
        Color(0xFFDC2626),
        Color(0xFF7C2D12),
        Color(0xFF450A0A),
      ],
      bodyColor: Color(0xFF7A2611),
      playButtonTextColor: Color(0xFF9A3412),
    ),
    GemaChartCollection(
      id: 'city-bandung',
      kind: 'city',
      badge: 'Top 25',
      region: 'Bandung',
      title: 'Top 25: Bandung',
      subtitle: 'Tangga Lagu Kota',
      curator: 'GemaMusic Kota',
      updatedLabel: 'Diperbarui hari ini',
      description:
          'Suasana kreatif Kota Kembang dalam 25 lagu terpopuler—indie pop, akustik hangat, dan band lokal terbaik.',
      query: 'Tulus Mocca Maliq The Lantis',
      palette: [
        Color(0xFF0284C7),
        Color(0xFF4F46E5),
        Color(0xFF1E3A8A),
        Color(0xFF172554),
      ],
      bodyColor: Color(0xFF163A69),
      playButtonTextColor: Color(0xFF1D4ED8),
    ),
    GemaChartCollection(
      id: 'city-surabaya',
      kind: 'city',
      badge: 'Top 25',
      region: 'Surabaya',
      title: 'Top 25: Surabaya',
      subtitle: 'Tangga Lagu Kota',
      curator: 'GemaMusic Kota',
      updatedLabel: 'Diperbarui hari ini',
      description:
          '25 lagu paling ramai diputar pendengar Surabaya hari ini dari pop Nusantara hingga hit global.',
      query: 'Mahalini Tiara Andini Lyodra Denny Caknan',
      palette: [
        Color(0xFF059669),
        Color(0xFF0D9488),
        Color(0xFF115E59),
        Color(0xFF042F2E),
      ],
      bodyColor: Color(0xFF0F4C46),
      playButtonTextColor: Color(0xFF0F766E),
    ),
    GemaChartCollection(
      id: 'city-bali',
      kind: 'city',
      badge: 'Top 25',
      region: 'Denpasar',
      title: 'Top 25: Bali',
      subtitle: 'Tangga Lagu Kota',
      curator: 'GemaMusic Kota',
      updatedLabel: 'Diperbarui hari ini',
      description:
          'Lagu santai, chill house, dan pop tropis paling populer di Bali hari ini.',
      query: 'NIKI LANY HONNE Keshi',
      palette: [
        Color(0xFFD97706),
        Color(0xFFEC4899),
        Color(0xFF9D174D),
        Color(0xFF4A044E),
      ],
      bodyColor: Color(0xFF741D49),
      playButtonTextColor: Color(0xFF9D174D),
    ),
    GemaChartCollection(
      id: 'city-london',
      kind: 'city',
      badge: 'Top 25',
      region: 'London',
      title: 'Top 25: London',
      subtitle: 'Tangga Lagu Kota',
      curator: 'GemaMusic Kota',
      updatedLabel: 'Diperbarui hari ini',
      description:
          '25 trek paling hangat di London hari ini, memadukan pop Inggris, UK R&B, dan indie.',
      query: 'RAYE Olivia Dean Central Cee Coldplay',
      palette: [
        Color(0xFF2563EB),
        Color(0xFF7C3AED),
        Color(0xFF4C1D95),
        Color(0xFF1E1B4B),
      ],
      bodyColor: Color(0xFF2E2270),
      playButtonTextColor: Color(0xFF4338CA),
    ),
    GemaChartCollection(
      id: 'city-tokyo',
      kind: 'city',
      badge: 'Top 25',
      region: 'Tokyo',
      title: 'Top 25: Tokyo',
      subtitle: 'Tangga Lagu Kota',
      curator: 'GemaMusic Kota',
      updatedLabel: 'Diperbarui hari ini',
      description:
          '25 lagu teratas di Tokyo hari ini—energi neon Shibuya, J-Pop modern, dan akustik malam.',
      query: 'Fujii Kaze YOASOBI Vaundy Official HIGE DANdism',
      palette: [
        Color(0xFFE11D48),
        Color(0xFF9333EA),
        Color(0xFF581C87),
        Color(0xFF1E1B4B),
      ],
      bodyColor: Color(0xFF5F1D5B),
      playButtonTextColor: Color(0xFF9D174D),
    ),
  ];

  static const List<GemaChartCollection> curatedPlaylists = [
    GemaChartCollection(
      id: 'pl-indo-today',
      kind: 'curated',
      badge: 'TODAY',
      region: 'Indonesia',
      title: 'Indonesian Music Today',
      subtitle: 'GemaMusic: Indonesia',
      curator: 'GemaMusic Editorial',
      updatedLabel: 'Diperbarui hari ini',
      description:
          'Rilisan pop, balada, dan single terbaru dari musisi terbaik Indonesia yang wajib masuk antreanmu hari ini.',
      query: 'Bernadya Sal Priadi Tulus Feby Putri',
      palette: [
        Color(0xFFFA243C),
        Color(0xFFBE123C),
        Color(0xFF881337),
        Color(0xFF3F0D1D),
      ],
      bodyColor: Color(0xFF781529),
      playButtonTextColor: Color(0xFFBE123C),
    ),
    GemaChartCollection(
      id: 'pl-todays-hits',
      kind: 'curated',
      badge: 'HITS',
      region: 'Global',
      title: "Today's Hits",
      subtitle: 'GemaMusic: Pop',
      curator: 'GemaMusic Editorial',
      updatedLabel: 'Diperbarui hari ini',
      description:
          'Lagu-lagu pop global paling hits yang sedang diputar di mana-mana hari ini.',
      query: 'Bruno Mars Billie Eilish Sabrina Carpenter The Weeknd',
      palette: [
        Color(0xFF6366F1),
        Color(0xFF7C3AED),
        Color(0xFF4C1D95),
        Color(0xFF1E1B4B),
      ],
      bodyColor: Color(0xFF352275),
      playButtonTextColor: Color(0xFF4F46E5),
    ),
    GemaChartCollection(
      id: 'pl-spatial-indo',
      kind: 'curated',
      badge: 'AUDIO',
      region: 'Spasial',
      title: 'Pop Indonesia Spasial',
      subtitle: 'GemaMusic: Audio Jernih',
      curator: 'GemaMusic Editorial',
      updatedLabel: 'Diperbarui minggu ini',
      description:
          'Aransemen jernih dengan produksi vokal hangat dan detail instrumen luas untuk pengalaman dengar terbaik.',
      query: 'Tulus Yura Yunita Raisa Afgan',
      palette: [
        Color(0xFF0EA5E9),
        Color(0xFF2563EB),
        Color(0xFF1E3A8A),
        Color(0xFF0F172A),
      ],
      bodyColor: Color(0xFF123B6D),
      playButtonTextColor: Color(0xFF0369A1),
    ),
    GemaChartCollection(
      id: 'pl-acoustic-night',
      kind: 'curated',
      badge: 'MALAM',
      region: 'Santai',
      title: 'Galau & Akustik Malam',
      subtitle: 'GemaMusic: Santai',
      curator: 'GemaMusic Editorial',
      updatedLabel: 'Diperbarui hari ini',
      description:
          'Petikan gitar lembut, piano intim, dan lirik mendalam untuk menemani malam yang tenang.',
      query: 'Nadin Amizah Pamungkas Ardhito Pramono Fourtwnty',
      palette: [
        Color(0xFFF59E0B),
        Color(0xFFEA580C),
        Color(0xFF7C2D12),
        Color(0xFF271308),
      ],
      bodyColor: Color(0xFF69290F),
      playButtonTextColor: Color(0xFFB45309),
    ),
    GemaChartCollection(
      id: 'pl-viral-now',
      kind: 'curated',
      badge: 'VIRAL',
      region: 'Trending',
      title: 'Hit Viral Masa Kini',
      subtitle: 'GemaMusic: Trending',
      curator: 'GemaMusic Editorial',
      updatedLabel: 'Diperbarui hari ini',
      description:
          'Kumpulan lagu yang sedang ramai jadi perbincangan di media sosial dan tangga lagu harian.',
      query: 'The Lantis Juicy Luicy Aziz Hedra Suara Kayu',
      palette: [
        Color(0xFF10B981),
        Color(0xFF0D9488),
        Color(0xFF115E59),
        Color(0xFF064E3B),
      ],
      bodyColor: Color(0xFF0D5248),
      playButtonTextColor: Color(0xFF047857),
    ),
  ];

  static const List<GemaRadioStation> radioStations = [
    GemaRadioStation(
      id: 'radio-hits-1',
      title: 'Gema Hits 1',
      subtitle: 'Pop Indonesia & Global nonstop 24/7',
      query: 'Bernadya Bruno Mars Billie Eilish Tulus',
      gradient: [Color(0xFFFA243C), Color(0xFF6D1023)],
    ),
    GemaRadioStation(
      id: 'radio-indie-id',
      title: 'Indie Nusantara FM',
      subtitle: 'Hindia, Sal Priadi, Nadin Amizah, Feast',
      query: 'Hindia Sal Priadi Nadin Amizah Reality Club',
      gradient: [Color(0xFF4F46E5), Color(0xFF1E1B4B)],
    ),
    GemaRadioStation(
      id: 'radio-chill-night',
      title: 'Midnight Chill Radio',
      subtitle: 'R&B halus, lo-fi akustik, dan santai malam',
      query: 'Keshi NIKI LANY Daniel Caesar',
      gradient: [Color(0xFF0284C7), Color(0xFF0F172A)],
    ),
    GemaRadioStation(
      id: 'radio-kpop',
      title: 'Seoul K-Pop Wave',
      subtitle: 'K-Pop generasi terbaru & OST pilihan',
      query: 'NewJeans aespa LE SSERAFIM BTS',
      gradient: [Color(0xFFDB2777), Color(0xFF4A044E)],
    ),
    GemaRadioStation(
      id: 'radio-acoustic',
      title: 'Akustik Kopi Pagi',
      subtitle: 'Gitar hangat & vokal menenangkan',
      query: 'Fourtwnty Payung Teduh Pamungkas Banda Neira',
      gradient: [Color(0xFFD97706), Color(0xFF451A03)],
    ),
    GemaRadioStation(
      id: 'radio-jpop',
      title: 'Tokyo City Neon',
      subtitle: 'J-Pop modern & City Pop Jepang',
      query: 'Fujii Kaze YOASOBI Kenshi Yonezu Official HIGE DANdism',
      gradient: [Color(0xFF059669), Color(0xFF064E3B)],
    ),
  ];

  static const List<Map<String, String>> moodGenres = [
    {'label': 'Pop Indonesia', 'query': 'Pop Indonesia Bernadya Mahalini Tulus'},
    {'label': 'Galau & Akustik', 'query': 'Akustik Galau Indonesia Nadin Amizah Feby Putri'},
    {'label': 'Hit Global', 'query': 'Billie Eilish The Weeknd Bruno Mars Sabrina Carpenter'},
    {'label': 'Indie Lokal', 'query': 'Hindia Sal Priadi Reality Club Pamungkas'},
    {'label': 'R&B & Chill', 'query': 'Keshi NIKI SZA Frank Ocean'},
    {'label': 'K-Pop', 'query': 'NewJeans aespa IU BLACKPINK'},
    {'label': 'J-Pop', 'query': 'YOASOBI Fujii Kaze Ado'},
    {'label': 'Fokus & Santai', 'query': 'HONNE Coldplay LANY Lauv'},
  ];

  static GemaChartCollection? findChartById(String id) {
    for (final c in [...dailyTop100, ...cityTop25, ...curatedPlaylists]) {
      if (c.id == id) return c;
    }
    return null;
  }
}

/// Full-length YouTube Music Innertube + Piped/Invidious + LRCLIB + Live Translation Engine.
/// Runs 100% natively on Android (full 3-5 minute songs, HD artwork, synced lyrics, bilingual translation)
/// with automatic fallback to iTunes and optional custom GemaMusic Next.js server support.
class GemaCatalogService {
  static const String _ytMusicSongsFilter =
      'EgWKAQIIAWoSEAUQAxAJEAoQERAQEAQQDhAV';
  static const String _desktopUa =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

  static final RegExp _youtubeIdRegex = RegExp(r'^[A-Za-z0-9_-]{11}$');

  final HttpClient _http = HttpClient()
    ..connectionTimeout = const Duration(seconds: 10);

  final Map<String, List<GemaTrack>> _searchCache = {};
  final Map<String, GemaLyricsResult> _lyricsCache = {};
  final Map<String, Map<int, String>> _translationCache = {};
  final Map<String, _ResolvedAudioEntry> _streamCache = {};
  GemaHomeFeed? _cachedHome;

  String customServerUrl = '';

  /// Kunci publik WEB_REMIX bawaan YouTube Music (dipakai bila scraping halaman gagal / diblokir).
  static const String _fallbackInnertubeKey = 'AIzaSyC9XL3ZjWddXya6X74dJoCTL-WEYFDNX30';

  /// True bila request jaringan terakhir gagal (bukan sekadar hasil kosong).
  bool _lastSearchNetworkFailed = false;
  bool _itunesFailed = false;
  Future<bool>? _innertubeConfigFuture;

  String? _innertubeApiKey;
  String _innertubeClientVersion = '1.20260401.01.00';
  String? _visitorData;
  DateTime? _innertubeReadyAt;

  Future<Map<String, dynamic>?> _getJsonObject(
    Uri uri, {
    Map<String, String>? headers,
    Duration timeout = const Duration(seconds: 10),
  }) async {
    try {
      final req = await _http.getUrl(uri).timeout(timeout);
      req.headers.set(HttpHeaders.acceptHeader, 'application/json');
      req.headers.set(HttpHeaders.userAgentHeader, _desktopUa);
      headers?.forEach((k, v) => req.headers.set(k, v));
      final res = await req.close().timeout(timeout);
      if (res.statusCode < 200 || res.statusCode >= 300) return null;
      final body = await res.transform(utf8.decoder).join();
      final decoded = jsonDecode(body);
      return decoded is Map<String, dynamic> ? decoded : null;
    } catch (_) {
      return null;
    }
  }

  Future<List<dynamic>?> _getJsonList(
    Uri uri, {
    Duration timeout = const Duration(seconds: 10),
  }) async {
    try {
      final req = await _http.getUrl(uri).timeout(timeout);
      req.headers.set(HttpHeaders.acceptHeader, 'application/json');
      req.headers.set(HttpHeaders.userAgentHeader, 'GemaMusicAndroid/1.0');
      final res = await req.close().timeout(timeout);
      if (res.statusCode < 200 || res.statusCode >= 300) return null;
      final body = await res.transform(utf8.decoder).join();
      final decoded = jsonDecode(body);
      return decoded is List<dynamic> ? decoded : null;
    } catch (_) {
      return null;
    }
  }

  Future<Map<String, dynamic>?> _postJsonObject(
    Uri uri,
    Map<String, dynamic> payload, {
    Map<String, String>? headers,
    Duration timeout = const Duration(seconds: 10),
  }) async {
    try {
      final req = await _http.postUrl(uri).timeout(timeout);
      req.headers.set(HttpHeaders.contentTypeHeader, 'application/json; charset=utf-8');
      req.headers.set(HttpHeaders.acceptHeader, 'application/json');
      req.headers.set(HttpHeaders.userAgentHeader, _desktopUa);
      headers?.forEach((k, v) => req.headers.set(k, v));
      final bytes = utf8.encode(jsonEncode(payload));
      req.contentLength = bytes.length;
      req.add(bytes);
      final res = await req.close().timeout(timeout);
      if (res.statusCode < 200 || res.statusCode >= 300) return null;
      final body = await res.transform(utf8.decoder).join();
      final decoded = jsonDecode(body);
      return decoded is Map<String, dynamic> ? decoded : null;
    } catch (_) {
      return null;
    }
  }

  Future<String?> _getText(Uri uri, {Duration timeout = const Duration(seconds: 8)}) async {
    try {
      final req = await _http.getUrl(uri).timeout(timeout);
      req.headers.set(HttpHeaders.userAgentHeader, _desktopUa);
      req.headers.set('Accept-Language', 'en-US,en;q=0.9');
      // Lewati halaman persetujuan cookie (EU/ID) yang membuat scraping kosong.
      req.headers.set(HttpHeaders.cookieHeader, 'SOCS=CAI; CONSENT=YES+1');
      final res = await req.close().timeout(timeout);
      if (res.statusCode < 200 || res.statusCode >= 300) return null;
      return await res.transform(utf8.decoder).join();
    } catch (_) {
      return null;
    }
  }

  /// Berbagi satu proses konfigurasi untuk banyak pencarian paralel (Beranda memanggil 4x).
  Future<bool> _ensureInnertubeConfig() {
    if (_innertubeApiKey != null &&
        _innertubeReadyAt != null &&
        DateTime.now().difference(_innertubeReadyAt!).inMinutes < 25) {
      return Future<bool>.value(true);
    }
    return _innertubeConfigFuture ??=
        _loadInnertubeConfig().whenComplete(() => _innertubeConfigFuture = null);
  }

  Future<bool> _loadInnertubeConfig() async {
    final results = await Future.wait([
      _getText(Uri.parse('https://music.youtube.com')),
      _getText(Uri.parse('https://www.youtube.com/sw.js_data')),
    ]);

    final html = results[0] ?? '';
    final swData = results[1] ?? '';

    final keyMatch = RegExp(r'"INNERTUBE_API_KEY"\s*:\s*"([^"]+)"').firstMatch(html);
    final verMatch = RegExp(r'"INNERTUBE_CLIENT_VERSION"\s*:\s*"([^"]+)"').firstMatch(html);
    if (keyMatch != null) {
      _innertubeApiKey = keyMatch.group(1);
    }
    if (verMatch != null && (verMatch.group(1)?.isNotEmpty ?? false)) {
      _innertubeClientVersion = verMatch.group(1)!;
    }

    if (swData.length > 5) {
      try {
        final parsed = jsonDecode(swData.substring(5));
        if (parsed is List && parsed.isNotEmpty) {
          final v = parsed[0]?[2]?[0]?[0]?[13];
          if (v is String && v.isNotEmpty) {
            _visitorData = v;
          }
        }
      } catch (_) {}
    }

    // Scraping gagal? tetap lanjut memakai kunci publik bawaan -> pencarian tidak mati.
    if (_innertubeApiKey == null || _innertubeApiKey!.isEmpty) {
      _innertubeApiKey = _fallbackInnertubeKey;
    }
    _innertubeReadyAt = DateTime.now();
    return true;
  }

  String _upgradeThumbUrl(String url) {
    if (url.contains('lh3.googleusercontent.com') || url.contains('yt3.ggpht.com')) {
      return url.replaceAll(RegExp(r'=w\d+-h\d+[^&\s]*'), '=w600-h600-l90-rj');
    }
    // Frame video YouTube bukan foto album: jangan dipakai.
    if (isGemaVideoFrameUrl(url)) return '';
    return url;
  }

  int? _parseDurationTextToMs(String? text) {
    if (text == null || text.trim().isEmpty) return null;
    final parts = text.trim().split(':').map(int.tryParse).toList();
    if (parts.any((p) => p == null)) return null;
    if (parts.length == 2) {
      return (parts[0]! * 60 + parts[1]!) * 1000;
    }
    if (parts.length == 3) {
      return (parts[0]! * 3600 + parts[1]! * 60 + parts[2]!) * 1000;
    }
    return null;
  }

  List<GemaTrack> _dedupe(List<GemaTrack> items) {
    final seenIds = <String>{};
    final seenNames = <String>{};
    final out = <GemaTrack>[];
    for (final t in items) {
      final nameKey = '${t.title.toLowerCase()}::${t.artist.toLowerCase()}';
      if (seenIds.contains(t.id) || seenNames.contains(nameKey)) continue;
      seenIds.add(t.id);
      seenNames.add(nameKey);
      out.add(t);
    }
    return out;
  }

  /// Directly scrapes YouTube Music songs (same WEB_REMIX API as GemaMusic web).
  Future<List<GemaTrack>> _searchYouTubeMusic(
    String query, {
    int limit = 24,
    bool useFilter = true,
  }) async {
    final ready = await _ensureInnertubeConfig();
    if (!ready || _innertubeApiKey == null) return [];

    final uri = Uri.parse(
      'https://music.youtube.com/youtubei/v1/search?key=${Uri.encodeQueryComponent(_innertubeApiKey!)}',
    );
    final client = <String, dynamic>{
      'clientName': 'WEB_REMIX',
      'clientVersion': _innertubeClientVersion,
      'hl': 'en',
      'gl': 'ID',
      if (_visitorData != null) 'visitorData': _visitorData,
    };

    final data = await _postJsonObject(
      uri,
      {
        'context': {'client': client},
        'query': query,
        if (useFilter) 'params': _ytMusicSongsFilter,
      },
      headers: {
        'Origin': 'https://music.youtube.com',
        'Referer': 'https://music.youtube.com/',
      },
    );
    if (data == null) {
      _lastSearchNetworkFailed = true;
      return [];
    }

    final tracks = <GemaTrack>[];
    final tabs = data['contents']?['tabbedSearchResultsRenderer']?['tabs'];
    if (tabs is! List) return [];

    for (final tab in tabs) {
      final sections =
          tab?['tabRenderer']?['content']?['sectionListRenderer']?['contents'];
      if (sections is! List) continue;
      for (final sec in sections) {
        final shelfItems = sec?['musicShelfRenderer']?['contents'];
        if (shelfItems is! List) continue;
        for (final item in shelfItems) {
          final ir = item?['musicResponsiveListItemRenderer'];
          if (ir is! Map) continue;

          final videoId = (ir['playlistItemData']?['videoId'] ??
                  ir['overlay']?['musicItemThumbnailOverlayRenderer']
                      ?['content']?['musicPlayButtonRenderer']
                      ?['playNavigationEndpoint']?['watchEndpoint']?['videoId'] ??
                  '')
              .toString();
          if (!_youtubeIdRegex.hasMatch(videoId)) continue;

          final flex = ir['flexColumns'];
          if (flex is! List || flex.isEmpty) continue;
          final col0Runs = flex[0]?['musicResponsiveListItemFlexColumnRenderer']
              ?['text']?['runs'];
          String title = '';
          if (col0Runs is List && col0Runs.isNotEmpty) {
            final firstRun = col0Runs[0];
            if (firstRun is Map) {
              title = (firstRun['text'] ?? '').toString().trim();
            }
          }
          if (title.isEmpty) continue;

          dynamic col1Runs;
          if (flex.length > 1) {
            final col1 = flex[1];
            if (col1 is Map) {
              final renderer = col1['musicResponsiveListItemFlexColumnRenderer'];
              if (renderer is Map) {
                final textObj = renderer['text'];
                if (textObj is Map) {
                  col1Runs = textObj['runs'];
                }
              }
            }
          }

          final artistParts = <String>[];
          String? albumName;
          String? durationText;

          if (col1Runs is List) {
            for (final run in col1Runs) {
              if (run is! Map) continue;
              final txt = (run['text'] ?? '').toString().trim();
              if (txt.isEmpty || txt == '•' || txt == '·' || txt == ',' || txt == '&') {
                continue;
              }
              final browseId = run['navigationEndpoint']?['browseEndpoint']
                      ?['browseId']
                  ?.toString();
              if (browseId != null && browseId.startsWith('UC')) {
                artistParts.add(txt);
              } else if (browseId != null && browseId.startsWith('MPREb_')) {
                albumName = txt;
              } else if (RegExp(r'^\d{1,2}:\d{2}(:\d{2})?$').hasMatch(txt)) {
                durationText = txt;
              }
            }
            if (artistParts.isEmpty) {
              for (final run in col1Runs) {
                final txt = (run is Map ? run['text'] : null)?.toString().trim() ?? '';
                if (txt.isEmpty ||
                    txt == '•' ||
                    txt == '·' ||
                    txt == 'Song' ||
                    txt == 'Video' ||
                    RegExp(r'^\d{1,2}:\d{2}').hasMatch(txt)) {
                  continue;
                }
                artistParts.add(txt);
                break;
              }
            }
          }

          final thumbs = ir['thumbnail']?['musicThumbnailRenderer']?['thumbnail']
              ?['thumbnails'];
          String? artworkUrl;
          if (thumbs is List && thumbs.isNotEmpty) {
            final lastThumb = thumbs.last;
            if (lastThumb is Map && lastThumb['url'] != null) {
              artworkUrl = _upgradeThumbUrl(lastThumb['url'].toString());
            }
          }
          // Tanpa foto album asli -> biarkan kosong (placeholder gradasi), bukan frame video.
          if (artworkUrl != null && artworkUrl.isEmpty) artworkUrl = null;

          tracks.add(
            GemaTrack(
              id: videoId,
              title: title,
              artist: artistParts.isNotEmpty ? artistParts.join(', ') : 'GemaMusic',
              album: albumName,
              artworkUrl: artworkUrl,
              // Deferred full-length stream marker resolved seamlessly on playback
              audioUrl: 'yt:$videoId',
              durationMs: _parseDurationTextToMs(durationText) ?? 210000,
            ),
          );
          if (tracks.length >= limit) break;
        }
      }
    }

    return _dedupe(tracks);
  }

  /// Resolves a true FULL-LENGTH audio stream (3-5+ min M4A/Opus) directly on Android
  /// using YouTube Innertube (ANDROID_VR / VISIONOS / IOS / ANDROID) + Piped/Invidious fallbacks,
  /// or a configured custom GemaMusic Next.js server.
  Future<GemaTrack> resolveFullAudioTrack(GemaTrack track) async {
    // 1. Custom GemaMusic Next.js server if user configured one
    if (customServerUrl.trim().isNotEmpty && _youtubeIdRegex.hasMatch(track.id)) {
      final base = customServerUrl.trim().replaceAll(RegExp(r'/+$'), '');
      return track.copyWith(audioUrl: '$base/api/music/stream/${track.id}');
    }

    // 2. Determine YouTube videoId (either direct or searched by title + artist)
    String? videoId = _youtubeIdRegex.hasMatch(track.id) ? track.id : null;
    if (videoId == null && track.audioUrl.startsWith('yt:')) {
      final candidate = track.audioUrl.substring(3);
      if (_youtubeIdRegex.hasMatch(candidate)) videoId = candidate;
    }

    if (videoId == null) {
      final ytMatches = await _searchYouTubeMusic(
        '${track.title} ${track.artist}',
        limit: 3,
      );
      if (ytMatches.isNotEmpty) {
        videoId = ytMatches.first.id;
      }
    }

    if (videoId != null) {
      final cached = _streamCache[videoId];
      if (cached != null && cached.expiresAt.isAfter(DateTime.now())) {
        return track.copyWith(
          audioUrl: cached.url,
          durationMs: cached.durationMs ?? track.durationMs,
        );
      }

      // Layer A: Direct YouTube Innertube player API (full-length audio on residential Android IPs!)
      final direct = await _resolveViaInnertube(videoId);
      if (direct != null) {
        _streamCache[videoId] = direct;
        return track.copyWith(
          audioUrl: direct.url,
          durationMs: direct.durationMs ?? track.durationMs,
        );
      }

      // Layer B: Public Piped / Invidious audio stream extractors
      final piped = await _resolveViaPipedOrInvidious(videoId);
      if (piped != null) {
        _streamCache[videoId] = piped;
        return track.copyWith(
          audioUrl: piped.url,
          durationMs: piped.durationMs ?? track.durationMs,
        );
      }
    }

    // Layer C: Last-resort guaranteed playable stream from iTunes so playback never stays silent
    if (track.audioUrl.startsWith('http://') || track.audioUrl.startsWith('https://')) {
      return track;
    }
    final fallbackItunes = await _searchItunes('${track.title} ${track.artist}', limit: 2);
    if (fallbackItunes.isNotEmpty) {
      return track.copyWith(
        audioUrl: fallbackItunes.first.audioUrl,
        durationMs: fallbackItunes.first.durationMs,
      );
    }
    return track;
  }


  // ---------------------------------------------------------------------------
  // Detail artis & album (YouTube Music browse)
  // ---------------------------------------------------------------------------

  static const String _ytMusicArtistsFilter = 'EgWKAQIgAWoMEA4QChADEAQQCRAF';

  Future<Map<String, dynamic>?> _ytMusicPost(
    String endpoint,
    Map<String, dynamic> body,
  ) async {
    final ready = await _ensureInnertubeConfig();
    if (!ready || _innertubeApiKey == null) return null;
    final uri = Uri.parse(
      'https://music.youtube.com/youtubei/v1/$endpoint?key=${Uri.encodeQueryComponent(_innertubeApiKey!)}',
    );
    return _postJsonObject(
      uri,
      {
        'context': {
          'client': {
            'clientName': 'WEB_REMIX',
            'clientVersion': _innertubeClientVersion,
            'hl': 'en',
            'gl': 'ID',
            if (_visitorData != null) 'visitorData': _visitorData,
          },
        },
        ...body,
      },
      headers: {
        'Origin': 'https://music.youtube.com',
        'Referer': 'https://music.youtube.com/',
      },
    );
  }

  /// Kumpulkan semua map bernilai di bawah [key], sesuai urutan dokumen.
  static void _collect(dynamic node, String key, List<Map> out) {
    if (node is Map) {
      for (final e in node.entries) {
        if (e.key == key && e.value is Map) {
          out.add(e.value as Map);
        } else {
          _collect(e.value, key, out);
        }
      }
    } else if (node is List) {
      for (final v in node) {
        _collect(v, key, out);
      }
    }
  }

  static List? _findThumbList(dynamic node) {
    if (node is Map) {
      final t = node['thumbnails'];
      if (t is List && t.isNotEmpty) return t;
      for (final v in node.values) {
        final r = _findThumbList(v);
        if (r != null) return r;
      }
    } else if (node is List) {
      for (final v in node) {
        final r = _findThumbList(v);
        if (r != null) return r;
      }
    }
    return null;
  }

  static String? _bestThumb(dynamic holder, {int size = 600}) {
    final list = _findThumbList(holder);
    if (list == null) return null;
    for (var i = list.length - 1; i >= 0; i--) {
      final m = list[i];
      if (m is Map && m['url'] is String && (m['url'] as String).isNotEmpty) {
        return hdImageUrl(m['url'] as String, size: size);
      }
    }
    return null;
  }

  static String _runsText(dynamic runsHolder) {
    final runs = runsHolder is Map ? runsHolder['runs'] : null;
    if (runs is! List) return '';
    return runs.map((r) => r is Map ? (r['text'] ?? '').toString() : '').join().trim();
  }

  static String _firstRun(dynamic runsHolder) {
    final runs = runsHolder is Map ? runsHolder['runs'] : null;
    if (runs is! List || runs.isEmpty || runs.first is! Map) return '';
    return ((runs.first as Map)['text'] ?? '').toString().trim();
  }

  /// Cari artis (kartu dengan foto) untuk hasil pencarian.
  Future<List<GemaArtistCard>> searchArtists(String query, {int limit = 8}) async {
    final data = await _ytMusicPost('search', {
      'query': query,
      'params': _ytMusicArtistsFilter,
    });
    if (data == null) return const [];
    final items = <Map>[];
    _collect(data, 'musicResponsiveListItemRenderer', items);
    final out = <GemaArtistCard>[];
    final seen = <String>{};
    for (final ir in items) {
      final id = (ir['navigationEndpoint']?['browseEndpoint']?['browseId'] ?? '').toString();
      if (!id.startsWith('UC') || !seen.add(id)) continue;
      final flex = ir['flexColumns'];
      if (flex is! List || flex.isEmpty) continue;
      final name = _firstRun(flex[0]?['musicResponsiveListItemFlexColumnRenderer']?['text']);
      if (name.isEmpty) continue;
      final sub = flex.length > 1
          ? _runsText(flex[1]?['musicResponsiveListItemFlexColumnRenderer']?['text'])
          : '';
      out.add(GemaArtistCard(
        name: name,
        browseId: id,
        imageUrl: _bestThumb(ir['thumbnail']),
        subtitle: sub,
      ));
      if (out.length >= limit) break;
    }
    return out;
  }

  GemaTrack? _trackFromListItem(Map ir, {required String artist, String? fallbackArt, String? albumTitle}) {
    final videoId = (ir['playlistItemData']?['videoId'] ??
            ir['overlay']?['musicItemThumbnailOverlayRenderer']?['content']
                ?['musicPlayButtonRenderer']?['playNavigationEndpoint']?['watchEndpoint']?['videoId'] ??
            '')
        .toString();
    if (!_youtubeIdRegex.hasMatch(videoId)) return null;
    final flex = ir['flexColumns'];
    if (flex is! List || flex.isEmpty) return null;
    final title = _firstRun(flex[0]?['musicResponsiveListItemFlexColumnRenderer']?['text']);
    if (title.isEmpty) return null;
    String? album = albumTitle;
    if (album == null && flex.length > 2) {
      final a = _firstRun(flex[2]?['musicResponsiveListItemFlexColumnRenderer']?['text']);
      if (a.isNotEmpty) album = a;
    }
    return GemaTrack(
      id: videoId,
      title: title,
      artist: artist,
      audioUrl: 'yt:$videoId',
      artworkUrl: _bestThumb(ir['thumbnail']) ?? fallbackArt,
      album: album,
    );
  }

  GemaAlbumCard? _albumCardFromTwoRow(Map tr) {
    final title = _runsText(tr['title']);
    if (title.isEmpty) return null;
    return GemaAlbumCard(
      title: title,
      subtitle: _runsText(tr['subtitle']),
      browseId: (tr['navigationEndpoint']?['browseEndpoint']?['browseId'] ?? '').toString(),
      imageUrl: _bestThumb(tr['thumbnailRenderer']),
    );
  }

  Future<GemaArtistDetail?> fetchArtistDetail(String name, {String? browseId}) async {
    var id = browseId;
    String? cardImage;
    String? cardSub;
    if (id == null || id.isEmpty) {
      final found = await searchArtists(name, limit: 4);
      if (found.isEmpty) return null;
      final lower = name.toLowerCase();
      final best = found.firstWhere(
        (a) => a.name.toLowerCase() == lower,
        orElse: () => found.first,
      );
      id = best.browseId;
      cardImage = best.imageUrl;
      cardSub = best.subtitle;
    }
    if (id == null) return null;

    final data = await _ytMusicPost('browse', {'browseId': id});
    if (data == null) return null;

    final headers = <Map>[];
    _collect(data, 'musicImmersiveHeaderRenderer', headers);
    if (headers.isEmpty) _collect(data, 'musicVisualHeaderRenderer', headers);
    final header = headers.isNotEmpty ? headers.first : const <dynamic, dynamic>{};

    final title = _runsText(header['title']);
    final description = _runsText(header['description']);
    var stat = '';
    final sub = header['subscriptionButton']?['subscribeButtonRenderer'];
    if (sub is Map) {
      final t = _runsText(sub['subscriberCountText']);
      final lt = _runsText(sub['longSubscriberCountText']);
      stat = t.isNotEmpty ? t : lt;
      if (stat.isNotEmpty) stat = '$stat subscriber';
    }
    if (stat.isEmpty && cardSub != null) stat = cardSub;
    final image = _bestThumb(header['thumbnail'], size: 1200) ?? cardImage;
    final artistName = title.isNotEmpty ? title : name;

    final topSongs = <GemaTrack>[];
    final shelves = <Map>[];
    _collect(data, 'musicShelfRenderer', shelves);
    for (final shelf in shelves) {
      final contents = shelf['contents'];
      if (contents is! List) continue;
      for (final it in contents) {
        final ir = it is Map ? it['musicResponsiveListItemRenderer'] : null;
        if (ir is! Map) continue;
        final t = _trackFromListItem(ir, artist: artistName, fallbackArt: image);
        if (t != null) topSongs.add(t);
      }
      if (topSongs.isNotEmpty) break;
    }

    final albums = <GemaAlbumCard>[];
    final singles = <GemaAlbumCard>[];
    final similar = <GemaArtistCard>[];
    final carousels = <Map>[];
    _collect(data, 'musicCarouselShelfRenderer', carousels);
    for (final c in carousels) {
      final hdr = c['header']?['musicCarouselShelfBasicHeaderRenderer'];
      final label = _firstRun(hdr is Map ? hdr['title'] : null).toLowerCase();
      final contents = c['contents'];
      if (contents is! List) continue;
      final isAlbum = label.contains('album');
      final isSingle = label.contains('single') || label.contains(' ep');
      final isSimilar = label.contains('similar') || label.contains('fans might') || label.contains('also like');
      if (!isAlbum && !isSingle && !isSimilar) continue;
      for (final it in contents) {
        final tr = it is Map ? it['musicTwoRowItemRenderer'] : null;
        if (tr is! Map) continue;
        final card = _albumCardFromTwoRow(tr);
        if (card == null) continue;
        if (isSimilar) {
          if ((card.browseId ?? '').startsWith('UC')) {
            similar.add(GemaArtistCard(
              name: card.title,
              browseId: card.browseId,
              imageUrl: card.imageUrl,
              subtitle: card.subtitle,
            ));
          }
        } else if (isSingle) {
          singles.add(card);
        } else {
          albums.add(card);
        }
      }
    }

    return GemaArtistDetail(
      name: artistName,
      browseId: id,
      imageUrl: image,
      description: description,
      stat: stat,
      topSongs: topSongs,
      albums: albums,
      singles: singles,
      similar: similar,
    );
  }

  Future<GemaAlbumDetail?> fetchAlbumDetail(
    String browseId, {
    String? fallbackTitle,
    String? fallbackArtist,
    String? fallbackImage,
  }) async {
    final data = await _ytMusicPost('browse', {'browseId': browseId});
    if (data == null) return null;
    final headers = <Map>[];
    _collect(data, 'musicResponsiveHeaderRenderer', headers);
    if (headers.isEmpty) _collect(data, 'musicDetailHeaderRenderer', headers);
    final header = headers.isNotEmpty ? headers.first : const <dynamic, dynamic>{};

    final title = _runsText(header['title']);
    var artist = _firstRun(header['straplineTextOne']);
    final subtitle = _runsText(header['subtitle']);
    if (artist.isEmpty) artist = fallbackArtist ?? '';
    final image = _bestThumb(header['thumbnail'], size: 800) ?? fallbackImage;
    final albumTitle = title.isNotEmpty ? title : (fallbackTitle ?? 'Album');

    final items = <Map>[];
    _collect(data, 'musicResponsiveListItemRenderer', items);
    final tracks = <GemaTrack>[];
    for (final ir in items) {
      final t = _trackFromListItem(
        ir,
        artist: artist.isEmpty ? 'Gema Music' : artist,
        fallbackArt: image,
        albumTitle: albumTitle,
      );
      if (t != null) tracks.add(t);
    }
    return GemaAlbumDetail(
      title: albumTitle,
      artist: artist,
      subtitle: subtitle,
      imageUrl: image,
      tracks: tracks,
    );
  }

  // ---------------------------------------------------------------------------
  // Foto HD saja (tanpa cuplikan video / frame YouTube)
  // ---------------------------------------------------------------------------

  /// Naikkan resolusi cover/foto ke HD. Frame video ditolak.
  static String hdImageUrl(String? url, {int size = 1200}) =>
      gemaHdImageUrl(url, size: size);

  Future<_ResolvedAudioEntry?> _resolveViaInnertube(String videoId) async {
    await _ensureInnertubeConfig();

    final profiles = <Map<String, dynamic>>[
      {
        'ua':
            'com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip',
        'client': {
          'clientName': 'ANDROID_VR',
          'clientVersion': '1.60.19',
          'deviceMake': 'Oculus',
          'deviceModel': 'Quest 3',
          'androidSdkVersion': 32,
          'osName': 'Android',
          'osVersion': '12L',
          'hl': 'en',
          'gl': 'ID',
          if (_visitorData != null) 'visitorData': _visitorData,
        },
      },
      {
        'ua':
            'com.google.ios.youtube/19.45.4 (iPhone16,2; U; CPU iOS 18_1_0 like Mac OS X;)',
        'client': {
          'clientName': 'IOS',
          'clientVersion': '19.45.4',
          'deviceMake': 'Apple',
          'deviceModel': 'iPhone16,2',
          'osName': 'iPhone',
          'osVersion': '18.1.0.22B83',
          'hl': 'en',
          'gl': 'ID',
          if (_visitorData != null) 'visitorData': _visitorData,
        },
      },
      {
        'ua':
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
        'client': {
          'clientName': 'VISIONOS',
          'clientVersion': '1.02',
          'deviceMake': 'Apple',
          'deviceModel': 'RealityDevice17,1',
          'osName': 'visionOS',
          'osVersion': '26.5.23O471',
          'hl': 'en',
          'gl': 'US',
          if (_visitorData != null) 'visitorData': _visitorData,
        },
      },
      {
        'ua':
            'com.google.android.youtube/19.45.38 (Linux; U; Android 14; Pixel 8) gzip',
        'client': {
          'clientName': 'ANDROID',
          'clientVersion': '19.45.38',
          'androidSdkVersion': 34,
          'osName': 'Android',
          'osVersion': '14',
          'hl': 'en',
          'gl': 'ID',
          if (_visitorData != null) 'visitorData': _visitorData,
        },
      },
    ];

    final uri = Uri.parse('https://www.youtube.com/youtubei/v1/player?prettyPrint=false');
    for (final profile in profiles) {
      final data = await _postJsonObject(
        uri,
        {
          'context': {'client': profile['client']},
          'videoId': videoId,
          'contentCheckOk': true,
          'racyCheckOk': true,
        },
        headers: {
          HttpHeaders.userAgentHeader: profile['ua'] as String,
        },
        timeout: const Duration(seconds: 7),
      );
      if (data == null) continue;
      if (data['playabilityStatus']?['status'] != 'OK') continue;

      final afs = data['streamingData']?['adaptiveFormats'];
      if (afs is! List) continue;

      Map<dynamic, dynamic>? m4a;
      Map<dynamic, dynamic>? webm;
      Map<dynamic, dynamic>? anyAudio;

      for (final f in afs) {
        if (f is! Map) continue;
        final url = (f['url'] ?? '').toString();
        if (!url.startsWith('https://')) continue;
        final itag = f['itag'];
        final mime = (f['mimeType'] ?? '').toString().toLowerCase();
        if (itag == 140) {
          m4a = f;
          break;
        }
        if (itag == 251 && webm == null) webm = f;
        if (mime.contains('audio') && anyAudio == null) anyAudio = f;
      }

      final chosen = m4a ?? webm ?? anyAudio;
      if (chosen == null) continue;

      final durRaw = chosen['approxDurationMs']?.toString() ??
          data['videoDetails']?['lengthSeconds']?.toString();
      int? durationMs;
      if (chosen['approxDurationMs'] != null) {
        durationMs = int.tryParse(chosen['approxDurationMs'].toString());
      } else if (durRaw != null) {
        final sec = int.tryParse(durRaw);
        if (sec != null && sec > 0) durationMs = sec * 1000;
      }

      return _ResolvedAudioEntry(
        url: chosen['url'].toString(),
        durationMs: durationMs,
        expiresAt: DateTime.now().add(const Duration(minutes: 20)),
      );
    }
    return null;
  }

  Future<_ResolvedAudioEntry?> _resolveViaPipedOrInvidious(String videoId) async {
    const pipedHosts = [
      'https://api.piped.private.coffee',
      'https://pipedapi.kavin.rocks',
    ];
    for (final host in pipedHosts) {
      final data = await _getJsonObject(
        Uri.parse('$host/streams/$videoId'),
        timeout: const Duration(seconds: 6),
      );
      if (data == null) continue;
      final streams = data['audioStreams'];
      if (streams is! List || streams.isEmpty) continue;
      Map<dynamic, dynamic>? best;
      for (final s in streams) {
        if (s is! Map) continue;
        final url = (s['url'] ?? '').toString();
        if (!url.startsWith('https://')) continue;
        final mime = (s['mimeType'] ?? '').toString().toLowerCase();
        if (mime.contains('mp4') || mime.contains('m4a')) {
          best = s;
          break;
        }
        best ??= s;
      }
      if (best != null) {
        final durSec = data['duration'] is num ? (data['duration'] as num).round() : null;
        return _ResolvedAudioEntry(
          url: best['url'].toString(),
          durationMs: durSec != null && durSec > 0 ? durSec * 1000 : null,
          expiresAt: DateTime.now().add(const Duration(minutes: 15)),
        );
      }
    }

    const invHosts = [
      'https://inv.nadeko.net',
      'https://yewtu.be',
    ];
    for (final host in invHosts) {
      final data = await _getJsonObject(
        Uri.parse('$host/api/v1/videos/$videoId'),
        timeout: const Duration(seconds: 6),
      );
      if (data == null) continue;
      final afs = data['adaptiveFormats'];
      if (afs is! List) continue;
      for (final f in afs) {
        if (f is! Map) continue;
        final type = (f['type'] ?? '').toString().toLowerCase();
        final url = (f['url'] ?? '').toString();
        if (type.contains('audio') && url.startsWith('https://')) {
          final durSec = data['lengthSeconds'] is num
              ? (data['lengthSeconds'] as num).round()
              : null;
          return _ResolvedAudioEntry(
            url: url,
            durationMs: durSec != null && durSec > 0 ? durSec * 1000 : null,
            expiresAt: DateTime.now().add(const Duration(minutes: 15)),
          );
        }
      }
    }
    return null;
  }

  Future<List<GemaTrack>> _searchItunes(String query, {int limit = 20}) async {
    final uri = Uri.https('itunes.apple.com', '/search', {
      'term': query,
      'media': 'music',
      'entity': 'song',
      'country': 'id',
      'limit': '$limit',
    });

    final json = await _getJsonObject(uri);
    final results = json?['results'];
    _itunesFailed = json == null;
    if (results is! List) return [];

    final tracks = <GemaTrack>[];
    for (final raw in results) {
      if (raw is! Map) continue;
      final previewUrl = (raw['previewUrl'] ?? '').toString().trim();
      if (previewUrl.isEmpty) continue;
      final art100 = (raw['artworkUrl100'] ?? raw['artworkUrl60'] ?? '').toString();
      final artHd = art100.isNotEmpty
          ? art100.replaceAll('100x100bb', '600x600bb').replaceAll('60x60bb', '600x600bb')
          : null;
      final fullMs = raw['trackTimeMillis'] is num
          ? (raw['trackTimeMillis'] as num).round()
          : 210000;
      tracks.add(
        GemaTrack(
          id: (raw['trackId'] ?? previewUrl).toString(),
          title: (raw['trackName'] ?? 'Tanpa Judul').toString(),
          artist: (raw['artistName'] ?? 'GemaMusic').toString(),
          album: raw['collectionName']?.toString(),
          artworkUrl: artHd,
          audioUrl: previewUrl,
          durationMs: fullMs,
        ),
      );
    }
    return _dedupe(tracks);
  }

  /// Searches full-length songs via custom GemaMusic server -> YouTube Music Innertube -> iTunes fallback.
  Future<List<GemaTrack>> searchTracks(String query, {int limit = 24}) async {
    try {
      return await searchTracksOrThrow(query, limit: limit);
    } catch (_) {
      return [];
    }
  }

  /// Sama seperti [searchTracks] tetapi melempar [GemaSearchException] bila SEMUA sumber
  /// gagal karena jaringan, sehingga UI bisa menampilkan "Coba lagi" (bukan "tidak ada hasil").
  Future<List<GemaTrack>> searchTracksOrThrow(String query, {int limit = 24}) async {
    final trimmed = query.trim();
    if (trimmed.isEmpty) return [];
    _lastSearchNetworkFailed = false;
    final cacheKey = '${customServerUrl.trim()}|$trimmed|$limit';
    final cached = _searchCache[cacheKey];
    if (cached != null && cached.isNotEmpty) return cached;

    // 1. Optional custom GemaMusic Next.js server
    if (customServerUrl.trim().isNotEmpty) {
      final base = customServerUrl.trim().replaceAll(RegExp(r'/+$'), '');
      final serverData = await _getJsonObject(
        Uri.parse('$base/api/music/search?q=${Uri.encodeQueryComponent(trimmed)}'),
      );
      if (serverData != null) {
        final rawSongs = [
          ...(serverData['songs'] as List<dynamic>? ?? const []),
          ...(serverData['videos'] as List<dynamic>? ?? const []),
        ];
        final tracks = <GemaTrack>[];
        for (final item in rawSongs) {
          if (item is! Map) continue;
          final videoId = (item['videoId'] ?? '').toString();
          if (videoId.isEmpty) continue;
          final albumRaw = item['album'];
          final albumName = albumRaw is Map
              ? albumRaw['name']?.toString()
              : albumRaw?.toString();
          tracks.add(
            GemaTrack(
              id: videoId,
              title: (item['title'] ?? 'Tanpa Judul').toString(),
              artist: (item['artist'] ?? 'GemaMusic').toString(),
              album: albumName,
              artworkUrl: item['thumbnail']?.toString(),
              audioUrl: '$base/api/music/stream/$videoId',
              durationMs: item['durationSec'] is num
                  ? ((item['durationSec'] as num) * 1000).round()
                  : null,
            ),
          );
        }
        final deduped = _dedupe(tracks);
        if (deduped.isNotEmpty) {
          _searchCache[cacheKey] = deduped;
          return deduped;
        }
      }
    }

    // 2. Primary: Direct YouTube Music scrape (exact same source & full catalog as GemaMusic web!)
    var ytResults = await _searchYouTubeMusic(trimmed, limit: limit);
    if (ytResults.isEmpty && !_lastSearchNetworkFailed) {
      // Filter "Lagu" kadang kosong untuk kueri tertentu -> coba pencarian umum.
      ytResults = await _searchYouTubeMusic(trimmed, limit: limit, useFilter: false);
    }
    if (ytResults.isNotEmpty) {
      _searchCache[cacheKey] = ytResults;
      return ytResults;
    }

    // 3. Fallback: iTunes public catalog
    final itunesResults = await _searchItunes(trimmed, limit: limit);
    if (itunesResults.isNotEmpty) {
      _searchCache[cacheKey] = itunesResults;
      return itunesResults;
    }
    if (_lastSearchNetworkFailed && _itunesFailed) {
      throw const GemaSearchException(
        'Tidak dapat terhubung ke katalog musik. Periksa koneksi internet lalu coba lagi.',
      );
    }
    return itunesResults;
  }

  Future<GemaHomeFeed> fetchHomeFeed({bool forceRefresh = false}) async {
    if (!forceRefresh && _cachedHome != null) return _cachedHome!;

    final results = await Future.wait([
      searchTracks('Bernadya', limit: 8),
      searchTracks('Tulus Mahalini Sal Priadi', limit: 12),
      searchTracks('Billie Eilish Bruno Mars The Weeknd', limit: 12),
      searchTracks('Juicy Luicy Hindia The Lantis', limit: 10),
    ]);

    // Utamakan lagu yang punya foto album asli (bukan frame video / placeholder).
    List<GemaTrack> photoFirst(List<GemaTrack> list) {
      final withArt = list.where((t) {
        final a = t.artworkUrl;
        return a != null && a.trim().isNotEmpty && !isGemaVideoFrameUrl(a);
      }).toList();
      return withArt.length >= 4 ? withArt : list;
    }

    final bernadya = photoFirst(results[0]);
    final indoPop = photoFirst(results[1]);
    final globalHits = photoFirst(results[2]);
    final viralIndo = photoFirst(results[3]);

    final allIndo = _dedupe([...bernadya, ...indoPop, ...viralIndo]);
    final allGlobal = _dedupe([...globalHits]);
    final bestNew = _dedupe([
      ...bernadya.take(4),
      ...globalHits.take(4),
      ...indoPop.take(4),
    ]);

    final hero = <GemaTrack>[
      if (bernadya.isNotEmpty) bernadya.first,
      if (globalHits.isNotEmpty) globalHits.first,
      if (globalHits.length > 1) globalHits[1],
      if (indoPop.isNotEmpty) indoPop.first,
    ];

    final artistMap = <String, GemaArtistProfile>{};
    for (final t in [...allIndo, ...allGlobal]) {
      final primaryArtist = t.artist.split(',').first.split('&').first.trim();
      if (primaryArtist.isEmpty || artistMap.containsKey(primaryArtist)) continue;
      artistMap[primaryArtist] = GemaArtistProfile(
        name: primaryArtist,
        subtitle: 'Artis Populer',
        artworkUrl: t.artworkUrl,
      );
      if (artistMap.length >= 10) break;
    }

    final feed = GemaHomeFeed(
      heroTracks: _dedupe(hero),
      bestNewTracks: bestNew.take(12).toList(),
      viralIndoTracks: allIndo.take(12).toList(),
      trendingTracks: allGlobal.take(10).toList(),
      indonesianHits: allIndo.take(10).toList(),
      topArtists: artistMap.values.toList(),
    );

    if (feed.bestNewTracks.isNotEmpty || feed.trendingTracks.isNotEmpty) {
      _cachedHome = feed;
    }
    return feed;
  }

  // ---------------------------------------------------------------------------
  // Chart: jumlah lagu HARUS sama dengan angka di judulnya
  // (Top 100 -> 100 lagu bernomor 1..100, Top 25 -> 25 lagu, daftar pilihan -> 30)
  // ---------------------------------------------------------------------------

  /// Jumlah lagu yang harus tampil untuk sebuah chart.
  static int chartTargetSize(GemaChartCollection chart) {
    switch (chart.kind) {
      case 'top100':
        return 100;
      case 'city':
        return 25;
      default:
        return 30;
    }
  }

  /// Judul yang jujur: bila katalog hanya menghasilkan kurang dari target,
  /// angka di judul menyesuaikan jumlah lagu sebenarnya (mis. "Top 87: Indonesia").
  static String chartDisplayTitle(GemaChartCollection chart, int count) {
    final target = chartTargetSize(chart);
    if (chart.kind == 'curated' || count <= 0 || count >= target) return chart.title;
    return chart.title.replaceFirst(RegExp('\\b$target\\b'), '$count');
  }

  /// Beberapa pencarian per chart (artis/genre berbeda) supaya cukup untuk 100 lagu.
  static const Map<String, List<String>> _chartQueries = {
    'city-jakarta': [
      'Pop Indonesia Viral Jakarta Hits Bernadya Tulus',
      'Hindia Sal Priadi Nadin Amizah Hits',
      'Mahalini Lyodra Tiara Andini Hits',
    ],
    'city-bandung': [
      'Indie Pop Bandung Juicy Luicy Maliq The Panturas',
      'Pamungkas Reality Club Hal Fourtwnty Hits',
      'Efek Rumah Kaca Barasuara Hits Indie Indonesia',
    ],
    'city-surabaya': [
      'Lagu Pop Jawa Indonesia Hits Terbaru',
      'Denny Caknan Guyon Waton Happy Asmara',
      'Tri Suaka Nabila Maharani Hits',
    ],
    'city-bali': [
      'Sunset Chill Acoustic Tropical Pop Hits',
      'Jason Mraz Jack Johnson Surf Acoustic Hits',
      'Bali Chill Reggae Indonesia Hits',
    ],
    'city-london': [
      'London UK Pop Indie R&B Hits',
      'Dua Lipa Raye Central Cee Hits',
      'Sam Fender Olivia Dean Arctic Monkeys Hits',
    ],
    'city-tokyo': [
      'Tokyo City Pop J-Pop Trending',
      'YOASOBI Fujii Kaze Official HIGE DANdism Hits',
      'Vaundy Ado Aimyon Hits',
    ],
    'pl-indo-today': [
      'Indonesian Music Today Pop Hits',
      'Bernadya Tulus Hindia Sal Priadi',
      'Lagu Indonesia Terpopuler 2025',
    ],
    'pl-todays-hits': [
      'Todays Hits Pop Global 2025',
      'Taylor Swift Sabrina Carpenter Billie Eilish',
      'The Weeknd Dua Lipa Olivia Rodrigo Hits',
    ],
    'pl-spatial-indo': [
      'Tulus Nadin Amizah Hindia Sal Priadi',
      'Raisa Isyana Sarasvati Rizky Febian',
      'Fiersa Besari Pamungkas Juicy Luicy',
    ],
    'top100-id': [
      'Top 100 Indonesia Pop Hits Terbaru',
      'Bernadya Tulus Hindia Sal Priadi',
      'Juicy Luicy Mahalini Lyodra Tiara Andini',
      'Raisa Isyana Sarasvati Rizky Febian Fiersa Besari',
      'Nadin Amizah Pamungkas Reality Club Hal',
      'Lagu Viral TikTok Indonesia Terbaru',
      'Dewa 19 NOAH Sheila On 7 Hits',
      'Lagu Indonesia Terpopuler 2025',
      'Lagu Galau Indonesia Hits Terbaru',
    ],
    'top100-global': [
      'Global Top 100 Pop Hits 2025',
      'Taylor Swift Sabrina Carpenter Chappell Roan Billie Eilish',
      'The Weeknd Dua Lipa Ariana Grande Olivia Rodrigo',
      'Bruno Mars Lady Gaga ROSE APT Die With A Smile',
      'Ed Sheeran Coldplay Imagine Dragons Hits',
      'Drake Travis Scott Kendrick Lamar Hits',
      'Tate McRae Doechii Gracie Abrams Benson Boone',
      'Bad Bunny Karol G Shakira Latin Hits',
      'Post Malone Morgan Wallen Zach Bryan Hits',
    ],
    'top100-us': [
      'Billboard Top 100 USA Hits',
      'Morgan Wallen Luke Combs Zach Bryan Hits',
      'Taylor Swift Sabrina Carpenter Olivia Rodrigo',
      'SZA Doja Cat Kendrick Lamar Hits',
      'Post Malone Travis Scott Drake Hits',
      'Billie Eilish Lana Del Rey Lorde Hits',
      'Bruno Mars Lady Gaga Chappell Roan',
      'Benson Boone Teddy Swims Noah Kahan Hits',
      'Hot Country Pop Rap R&B Hits USA',
    ],
    'top100-uk': [
      'UK Top 40 Official Chart Hits',
      'Dua Lipa Raye Central Cee Hits',
      'Harry Styles Lewis Capaldi Sam Smith Hits',
      'Ed Sheeran Coldplay Adele Hits',
      'Olivia Dean Sam Fender Arctic Monkeys Hits',
      'Charli XCX Self Esteem Jorja Smith Hits',
      'Calvin Harris Fred again Disclosure Hits',
      'Stormzy Dave Little Simz UK Rap Hits',
      'Rag n Bone Man Tom Odell Hozier Hits',
    ],
    'top100-jp': [
      'J-Pop Top Hits Japan YOASOBI Fujii Kaze',
      'Official HIGE DANdism Ado Kenshi Yonezu',
      'Aimyon Mrs. GREEN APPLE Vaundy',
      'Utada Hikaru Eve Yorushika Tuyu',
      'Creepy Nuts Hoshino Gen Back Number',
      'RADWIMPS King Gnu Kana-Boon Lisa',
      'Anime Openings Japan Hits LiSA Aimer',
      'Tatsuro Yamashita Mariya Takeuchi City Pop',
      'Ikimono-gakari Ikimonogakari Spitz Mr.Children',
    ],
    'top100-kr': [
      'K-Pop Top Chart Hits Korea',
      'NewJeans aespa IVE LE SSERAFIM',
      'BTS Jungkook Jimin V Hits',
      'BLACKPINK Jennie Lisa ROSE Hits',
      'Stray Kids SEVENTEEN TWICE Hits',
      'IU Taeyeon Zico Hits',
      'ILLIT BABYMONSTER ITZY Hits',
      'ENHYPEN TXT ATEEZ Hits',
      'Korean Ballad Hits Akmu Paul Kim',
    ],
  };

  final Map<String, List<GemaTrack>> _chartCache = {};

  static final RegExp _chartJunkRegex = RegExp(
    r'sped up|speed up|slowed|nightcore|karaoke|instrumental|8d audio|reverb|full album|medley|non[- ]?stop|compilation|playlist|jedag|jedug',
    caseSensitive: false,
  );

  List<String> _chartQueriesFor(GemaChartCollection chart) {
    final custom = _chartQueries[chart.id];
    if (custom != null && custom.isNotEmpty) return custom;
    final parts = chart.query.split(' ').where((p) => p.trim().isNotEmpty).toList();
    final out = <String>[chart.query.trim()];
    if (parts.length >= 4) {
      final mid = parts.length ~/ 2;
      out.add(parts.take(mid).join(' '));
      out.add(parts.skip(mid).join(' '));
    }
    return out;
  }

  bool _isGenuineChartSong(GemaTrack t) {
    final d = t.durationMs;
    if (d != null && d > 540000) return false; // > 9 menit: bukan lagu tunggal
    return !_chartJunkRegex.hasMatch(t.title);
  }

  String _chartNameKey(GemaTrack t) {
    final title = t.title
        .toLowerCase()
        .replaceAll(RegExp(r'\s*[\(\[][^\)\]]*[\)\]]'), '')
        .trim();
    final artist = t.artist.split(',').first.split('&').first.trim().toLowerCase();
    return '$title::$artist';
  }

  /// Gabung beberapa hasil pencarian secara bergiliran (agar campuran artis),
  /// buang duplikat/versi sampah, utamakan lagu ber-foto album HD.
  List<GemaTrack> _mergeChartTracks(List<List<GemaTrack>> lists, int limit) {
    final seenIds = <String>{};
    final seenNames = <String>{};
    final withArt = <GemaTrack>[];
    final all = <GemaTrack>[];
    var maxLen = 0;
    for (final l in lists) {
      if (l.length > maxLen) maxLen = l.length;
    }
    for (var i = 0; i < maxLen; i++) {
      for (final list in lists) {
        if (i >= list.length) continue;
        final t = list[i];
        if (!_isGenuineChartSong(t)) continue;
        final nameKey = _chartNameKey(t);
        if (seenIds.contains(t.id) || seenNames.contains(nameKey)) continue;
        seenIds.add(t.id);
        seenNames.add(nameKey);
        all.add(t);
        final art = t.artworkUrl;
        if (art != null && art.trim().isNotEmpty && !isGemaVideoFrameUrl(art)) {
          withArt.add(t);
        }
      }
    }
    final pool = withArt.length >= limit ? withArt : all;
    return pool.take(limit).toList();
  }

  Future<List<GemaTrack>> fetchChartTracks(
    GemaChartCollection chart, {
    bool forceRefresh = false,
  }) async {
    if (!forceRefresh) {
      final cached = _chartCache[chart.id];
      if (cached != null && cached.isNotEmpty) return cached;
    }
    final target = chartTargetSize(chart);
    final base = _chartQueriesFor(chart);

    final lists = <List<GemaTrack>>[];
    lists.addAll(await Future.wait(base.map((q) => searchTracks(q, limit: 24))));
    var merged = _mergeChartTracks(lists, target);

    // Belum cukup? Perluas dengan variasi pencarian sampai tepat sebanyak target.
    if (merged.length < target) {
      const suffixes = <String>[' lagu terpopuler', ' best songs', ' official audio'];
      for (final suffix in suffixes) {
        if (merged.length >= target) break;
        lists.addAll(
          await Future.wait(base.map((q) => searchTracks('$q$suffix', limit: 24))),
        );
        merged = _mergeChartTracks(lists, target);
      }
    }

    if (merged.isNotEmpty) _chartCache[chart.id] = merged;
    return merged;
  }

  /// Fetches similar / related tracks for the Full-Screen Player `Serupa` tab.
  Future<List<GemaTrack>> fetchSimilarTracks(GemaTrack track) async {
    final primaryArtist = track.artist.split(',').first.split('&').first.trim();
    final found = await searchTracks('$primaryArtist popular songs', limit: 14);
    return found.where((t) => t.id != track.id).take(12).toList();
  }

  /// Fetches duration-matched real timestamped LRC synced lyrics from LRCLIB
  /// (exact same matching & LRC [offset:ms] parsing as GemaMusic web).
  Future<GemaLyricsResult> fetchSyncedLyrics(GemaTrack track) async {
    final key = '${track.title.toLowerCase()}::${track.artist.toLowerCase()}';
    final cached = _lyricsCache[key];
    if (cached != null) return cached;

    final cleanTitle = track.title
        .replaceAll(RegExp(r'\s*\([^)]*\)'), '')
        .replaceAll(RegExp(r'\s*\[[^\]]*\]'), '')
        .trim();
    final cleanArtist = track.artist.split(',').first.split('&').first.trim();
    final targetSec = track.durationMs != null ? track.durationMs! / 1000.0 : 0.0;

    final uri = Uri.https('lrclib.net', '/api/search', {
      'track_name': cleanTitle,
      'artist_name': cleanArtist,
    });

    final list = await _getJsonList(uri);
    if (list != null && list.isNotEmpty) {
      Map<dynamic, dynamic>? bestSynced;
      double bestSyncedDiff = double.infinity;

      for (final item in list) {
        if (item is! Map) continue;
        final hasSynced = item['syncedLyrics']?.toString().trim().isNotEmpty ?? false;
        if (!hasSynced) continue;
        final candDur = item['duration'] is num ? (item['duration'] as num).toDouble() : 0.0;
        final diff = (targetSec > 45 && candDur > 0)
            ? (candDur - targetSec).abs()
            : 0.0;
        if (diff < bestSyncedDiff) {
          bestSyncedDiff = diff;
          bestSynced = item;
        }
      }

      final chosen = bestSynced ?? (list.first is Map ? list.first as Map : null);
      if (chosen != null) {
        final syncedRaw = chosen['syncedLyrics']?.toString() ?? '';
        if (syncedRaw.trim().isNotEmpty) {
          final parsed = _parseLrc(syncedRaw);
          if (parsed.isNotEmpty) {
            final res = GemaLyricsResult(
              lines: parsed,
              synced: true,
              source: 'LRCLIB · Sinkronisasi Presisi',
            );
            _lyricsCache[key] = res;
            return res;
          }
        }
        final plainRaw = chosen['plainLyrics']?.toString() ?? '';
        if (plainRaw.trim().isNotEmpty) {
          final rawLines = plainRaw
              .split('\n')
              .map((l) => l.trim())
              .where((l) => l.isNotEmpty)
              .toList();
          final totalSpan = targetSec > 45 ? targetSec - 8.0 : 180.0;
          final step = rawLines.isEmpty
              ? 3.0
              : (totalSpan / rawLines.length).clamp(2.0, 5.0);
          final synthetic = [
            for (var i = 0; i < rawLines.length; i++)
              GemaLyricLine(timeSec: 4.0 + i * step, text: rawLines[i]),
          ];
          final res = GemaLyricsResult(
            lines: synthetic,
            synced: false,
            source: 'LRCLIB · Estimasi Waktu',
          );
          _lyricsCache[key] = res;
          return res;
        }
      }
    }

    const empty = GemaLyricsResult(lines: [], synced: false, source: 'LRCLIB');
    _lyricsCache[key] = empty;
    return empty;
  }

  /// Translates lyric lines live to Indonesian ('id') or English ('en') directly on-device
  /// matching GemaMusic web's `Terjemahkan` feature.
  Future<Map<int, String>> translateLyricsLines(
    String trackId,
    List<GemaLyricLine> lines, {
    required String targetLang,
  }) async {
    final cacheKey = '$trackId::$targetLang';
    final cached = _translationCache[cacheKey];
    if (cached != null) return cached;

    final translatedMap = <int, String>{};
    // Batch lines in groups of 18 to stay safely within query URL limits
    const batchSize = 18;
    for (var start = 0; start < lines.length; start += batchSize) {
      final end = (start + batchSize).clamp(0, lines.length);
      final indices = <int>[];
      final texts = <String>[];
      for (var i = start; i < end; i++) {
        if (!lines[i].isInterlude && lines[i].text.trim().isNotEmpty) {
          indices.add(i);
          texts.add(lines[i].text.trim());
        }
      }
      if (texts.isEmpty) continue;

      final joined = texts.join('\n');
      final uri = Uri.https('translate.googleapis.com', '/translate_a/single', {
        'client': 'gtx',
        'sl': 'auto',
        'tl': targetLang,
        'dt': 't',
        'q': joined,
      });

      final json = await _getJsonList(uri, timeout: const Duration(seconds: 8));
      if (json != null && json.isNotEmpty && json[0] is List) {
        final buffer = StringBuffer();
        for (final seg in json[0] as List) {
          if (seg is List && seg.isNotEmpty && seg[0] != null) {
            buffer.write(seg[0].toString());
          }
        }
        final outLines = buffer.toString().split('\n');
        for (var j = 0; j < indices.length && j < outLines.length; j++) {
          final t = outLines[j].trim();
          if (t.isNotEmpty) {
            translatedMap[indices[j]] = t;
          }
        }
      }
    }

    if (translatedMap.isNotEmpty) {
      _translationCache[cacheKey] = translatedMap;
    }
    return translatedMap;
  }

  List<GemaLyricLine> _parseLrc(String lrc) {
    final offsetMatch = RegExp(r'\[offset:\s*([+-]?\d+)\]', caseSensitive: false)
        .firstMatch(lrc);
    final offsetSec =
        offsetMatch != null ? (int.tryParse(offsetMatch.group(1)!) ?? 0) / 1000.0 : 0.0;

    final regex = RegExp(r'\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]');
    final lines = <GemaLyricLine>[];

    for (final rawLine in lrc.split('\n')) {
      final matches = regex.allMatches(rawLine).toList();
      if (matches.isEmpty) continue;
      final text = rawLine.replaceAll(regex, '').trim();
      final isInterlude = text.isEmpty || text == '♪' || text == '♫' || text == '...';

      for (final m in matches) {
        final min = int.tryParse(m.group(1) ?? '0') ?? 0;
        final sec = int.tryParse(m.group(2) ?? '0') ?? 0;
        final fracStr = (m.group(3) ?? '0').padRight(3, '0').substring(0, 3);
        final ms = int.tryParse(fracStr) ?? 0;
        final totalSec = (min * 60.0 + sec + ms / 1000.0 - offsetSec).clamp(0.0, 7200.0);
        lines.add(
          GemaLyricLine(
            timeSec: totalSec,
            text: isInterlude ? '' : text,
            isInterlude: isInterlude,
          ),
        );
      }
    }

    lines.sort((a, b) => a.timeSec.compareTo(b.timeSec));
    return lines;
  }
}

/// Error pencarian yang aman ditampilkan ke pengguna.
class GemaSearchException implements Exception {
  final String message;
  const GemaSearchException(this.message);

  @override
  String toString() => message;
}
