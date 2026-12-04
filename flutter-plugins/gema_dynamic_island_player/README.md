# gema_dynamic_island_player

Plugin Flutter **Music Player + Dynamic Island** siap pasang untuk **Gema Music**, menggabungkan UI **Liquid Glass** (terinspirasi Auralys Music & iOS Dynamic Island) di Flutter (Dart) dengan mesin audio native Android (Kotlin) berbasis **Media3 ExoPlayer**, **MediaSessionCompat**, **Foreground Service**, dan **NotificationCompat.MediaStyle**.

Dirancang khusus agar bisa langsung dipasang ke proyek Flutter yang sudah ada **tanpa merusak struktur aplikasi lama**.

---

## Fitur Utama

1. **Mini Island** — Kapsul mengambang di bagian atas layar menampilkan cover album, judul/artis, indikator gelombang real-time, dan garis progress tipis.
2. **Expanded Island** — Melebar halus menggunakan kurva animasi spring saat disentuh (tap/swipe), lengkap dengan blur Liquid Glass ringan.
3. **Music Controls** — Play, Pause, Next, Previous, Seek, dan Stop langsung dari pulau maupun aplikasi.
4. **Live Progress** — Progress bar interaktif berjalan real-time dan berhenti saat jeda agar hemat baterai.
5. **Album Artwork Transitions** — Transisi scale + fade mulus setiap kali lagu berganti.
6. **Live Activity** — Sinkronisasi dua arah yang stabil antara Flutter (`EventChannel` / `MethodChannel`) dan Android Service.
7. **Lock Screen Controls** — Kontrol media & artwork aktif di layar kunci melalui `MediaSessionCompat`.
8. **Notification Controls** — Panel notifikasi media lengkap (`NotificationCompat.MediaStyle`) untuk background playback.

---

## Struktur Folder Plugin

```text
gema_dynamic_island_player/
├── pubspec.yaml
├── README.md
├── lib/
│   ├── gema_dynamic_island_player.dart
│   └── src/
│       ├── models/gema_track.dart
│       ├── platform/gema_player_platform.dart
│       ├── controller/gema_player_controller.dart
│       └── ui/gema_dynamic_island.dart
├── android/
│   ├── build.gradle
│   ├── proguard-rules.pro
│   └── src/main/
│       ├── AndroidManifest.xml
│       └── kotlin/com/gemamusic/dynamicisland/
│           ├── GemaDynamicIslandPlayerPlugin.kt
│           ├── model/GemaTrackData.kt
│           └── service/
│               ├── GemaPlaybackService.kt
│               └── GemaMediaNotificationManager.kt
└── example/
    └── lib/main.dart
```

---

## Instalasi ke Proyek Flutter yang Sudah Ada

### Opsi 1 — Instalasi Lokal via `flutter pub add` (Direkomendasikan)

1. Ekstrak folder `gema_dynamic_island_player/` ke dalam direktori proyek Anda, misalnya di `packages/gema_dynamic_island_player`.
2. Jalankan perintah berikut dari root proyek Flutter Anda:

```bash
flutter pub add gema_dynamic_island_player --path=./packages/gema_dynamic_island_player
```

### Opsi 2 — Menambahkan Langsung di `pubspec.yaml`

```yaml
dependencies:
  gema_dynamic_island_player:
    path: ./packages/gema_dynamic_island_player
```

Lalu jalankan:

```bash
flutter pub get
```

### Opsi 3 — Instalasi dari Git Repository

```bash
flutter pub add gema_dynamic_island_player \
  --git-url=https://github.com/your-org/gema_dynamic_island_player.git
```

---

## Konfigurasi Android Modern (Android 13–15)

Plugin ini sudah otomatis mendeklarasikan permission berikut melalui manifest merger:
- `INTERNET`
- `FOREGROUND_SERVICE`
- `FOREGROUND_SERVICE_MEDIA_PLAYBACK`
- `POST_NOTIFICATIONS`
- `WAKE_LOCK`

Pastikan pada `android/app/build.gradle` proyek host Anda:
- `minSdk` minimal **23**
- `compileSdk` minimal **34** (atau **35**)
- Pada **Android 13+ (API 33+)**, minta izin runtime `POST_NOTIFICATIONS` saat onboarding atau sebelum memutar lagu pertama agar notifikasi media selalu tampil di notification shade & lock screen.

---

## Cara Penggunaan (Drop-In di Aplikasi yang Sudah Ada)

Cukup bungkus `MaterialApp.builder` dengan `GemaDynamicIslandOverlay` — Anda tidak perlu mengubah navigasi atau halaman yang sudah ada:

```dart
import 'package:flutter/material.dart';
import 'package:gema_dynamic_island_player/gema_dynamic_island_player.dart';

class MyApp extends StatefulWidget {
  const MyApp({super.key});

  @override
  State<MyApp> createState() => _MyAppState();
}

class _MyAppState extends State<MyApp> {
  final _player = GemaPlayerController();

  @override
  void initState() {
    super.initState();
    _player.initialize();
  }

  @override
  void dispose() {
    _player.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      builder: (context, child) {
        return GemaDynamicIslandOverlay(
          controller: _player,
          accentColor: const Color(0xFFFA243C),
          child: child ?? const SizedBox.shrink(),
        );
      },
      home: YourExistingHomePage(player: _player),
    );
  }
}
```

### Memutar Antrean Lagu dari Halaman Mana Pun

```dart
await _player.setQueue(
  const [
    GemaTrack(
      id: 'track-1',
      title: 'Hati-Hati di Jalan',
      artist: 'Tulus',
      album: 'Manusia',
      audioUrl: 'https://cdn.example.com/audio/hati-hati.mp3',
      artworkUrl: 'https://cdn.example.com/art/hati-hati.jpg',
    ),
  ],
  initialIndex: 0,
  autoPlay: true,
);
```

