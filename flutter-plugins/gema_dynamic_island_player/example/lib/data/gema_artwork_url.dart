/// Kebijakan "foto saja": cover selalu foto album/artis persegi HD.
/// Frame video YouTube (i.ytimg.com/vi/..., 4:3 dengan bar hitam) TIDAK pernah dipakai.

/// True bila [url] adalah thumbnail/frame video YouTube (bukan foto album).
bool isGemaVideoFrameUrl(String? url) {
  if (url == null || url.isEmpty) return false;
  final uri = Uri.tryParse(url);
  final host = (uri?.host ?? '').toLowerCase();
  if (host == 'img.youtube.com' || host == 'ytimg.com' || host.endsWith('.ytimg.com')) {
    return true;
  }
  return url.contains('i.ytimg.com') || url.contains('img.youtube.com');
}

/// Naikkan resolusi foto album/artis ke HD. Frame video ditolak (mengembalikan '').
String gemaHdImageUrl(String? url, {int size = 1200}) {
  if (url == null || url.isEmpty || isGemaVideoFrameUrl(url)) return '';
  if (url.contains('googleusercontent.com') || url.contains('ggpht.com')) {
    final i = url.indexOf('=w');
    final base = i > 0
        ? url.substring(0, i)
        : (url.contains('=') ? url.substring(0, url.lastIndexOf('=')) : url);
    return '$base=w$size-h$size-l90-rj';
  }
  return url;
}
