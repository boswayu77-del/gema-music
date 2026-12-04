import 'package:flutter/foundation.dart';

/// Immutable audio track model exchanged across Flutter <-> Kotlin platform channels.
@immutable
class GemaTrack {
  final String id;
  final String title;
  final String artist;
  final String audioUrl;
  final String? artworkUrl;
  final String? album;
  final int? durationMs;

  const GemaTrack({
    required this.id,
    required this.title,
    required this.artist,
    required this.audioUrl,
    this.artworkUrl,
    this.album,
    this.durationMs,
  });

  Map<String, dynamic> toMap() {
    return <String, dynamic>{
      'id': id,
      'title': title,
      'artist': artist,
      'audioUrl': audioUrl,
      'artworkUrl': artworkUrl,
      'album': album,
      'durationMs': durationMs,
    };
  }

  factory GemaTrack.fromMap(Map<dynamic, dynamic> map) {
    return GemaTrack(
      id: (map['id'] ?? '').toString(),
      title: (map['title'] ?? 'Tanpa Judul').toString(),
      artist: (map['artist'] ?? 'Gema Music').toString(),
      audioUrl: (map['audioUrl'] ?? '').toString(),
      artworkUrl: map['artworkUrl']?.toString(),
      album: map['album']?.toString(),
      durationMs: map['durationMs'] is num
          ? (map['durationMs'] as num).toInt()
          : null,
    );
  }

  GemaTrack copyWith({
    String? id,
    String? title,
    String? artist,
    String? audioUrl,
    String? artworkUrl,
    String? album,
    int? durationMs,
  }) {
    return GemaTrack(
      id: id ?? this.id,
      title: title ?? this.title,
      artist: artist ?? this.artist,
      audioUrl: audioUrl ?? this.audioUrl,
      artworkUrl: artworkUrl ?? this.artworkUrl,
      album: album ?? this.album,
      durationMs: durationMs ?? this.durationMs,
    );
  }

  @override
  bool operator ==(Object other) {
    if (identical(this, other)) return true;
    return other is GemaTrack &&
        other.id == id &&
        other.audioUrl == audioUrl &&
        other.title == title &&
        other.artist == artist;
  }

  @override
  int get hashCode => Object.hash(id, audioUrl, title, artist);
}

enum GemaProcessingStatus {
  idle,
  buffering,
  ready,
  completed,
  error,
}

/// Real-time playback state pushed from the Android Foreground Service via EventChannel.
@immutable
class GemaPlaybackState {
  final GemaTrack? currentTrack;
  final bool isPlaying;
  final GemaProcessingStatus status;
  final Duration position;
  final Duration bufferedPosition;
  final Duration duration;
  final int currentIndex;
  final int queueLength;
  final bool hasNext;
  final bool hasPrevious;
  final String? errorMessage;

  const GemaPlaybackState({
    this.currentTrack,
    this.isPlaying = false,
    this.status = GemaProcessingStatus.idle,
    this.position = Duration.zero,
    this.bufferedPosition = Duration.zero,
    this.duration = Duration.zero,
    this.currentIndex = -1,
    this.queueLength = 0,
    this.hasNext = false,
    this.hasPrevious = false,
    this.errorMessage,
  });

  static const GemaPlaybackState empty = GemaPlaybackState();

  double get progress {
    if (duration.inMilliseconds <= 0) return 0.0;
    return (position.inMilliseconds / duration.inMilliseconds).clamp(0.0, 1.0);
  }

  bool get isBuffering => status == GemaProcessingStatus.buffering;

  factory GemaPlaybackState.fromMap(Map<dynamic, dynamic> map) {
    final trackRaw = map['currentTrack'];
    final statusName = (map['status'] ?? 'idle').toString();

    return GemaPlaybackState(
      currentTrack: trackRaw is Map ? GemaTrack.fromMap(trackRaw) : null,
      isPlaying: map['isPlaying'] == true,
      status: _parseStatus(statusName),
      position: Duration(
        milliseconds:
            map['positionMs'] is num ? (map['positionMs'] as num).toInt() : 0,
      ),
      bufferedPosition: Duration(
        milliseconds: map['bufferedPositionMs'] is num
            ? (map['bufferedPositionMs'] as num).toInt()
            : 0,
      ),
      duration: Duration(
        milliseconds:
            map['durationMs'] is num ? (map['durationMs'] as num).toInt() : 0,
      ),
      currentIndex: map['currentIndex'] is num
          ? (map['currentIndex'] as num).toInt()
          : -1,
      queueLength: map['queueLength'] is num
          ? (map['queueLength'] as num).toInt()
          : 0,
      hasNext: map['hasNext'] == true,
      hasPrevious: map['hasPrevious'] == true,
      errorMessage: map['errorMessage']?.toString(),
    );
  }

  static GemaProcessingStatus _parseStatus(String raw) {
    switch (raw) {
      case 'buffering':
        return GemaProcessingStatus.buffering;
      case 'ready':
        return GemaProcessingStatus.ready;
      case 'completed':
        return GemaProcessingStatus.completed;
      case 'error':
        return GemaProcessingStatus.error;
      default:
        return GemaProcessingStatus.idle;
    }
  }

  GemaPlaybackState copyWith({
    GemaTrack? currentTrack,
    bool? isPlaying,
    GemaProcessingStatus? status,
    Duration? position,
    Duration? bufferedPosition,
    Duration? duration,
    int? currentIndex,
    int? queueLength,
    bool? hasNext,
    bool? hasPrevious,
    String? errorMessage,
  }) {
    return GemaPlaybackState(
      currentTrack: currentTrack ?? this.currentTrack,
      isPlaying: isPlaying ?? this.isPlaying,
      status: status ?? this.status,
      position: position ?? this.position,
      bufferedPosition: bufferedPosition ?? this.bufferedPosition,
      duration: duration ?? this.duration,
      currentIndex: currentIndex ?? this.currentIndex,
      queueLength: queueLength ?? this.queueLength,
      hasNext: hasNext ?? this.hasNext,
      hasPrevious: hasPrevious ?? this.hasPrevious,
      errorMessage: errorMessage ?? this.errorMessage,
    );
  }
}
