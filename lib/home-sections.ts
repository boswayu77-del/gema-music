import type { HomeFeedData, NavRoute, Track } from './types';
import { hasHdArtwork } from './artwork';

export interface EditorialHeroCard {
  id: string;
  kicker: string;
  title: string;
  subtitle: string;
  caption: string;
  accentGradient: string;
  track: Track;
}

export interface ChartCardMeta {
  id: string;
  badge: string;
  region: string;
  title: string;
  subtitle: string;
  /** Primary search query (kept for backwards compatibility). */
  query: string;
  /** How many ranked songs this chart must contain (100 for "Top 100", 25 for "Top 25"). */
  size: number;
  /** Search queries merged server-side to fill `size` unique songs. */
  queries: string[];
  palette: [string, string, string, string];
}

export interface CuratedPlaylistMeta {
  id: string;
  title: string;
  subtitle: string;
  displayLabel: string;
  query: string;
  /** Extra queries merged to fill the playlist. */
  queries: string[];
  /** Number of songs the playlist should contain. */
  size: number;
  gradient: string;
  accent: string;
}

export interface ExploreDirectoryLink {
  id: string;
  label: string;
  hint: string;
  route: NavRoute;
}

const HERO_ACCENTS = [
  'from-[#6F1D2C]/85 via-[#231426]/80 to-[#0B0B0E]/92',
  'from-[#1E3A5F]/85 via-[#172136]/80 to-[#0B0B0E]/92',
  'from-[#4A2545]/85 via-[#1F172C]/80 to-[#0B0B0E]/92',
  'from-[#1C473C]/85 via-[#122624]/80 to-[#0B0B0E]/92',
];

const HERO_KICKERS = [
  'Sorotan Utama',
  'Single Pilihan',
  'Tren Global',
  'Rekomendasi Editor',
];

export function chunkTracksIntoColumns<T>(items: T[], rowsPerColumn = 4): T[][] {
  if (!Array.isArray(items) || items.length === 0) return [];
  const safeRows = Math.max(1, Math.floor(rowsPerColumn));
  const columns: T[][] = [];
  for (let i = 0; i < items.length; i += safeRows) {
    columns.push(items.slice(i, i + safeRows));
  }
  return columns;
}

export function buildEditorialHeroCards(
  data: HomeFeedData | null
): EditorialHeroCard[] {
  if (!data) return [];

  const pool: Track[] = [];
  const seen = new Set<string>();
  const addTrack = (t: Track | null | undefined) => {
    if (!t?.videoId || seen.has(t.videoId)) return;
    seen.add(t.videoId);
    pool.push(t);
  };

  addTrack(data.featured);
  for (const t of data.trendingTracks.slice(0, 2)) addTrack(t);
  for (const t of data.indonesianHits.slice(0, 3)) addTrack(t);
  for (const t of data.quickPicks.slice(0, 3)) addTrack(t);

  // Photos-only policy: the hero is a big picture, so prefer songs with a real HD cover.
  const withArt = pool.filter((t) => hasHdArtwork(t));
  const heroPool = withArt.length > 0 ? withArt : pool;

  return heroPool.slice(0, 4).map((track, idx) => ({
    id: `hero-${track.videoId}`,
    kicker: HERO_KICKERS[idx] || 'Pilihan Hari Ini',
    title: track.title,
    subtitle: track.artist,
    caption:
      idx === 0
        ? `Putar audio jernih dengan lirik tersinkronisasi dari ${track.artist}.`
        : idx === 1
          ? `Lagu populer yang sedang ramai didengarkan di seluruh dunia.`
          : idx === 2
            ? `Pilihan musik terbaik dari katalog populer hari ini.`
            : `Suasana segar untuk menemani aktivitas dan waktu santaimu.`,
    accentGradient: HERO_ACCENTS[idx % HERO_ACCENTS.length],
    track,
  }));
}

export const TOP_100_SIZE = 100;
export const CITY_TOP_SIZE = 25;
export const CURATED_PLAYLIST_SIZE = 30;

