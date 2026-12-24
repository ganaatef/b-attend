import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:crypto/crypto.dart';
import 'package:flutter/services.dart';

/// `requestHash = base64url_no_padding(SHA256(UTF8(challenge)))`, exactly as
/// the server's `playIntegrityRequestHash` in
/// `src/lib/attendance/providers/google-play-integrity.ts`.
String playIntegrityRequestHash(String challenge) {
  final digest = sha256.convert(utf8.encode(challenge));
  return base64Url.encode(digest.bytes).replaceAll('=', '');
}

class IntegrityException implements Exception {
  const IntegrityException(this.code, [this.message]);

  /// `NOT_CONFIGURED`, `UNSUPPORTED_PLATFORM`, or the native code such as
  /// `PLAY_INTEGRITY_-2` (Play Store missing) / `PLAY_INTEGRITY_ERROR`.
  final String code;
  final String? message;

  @override
  String toString() => 'IntegrityException($code, $message)';
}

abstract class DeviceIntegrityService {
  bool get isAvailable;

  /// Optional warm-up so the first punch is fast.
  Future<void> warmUp();

  /// Returns an opaque Play Integrity token bound to [requestHash].
  Future<String> requestToken(String requestHash);
}

/// Bridges to `PlayIntegrityChannel.kt` (StandardIntegrityManager).
class PlayIntegrityService implements DeviceIntegrityService {
  PlayIntegrityService({
    required this.cloudProjectNumber,
    MethodChannel? channel,
    bool? isAndroid,
  }) : _channel = channel ?? const MethodChannel(channelName),
       _isAndroid =
           isAndroid ??
           (!kIsWeb && defaultTargetPlatform == TargetPlatform.android);

  static const String channelName = 'app.battend.staff/play_integrity';

  final int cloudProjectNumber;
  final MethodChannel _channel;
  final bool _isAndroid;

  @override
  bool get isAvailable => _isAndroid && cloudProjectNumber > 0;

  @override
  Future<void> warmUp() async {
    if (!isAvailable) return;
    try {
      await _channel.invokeMethod<void>('prepare', {
        'cloudProjectNumber': cloudProjectNumber,
      });
    } on Object {
      // Best effort; the real request retries preparation.
    }
  }

  @override
  Future<String> requestToken(String requestHash) async {
    if (!_isAndroid) {
      throw const IntegrityException('UNSUPPORTED_PLATFORM');
    }
    if (cloudProjectNumber <= 0) {
      throw const IntegrityException('NOT_CONFIGURED');
    }
    try {
      final token = await _channel.invokeMethod<String>('requestToken', {
        'cloudProjectNumber': cloudProjectNumber,
        'requestHash': requestHash,
      });
      if (token == null || token.isEmpty) {
        throw const IntegrityException('EMPTY_TOKEN');
      }
      return token;
    } on PlatformException catch (error) {
      throw IntegrityException(error.code, error.message);
    } on MissingPluginException {
      throw const IntegrityException('UNSUPPORTED_PLATFORM');
    }
  }
}
