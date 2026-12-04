import 'gema_track.dart';

/// Mode tampilan kartu Dynamic Island saat melebar.
///
/// - [player]  : cover besar + progres + kontrol (tampilan lama).
/// - [lyrics]  : 3 baris lirik bergulir halus, baris aktif terang.
/// - [karaoke] : satu baris besar yang terisi warna mengikuti lagu + baris berikutnya.
enum GemaIslandMode {
  player,
  lyrics,
  karaoke;

  /// Label singkat untuk tooltip / aksesibilitas.
  String get label {
    switch (this) {
      case GemaIslandMode.player:
        return 'Pemutar';
      case GemaIslandMode.lyrics:
        return 'Lirik';
      case GemaIslandMode.karaoke:
        return 'Karaoke';
    }
  }

  /// Nama stabil untuk disimpan (mis. SharedPreferences).
  static GemaIslandMode fromName(String? name) {
    for (final m in GemaIslandMode.values) {
      if (m.name == name) return m;
    }
    return GemaIslandMode.player;
  }
}

/// Satu baris lirik bertimestamp untuk island.
class GemaIslandLyricLine {
  final double timeSec;
  final String text;
  final bool isInterlude;

  const GemaIslandLyricLine({
    required this.timeSec,
    required this.text,
    this.isInterlude = false,
  });

  bool get isBlank => isInterlude || text.trim().isEmpty;
}

/// Hasil pemuatan lirik untuk satu lagu.
class GemaIslandLyrics {
  final List<GemaIslandLyricLine> lines;

  /// True bila timestamp berasal dari LRC asli (bukan estimasi).
  final bool synced;

  const GemaIslandLyrics({required this.lines, this.synced = true});

  static const GemaIslandLyrics empty =
      GemaIslandLyrics(lines: <GemaIslandLyricLine>[], synced: false);

  bool get isEmpty => lines.isEmpty;
}

/// Pemuat lirik yang disuplai aplikasi (plugin sendiri tidak tahu sumber lirik).
/// Boleh melempar error / mengembalikan [GemaIslandLyrics.empty] bila tidak ada.
typedef GemaIslandLyricsLoader = Future<GemaIslandLyrics> Function(GemaTrack track);