export const DAILY_TOP_100_CHARTS: ChartCardMeta[] = [
  {
    id: 'top100-id',
    badge: 'Top 100',
    region: 'Indonesia',
    title: 'Top 100: Indonesia',
    subtitle: 'GemaMusic Tangga Lagu',
    query: 'Top 100 Indonesia Pop Hits Terbaru',
    size: TOP_100_SIZE,
    queries: [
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
    palette: ['#FA243C', '#E11D48', '#DC2626', '#9F1239'],
  },
  {
    id: 'top100-global',
    badge: 'Top 100',
    region: 'Global',
    title: 'Top 100: Global',
    subtitle: 'GemaMusic Tangga Lagu',
    query: 'Global Top 100 Pop Hits 2025',
    size: TOP_100_SIZE,
    queries: [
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
    palette: ['#EC4899', '#8B5CF6', '#3B82F6', '#4C1D95'],
  },
  {
    id: 'top100-us',
    badge: 'Top 100',
    region: 'Amerika Serikat',
    title: 'Top 100: USA',
    subtitle: 'GemaMusic Tangga Lagu',
    query: 'Billboard Top 100 USA Hits',
    size: TOP_100_SIZE,
    queries: [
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
    palette: ['#DC2626', '#2563EB', '#6366F1', '#1E3A8A'],
  },
  {
    id: 'top100-uk',
    badge: 'Top 100',
    region: 'Inggris',
    title: 'Top 100: UK',
    subtitle: 'GemaMusic Tangga Lagu',
    query: 'UK Top 40 Official Chart Hits',
    size: TOP_100_SIZE,
    queries: [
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
    palette: ['#4F46E5', '#EC4899', '#F43F5E', '#312E81'],
  },
  {
    id: 'top100-jp',
    badge: 'Top 100',
    region: 'Jepang',
    title: 'Top 100: Jepang',
    subtitle: 'GemaMusic Tangga Lagu',
    query: 'J-Pop Top Hits Japan YOASOBI Fujii Kaze',
    size: TOP_100_SIZE,
    queries: [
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
    palette: ['#FB7185', '#F43F5E', '#FDBA74', '#881337'],
  },
  {
    id: 'top100-kr',
    badge: 'Top 100',
    region: 'Korea Selatan',
    title: 'Top 100: Korea',
    subtitle: 'GemaMusic Tangga Lagu',
    query: 'K-Pop Top Chart Hits Korea',
    size: TOP_100_SIZE,
    queries: [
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
    palette: ['#06B6D4', '#6366F1', '#A855F7', '#1E1B4B'],
  },
];

export const CITY_TOP_25_CHARTS: ChartCardMeta[] = [
  {
    id: 'city-jakarta',
    badge: 'Top 25',
    region: 'Jakarta',
    title: 'Top 25: Jakarta',
    subtitle: 'Tangga Lagu Kota',
    query: 'Pop Indonesia Viral Jakarta Hits Bernadya Tulus',
    size: CITY_TOP_SIZE,
    queries: [
      'Pop Indonesia Viral Jakarta Hits Bernadya Tulus',
      'Hindia Sal Priadi Nadin Amizah Hits',
      'Mahalini Lyodra Tiara Andini Hits',
    ],
    palette: ['#0EA5E9', '#1D4ED8', '#334155', '#0F172A'],
  },
  {
    id: 'city-bandung',
    badge: 'Top 25',
    region: 'Bandung',
    title: 'Top 25: Bandung',
    subtitle: 'Tangga Lagu Kota',
    query: 'Indie Pop Bandung Juicy Luicy Maliq The Panturas',
    size: CITY_TOP_SIZE,
    queries: [
      'Indie Pop Bandung Juicy Luicy Maliq The Panturas',
      'Pamungkas Reality Club Hal Fourtwnty Hits',
      'Efek Rumah Kaca Barasuara Hits Indie Indonesia',
    ],
    palette: ['#10B981', '#0D9488', '#115E59', '#064E3B'],
  },
  {
    id: 'city-surabaya',
    badge: 'Top 25',
    region: 'Surabaya',
    title: 'Top 25: Surabaya',
    subtitle: 'Tangga Lagu Kota',
    query: 'Lagu Pop Jawa Indonesia Hits Terbaru',
    size: CITY_TOP_SIZE,
    queries: [
      'Lagu Pop Jawa Indonesia Hits Terbaru',
      'Denny Caknan Guyon Waton Happy Asmara',
      'Tri Suaka Nabila Maharani Hits',
    ],
    palette: ['#F59E0B', '#D97706', '#78350F', '#1C1917'],
  },
  {
    id: 'city-bali',
    badge: 'Top 25',
    region: 'Denpasar',
    title: 'Top 25: Bali',
    subtitle: 'Tangga Lagu Kota',
    query: 'Sunset Chill Acoustic Tropical Pop Hits',
    size: CITY_TOP_SIZE,
    queries: [
      'Sunset Chill Acoustic Tropical Pop Hits',
      'Jason Mraz Jack Johnson Surf Acoustic Hits',
      'Bali Chill Reggae Indonesia Hits',
    ],
    palette: ['#FB923C', '#EC4899', '#7C3AED', '#2E1065'],
  },
  {
    id: 'city-london',
    badge: 'Top 25',
    region: 'London',
    title: 'Top 25: London',
    subtitle: 'Tangga Lagu Kota',
    query: 'London UK Pop Indie R&B Hits',
    size: CITY_TOP_SIZE,
    queries: [
      'London UK Pop Indie R&B Hits',
      'Dua Lipa Raye Central Cee Hits',
      'Sam Fender Olivia Dean Arctic Monkeys Hits',
    ],
    palette: ['#64748B', '#3B82F6', '#1E293B', '#0F172A'],
  },
  {
    id: 'city-tokyo',
    badge: 'Top 25',
    region: 'Tokyo',
    title: 'Top 25: Tokyo',
    subtitle: 'Tangga Lagu Kota',
    query: 'Tokyo City Pop J-Pop Trending',
    size: CITY_TOP_SIZE,
    queries: [
      'Tokyo City Pop J-Pop Trending',
      'YOASOBI Fujii Kaze Official HIGE DANdism Hits',
      'Vaundy Ado Aimyon Hits',
    ],
    palette: ['#F43F5E', '#8B5CF6', '#312E81', '#09090B'],
  },
];

export const CURATED_PLAYLIST_SHELF: CuratedPlaylistMeta[] = [
  {
    id: 'pl-indo-today',
    title: 'Indonesian Music Today',
    subtitle: 'GemaMusic: Indonesia',
    displayLabel: 'TODAY',
    query: 'Indonesian Music Today Pop Hits',
    queries: [
      'Indonesian Music Today Pop Hits',
      'Bernadya Tulus Hindia Sal Priadi',
      'Lagu Indonesia Terpopuler 2025',
    ],
    size: CURATED_PLAYLIST_SIZE,
    gradient: 'from-[#E11D48] via-[#9333EA] to-[#1D4ED8]',
    accent: '#FDA4AF',
  },
  {
    id: 'pl-sing-indo',
    title: 'Sing: Indo Pop',
    subtitle: 'GemaMusic: Karaoke & Lirik',
    displayLabel: 'SING',
    query: 'Karaoke Pop Indonesia Hits Mahalini Lyodra Tiara',
    queries: [
      'Karaoke Pop Indonesia Hits Mahalini Lyodra Tiara',
      'Lagu Sing Along Indonesia Raisa Isyana Judika',
      'Lagu Pop Indonesia Penuh Lirik Hits',
    ],
    size: CURATED_PLAYLIST_SIZE,
    gradient: 'from-[#F43F5E] via-[#EC4899] to-[#BE123C]',
    accent: '#FECDD3',
  },
  {
    id: 'pl-todays-hits',
    title: "Today's Hits",
    subtitle: 'GemaMusic Hits Global',
    displayLabel: 'HITS',
    query: 'Todays Hits Pop Global 2025',
    queries: [
      'Todays Hits Pop Global 2025',
      'Taylor Swift Sabrina Carpenter Billie Eilish',
      'The Weeknd Dua Lipa Olivia Rodrigo Hits',
    ],
    size: CURATED_PLAYLIST_SIZE,
    gradient: 'from-[#D97706] via-[#B45309] to-[#78350F]',
    accent: '#FDE68A',
  },
  {
    id: 'pl-spatial-indo',
    title: 'Pop Indonesia Spasial',
    subtitle: 'GemaMusic: Audio Jernih',
    displayLabel: 'AUDIO',
    query: 'Tulus Nadin Amizah Hindia Sal Priadi',
    queries: [
      'Tulus Nadin Amizah Hindia Sal Priadi',
      'Raisa Isyana Sarasvati Rizky Febian',
      'Fiersa Besari Pamungkas Juicy Luicy',
    ],
    size: CURATED_PLAYLIST_SIZE,
    gradient: 'from-[#BE185D] via-[#9D174D] to-[#500724]',
    accent: '#F9A8D4',
  },
  {
    id: 'pl-galau-malam',
    title: 'Galau & Akustik Malam',
    subtitle: 'GemaMusic: Santai',
    displayLabel: 'MALAM',
    query: 'Lagu Galau Akustik Indonesia Bernadya Feby Putri',
    queries: [
      'Lagu Galau Akustik Indonesia Bernadya Feby Putri',
      'Lagu Sedih Indonesia Akustik Hits',
      'Lagu Malam Santai Indonesia Chill',
    ],
    size: CURATED_PLAYLIST_SIZE,
    gradient: 'from-[#1D4ED8] via-[#3730A3] to-[#1E1B4B]',
    accent: '#BFDBFE',
  },
  {
    id: 'pl-viral-hits',
    title: 'Hit Viral Masa Kini',
    subtitle: 'GemaMusic: Trending',
    displayLabel: 'VIRAL',
    query: 'Lagu Viral TikTok Indonesia Global 2025',
    queries: [
      'Lagu Viral TikTok Indonesia Global 2025',
      'Viral Songs TikTok Trending Hits',
      'Lagu Viral Indonesia Terbaru',
    ],
    size: CURATED_PLAYLIST_SIZE,
    gradient: 'from-[#059669] via-[#0F766E] to-[#134E4A]',
    accent: '#A7F3D0',
  },
];

export interface ChartCollectionMeta {
  id: string;
  kind: 'top100' | 'city' | 'curated';
  badge: string;
  region: string;
  title: string;
  curator: string;
  updatedLabel: string;
  description: string;
  query: string;
  /** Number of songs this chart/playlist must contain. */
  size: number;
  /** Queries merged to fill `size` songs. */
  queries: string[];
  /** Whether rows show a rank number (Top charts) or not (editorial playlists). */
  numbered: boolean;
  palette: [string, string, string, string];
  bodyColor: string;
  playButtonTextColor: string;
}

const CHART_DESCRIPTIONS: Record<string, string> = {
  'top100-id':
    'Lagu-lagu yang paling sering diputar di Indonesia. Daftar putar ini diperbarui secara berkala berdasarkan tren pendengar musik harian di seluruh nusantara.',
  'top100-global':
    'Lagu-lagu terpopuler yang paling banyak diputar oleh pendengar di seluruh dunia hari ini. Diperbarui setiap hari untuk menjaga daftar tetap relevan.',
  'top100-us':
    'Deretan lagu hit yang mendominasi tangga lagu Amerika Serikat minggu ini, mulai dari pop modern, R&B, hingga hip-hop terpanas.',
  'top100-uk':
    'Lagu-lagu paling sering diputar di Inggris Raya hari ini. Kurasi resmi tangga lagu harian yang terus mengikuti pergerakan tren musik UK.',
  'top100-jp':
    'Lagu-lagu J-Pop, anime, dan indie Jepang yang paling sering diputar di seluruh Jepang hari ini.',
  'top100-kr':
    'Deretan rilisan K-Pop, balada, dan hip-hop Korea Selatan yang sedang memuncaki tangga lagu harian.',
  'city-jakarta':
    'Lagu-lagu paling sering diputar di Jakarta hari ini — perpaduan pop Indonesia, indie urban, dan hit internasional favorit ibu kota.',
  'city-bandung':
    'Pilihan teratas pendengar musik di Bandung, dipenuhi pop alternatif, indie lokal, dan lagu akustik penuh suasana.',
  'city-surabaya':
    'Lagu paling banyak diputar di Surabaya hari ini, memadukan pop Indonesia populer dengan sentuhan pop Jawa modern.',
  'city-bali':
    'Suasana santai hingga upbeat yang paling banyak diputar di Denpasar dan sekitarnya sepanjang hari.',
  'city-london':
    'Trek paling panas yang sedang ramai diputar di London, mulai dari UK pop, alt-R&B, hingga electronic.',
  'city-tokyo':
    'Lagu paling populer di Tokyo hari ini — dari city pop modern hingga rilisan J-Pop terbaru.',
};

export function getChartCollectionById(id: string): ChartCollectionMeta | null {
  const top100 = DAILY_TOP_100_CHARTS.find((c) => c.id === id);
  if (top100) {
    return {
      id: top100.id,
      kind: 'top100',
      badge: top100.badge,
      region: top100.region,
      title: top100.title,
      curator: 'GemaMusic',
      updatedLabel: 'Diperbarui hari ini',
      description:
        CHART_DESCRIPTIONS[top100.id] ||
        `Lagu-lagu yang paling sering diputar di ${top100.region}. Daftar putar ini diperbarui secara berkala.`,
      query: top100.query,
      size: top100.size,
      queries: top100.queries,
      numbered: true,
      palette: top100.palette,
      bodyColor: top100.palette[3],
      playButtonTextColor: top100.palette[3],
    };
  }

  const city = CITY_TOP_25_CHARTS.find((c) => c.id === id);
  if (city) {
    return {
      id: city.id,
      kind: 'city',
      badge: city.badge,
      region: city.region,
      title: city.title,
      curator: 'GemaMusic',
      updatedLabel: 'Diperbarui hari ini',
      description:
        CHART_DESCRIPTIONS[city.id] ||
        `Lagu-lagu terpopuler yang paling sering diputar di ${city.region}. Daftar putar kota ini diperbarui secara berkala.`,
      query: city.query,
      size: city.size,
      queries: city.queries,
      numbered: true,
      palette: city.palette,
      bodyColor: city.palette[3],
      playButtonTextColor: city.palette[1],
    };
  }

  const curated = CURATED_PLAYLIST_SHELF.find((c) => c.id === id);
  if (curated) {
    const fallbackPalette: [string, string, string, string] =
      curated.id === 'pl-indo-today'
        ? ['#E11D48', '#9333EA', '#3B82F6', '#4C0519']
        : curated.id === 'pl-sing-indo'
          ? ['#F43F5E', '#EC4899', '#BE123C', '#500724']
          : curated.id === 'pl-todays-hits'
            ? ['#F59E0B', '#D97706', '#B45309', '#451A03']
            : curated.id === 'pl-spatial-indo'
              ? ['#BE185D', '#9D174D', '#831843', '#3B0721']
              : curated.id === 'pl-galau-malam'
                ? ['#2563EB', '#3730A3', '#1E1B4B', '#17153B']
                : ['#10B981', '#0F766E', '#115E59', '#062C2B'];
    return {
      id: curated.id,
      kind: 'curated',
      badge: curated.displayLabel,
      region: curated.subtitle,
      title: curated.title,
      curator: curated.subtitle,
      updatedLabel: 'Diperbarui secara berkala',
      description: `Kurasi pilihan editor untuk ${curated.title}. Dengarkan deretan lagu terpopuler dengan audio jernih dan lirik tersinkronisasi.`,
      query: curated.query,
      size: curated.size,
      queries: curated.queries,
      numbered: false,
      palette: fallbackPalette,
      bodyColor: fallbackPalette[3],
      playButtonTextColor: fallbackPalette[3],
    };
  }

  return null;
}

export const EXPLORE_MORE_LINKS: ExploreDirectoryLink[] = [
  {
    id: 'dir-explore',
    label: 'Jelajahi Suasana & Genre',
    hint: 'Pop, R&B, Indie, Chill, Akustik',
    route: { view: 'explore' },
  },
  {
    id: 'dir-charts',
    label: 'Tangga Lagu Teratas',
    hint: 'Top 100 Indonesia paling sering diputar hari ini',
    route: { view: 'chart', chartId: 'top100-id' },
  },
  {
    id: 'dir-radio',
    label: 'Stasiun Radio Nonstop',
    hint: 'Putar saluran musik tanpa henti',
    route: { view: 'radio' },
  },
  {
    id: 'dir-replay',
    label: 'Replay Statistik Saya',
    hint: 'Riwayat lagu dan artis teratasmu',
    route: { view: 'replay' },
  },
  {
    id: 'dir-playlists',
    label: 'Perpustakaan & Playlist',
    hint: 'Kelola koleksi dan playlist pribadi',
    route: { view: 'playlists' },
  },
  {
    id: 'dir-flutter-plugin',
    label: 'Plugin Flutter + Dynamic Island',
    hint: 'Unduh plugin Dart & Kotlin siap pakai untuk Android',
    route: { view: 'flutter-plugin' },
  },
];
