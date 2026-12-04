/// URL manifest update (file JSON). Isi dengan link RAW/langsung ke version.json
/// milik kamu, contoh GitHub:
///   https://raw.githubusercontent.com/USERNAME/REPO/main/version.json
/// Kosongkan untuk mematikan fitur update otomatis.
///
/// Bisa juga diisi saat build: --dart-define=UPDATE_URL=https://...
const String kUpdateManifestUrl = String.fromEnvironment(
  'UPDATE_URL',
  defaultValue: 'https://raw.githubusercontent.com/boswayu77-del/gemamusic-releases/main/version.json',
);