### Kontrol Programatis

```dart
await _player.play();
await _player.pause();
await _player.togglePlayPause();
await _player.next();
await _player.previous();
await _player.seekTo(const Duration(seconds: 42));
await _player.stop();

// Kontrol ekspansi Dynamic Island
_player.expandIsland();
_player.collapseIsland();
```

## Pembaruan: Dynamic Island melayang, performa, UI Apple Music

- **Dynamic Island di luar aplikasi** (Android): overlay native yang muncul di atas aplikasi lain saat app di latar belakang dan musik aktif. Tap = kontrol (play/pause, next/prev, seek), geser = pindah posisi, ikon panah = buka aplikasi. Aktifkan lewat Beranda → ikon akun → "Dynamic Island di Luar Aplikasi" (meminta izin "Tampil di atas aplikasi lain").
- **Ringan**: posisi lagu tidak lagi rebuild seluruh app (`positionNotifier`), ticker native 500ms, blur/BackdropFilter dimatikan default (`GemaPerf.blurEnabled`), gambar di-decode sesuai ukuran, tab dibuat lazy.
- **Search**: perbaikan API key YouTube Music (fallback), cookie consent, state error + "Coba Lagi", UI ala Apple Music (kategori, hasil teratas, artis, lagu).
- **Pemutar & halaman** ala Apple Music, responsif (HP, tablet, landscape).

---

## Mode Kartu Island & Lirik Animasi

Saat island melebar menjadi kartu, ada **3 mode** yang bisa diganti-ganti:

| Mode | Tampilan |
| --- | --- |
| **Pemutar** | Cover besar + progres + kontrol (tampilan lama). |
| **Lirik** | 3 baris lirik bergulir halus; baris aktif terang & besar, tetangganya redup. |
| **Karaoke** | Satu baris besar yang terisi putih mengikuti lagu + pratinjau baris berikutnya. |

**Cara ganti mode:** ketuk pil 3 ikon di kiri bawah kartu, atau **geser kiri/kanan** pada kartu.
Ketuk area lirik untuk membuka lirik layar penuh. Pilihan mode tersimpan (SharedPreferences di app contoh).

### Pasang di aplikasi

Plugin tidak tahu sumber lirik, jadi aplikasi cukup memberi `lyricsLoader`:

```dart
GemaDynamicIslandOverlay(
  controller: player,
  lyricsLoader: (track) async {
    final res = await catalog.fetchSyncedLyrics(track); // sumber lirik app-mu
    return GemaIslandLyrics(
      synced: res.synced,
      lines: [
        for (final l in res.lines)
          GemaIslandLyricLine(timeSec: l.timeSec, text: l.text, isInterlude: l.isInterlude),
      ],
    );
  },
  lyricOffsetProvider: () => appState.lyricOffset, // opsional
  child: child,
)
```

Tanpa `lyricsLoader`, island tampil persis seperti sebelumnya (hanya mode Pemutar).
Mode juga bisa diatur dari kode: `controller.setIslandMode(GemaIslandMode.karaoke)`,
`controller.cycleIslandMode()`, dan simpan pilihan lewat `controller.onIslandModeChanged`.

### Kenapa ringan

- Tanpa blur / `BackdropFilter` / `Opacity` (redup = alpha warna teks, jadi tanpa `saveLayer`).
- Gulir baris hanya `Transform` (tidak ada relayout teks per frame), satu `AnimationController`.
- Isi karaoke digambar satu `CustomPainter`: teks di-layout sekali, per frame hanya `clipRect` + paint.
- Jam lirik hanya jalan saat lagu diputar: mode Lirik memakai `Timer` 90 ms (tidak memaksa frame),
  hanya Karaoke yang memakai `Ticker`. Saat jeda / mode Pemutar, beban nol.
- Widget tidak rebuild tiap tick; rebuild hanya saat baris aktif berganti.

### Lirik di Dynamic Island luar aplikasi & kartu media

Island **melayang native di luar aplikasi** (overlay Kotlin) kini memakai lirik & 3 mode yang sama:

- `GemaDynamicIslandOverlay` otomatis mendaftarkan `lyricsLoader` ke controller
  (`controller.bindLyricsSource`). Controller memuat lirik tiap lagu berganti lalu mengirimnya ke native
  (`setLyrics`), jadi lirik tetap jalan walau island di dalam app tidak sedang terbuka.
- **Pil mini**: di mode Lirik/Karaoke menampilkan baris lirik aktif sebagai ganti judul.
- **Kartu**: mode Pemutar / Lirik (3 baris bergulir) / Karaoke (baris terisi putih). Ganti mode lewat
  **pil 3 ikon** di bawah kontrol atau **geser kiri/kanan** di area lirik; ketuk area lirik membuka app.
- **Sinkron dua arah**: ganti mode di island luar app ikut mengganti island di dalam app (dan sebaliknya),
  pilihan tersimpan lewat `onIslandModeChanged`. Mode juga disimpan native agar benar saat Flutter belum jalan.
- **Kartu media / notifikasi / layar kunci**: di mode Lirik/Karaoke, subjudul (baris artis) menampilkan lirik
  yang sedang dinyanyikan, plus tombol **Mode: ...** untuk berganti mode langsung dari kartu media.
- Offset lirik: panggil `controller.pushLyricOffset()` setelah user mengubah sinkronisasi.

Tanpa `lyricsLoader` atau saat lirik tidak ditemukan, island & kartu media tampil seperti biasa (hanya Pemutar).
