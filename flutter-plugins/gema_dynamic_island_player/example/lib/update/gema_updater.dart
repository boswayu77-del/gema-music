import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'update_config.dart';

/// Info versi baru dari manifest.
class GemaUpdateInfo {
  GemaUpdateInfo({
    required this.versionCode,
    required this.versionName,
    required this.apkUrl,
    required this.notes,
    required this.force,
  });

  final int versionCode;
  final String versionName;
  final String apkUrl;
  final String notes;
  final bool force;

  /// Format version.json:
  /// {
  ///   "versionCode": 2,
  ///   "versionName": "1.0.1",
  ///   "apkUrl": "https://.../app-release.apk",
  ///   "notes": "Perbaikan bug",
  ///   "force": false
  /// }
  factory GemaUpdateInfo.fromJson(Map<String, dynamic> j) => GemaUpdateInfo(
        versionCode: (j['versionCode'] as num).toInt(),
        versionName: (j['versionName'] ?? '').toString(),
        apkUrl: (j['apkUrl'] ?? '').toString(),
        notes: (j['notes'] ?? '').toString(),
        force: j['force'] == true,
      );
}

class GemaUpdater {
  GemaUpdater._();
  static const MethodChannel _ch = MethodChannel('gema/updater');

  static Future<int> installedVersionCode() async =>
      (await _ch.invokeMethod<num>('getVersionCode'))!.toInt();

  /// Cek manifest. Mengembalikan null kalau sudah terbaru / gagal / dinonaktifkan.
  static Future<GemaUpdateInfo?> check() async {
    if (kUpdateManifestUrl.isEmpty) return null;
    try {
      final client = HttpClient()
        ..connectionTimeout = const Duration(seconds: 10);
      final req = await client.getUrl(
        Uri.parse('$kUpdateManifestUrl?t=${DateTime.now().millisecondsSinceEpoch}'),
      );
      req.headers.set('Cache-Control', 'no-cache');
      final res = await req.close().timeout(const Duration(seconds: 15));
      if (res.statusCode != 200) {
        client.close();
        return null;
      }
      final body = await res.transform(utf8.decoder).join();
      client.close();
      final info = GemaUpdateInfo.fromJson(
        jsonDecode(body) as Map<String, dynamic>,
      );
      final current = await installedVersionCode();
      if (info.versionCode > current && info.apkUrl.isNotEmpty) return info;
    } catch (_) {
      // Offline / manifest rusak: abaikan diam-diam.
    }
    return null;
  }

  /// Unduh APK dengan progress (0..1), lalu kembalikan path file.
  static Future<String> download(
    String url,
    void Function(double progress) onProgress,
  ) async {
    final dir = (await _ch.invokeMethod<String>('getUpdateDir'))!;
    final file = File('$dir/gemamusic-update.apk');
    if (await file.exists()) await file.delete();

    final client = HttpClient()..connectionTimeout = const Duration(seconds: 15);
    try {
      final req = await client.getUrl(Uri.parse(url));
      final res = await req.close();
      if (res.statusCode != 200) {
        throw HttpException('HTTP ${res.statusCode}');
      }
      final total = res.contentLength;
      var got = 0;
      final sink = file.openWrite();
      await for (final chunk in res) {
        sink.add(chunk);
        got += chunk.length;
        if (total > 0) onProgress(got / total);
      }
      await sink.flush();
      await sink.close();
      return file.path;
    } finally {
      client.close();
    }
  }

  static Future<bool> canInstall() async =>
      (await _ch.invokeMethod<bool>('canInstall')) ?? false;

  static Future<void> openInstallSettings() =>
      _ch.invokeMethod<void>('openInstallSettings');

  static Future<void> install(String path) =>
      _ch.invokeMethod<void>('installApk', {'path': path});

  /// Cek update lalu tampilkan dialog. Aman dipanggil kapan saja.
  static Future<void> checkAndPrompt(BuildContext context) async {
    final info = await check();
    if (info == null || !context.mounted) return;
    await showDialog<void>(
      context: context,
      barrierDismissible: !info.force,
      builder: (_) => _UpdateDialog(info: info),
    );
  }
}

class _UpdateDialog extends StatefulWidget {
  const _UpdateDialog({required this.info});
  final GemaUpdateInfo info;

  @override
  State<_UpdateDialog> createState() => _UpdateDialogState();
}

class _UpdateDialogState extends State<_UpdateDialog>
    with WidgetsBindingObserver {
  double? _progress;
  String? _error;
  String? _apkPath;
  bool _waitingPermission = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  // Setelah user kembali dari layar izin "Instal aplikasi tak dikenal".
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed &&
        _waitingPermission &&
        _apkPath != null) {
      _waitingPermission = false;
      _tryInstall();
    }
  }

  Future<void> _tryInstall() async {
    final path = _apkPath!;
    if (!await GemaUpdater.canInstall()) {
      _waitingPermission = true;
      await GemaUpdater.openInstallSettings();
      return;
    }
    try {
      await GemaUpdater.install(path);
    } catch (e) {
      if (mounted) setState(() => _error = 'Gagal membuka installer: $e');
    }
  }

  Future<void> _start() async {
    setState(() {
      _progress = 0;
      _error = null;
    });
    try {
      _apkPath = await GemaUpdater.download(widget.info.apkUrl, (p) {
        if (mounted) setState(() => _progress = p);
      });
      if (mounted) setState(() => _progress = null);
      await _tryInstall();
    } catch (e) {
      if (mounted) {
        setState(() {
          _progress = null;
          _error = 'Unduhan gagal: $e';
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final info = widget.info;
    final downloading = _progress != null;
    return PopScope(
      canPop: !info.force && !downloading,
      child: AlertDialog(
        title: Text('Update ${info.versionName}'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(info.notes.isEmpty ? 'Versi baru tersedia.' : info.notes),
            if (downloading) ...[
              const SizedBox(height: 16),
              LinearProgressIndicator(value: _progress),
              const SizedBox(height: 6),
              Text('${((_progress ?? 0) * 100).toStringAsFixed(0)}%'),
            ],
            if (_error != null) ...[
              const SizedBox(height: 12),
              Text(_error!, style: const TextStyle(color: Colors.redAccent)),
            ],
          ],
        ),
        actions: [
          if (!info.force && !downloading)
            TextButton(
              onPressed: () => Navigator.of(context).pop(),
              child: const Text('Nanti'),
            ),
          if (!downloading)
            FilledButton(
              onPressed: _start,
              child: Text(_error == null ? 'Update sekarang' : 'Coba lagi'),
            ),
        ],
      ),
    );
  }
}
