import 'package:uuid/uuid.dart';

import '../api/api_client.dart';
import '../api/battend_api.dart';
import '../api/models.dart';
import 'integrity_service.dart';
import 'location_service.dart';
import 'offline_queue.dart';

enum ClockStage { locating, verifying, sending }

/// Android flagged the GPS fix as mocked; nothing was sent to the server.
class MockLocationException implements Exception {
  const MockLocationException();
  @override
  String toString() => 'MockLocationException';
}

/// The app could not produce the verification the server asked for.
class ClockVerificationException implements Exception {
  const ClockVerificationException(this.code, [this.cause]);

  /// `INTEGRITY_UNAVAILABLE` (not configured / Play missing / Play error)
  /// or `VERIFICATION_UNSUPPORTED` (server requires a capability this app
  /// version can't provide, e.g. face match).
  final String code;
  final Object? cause;

  @override
  String toString() => 'ClockVerificationException($code, $cause)';
}

/// No internet: the punch was saved on the phone and will be sent later.
class ClockQueuedOffline implements Exception {
  const ClockQueuedOffline(this.punch);
  final QueuedPunch punch;
  @override
  String toString() => 'ClockQueuedOffline(${punch.type})';
}

/// Runs one clock-in / clock-out end to end:
///
/// 1. high-accuracy GPS fix; refuse if Android marks it as mocked;
/// 2. one-time challenge from the server;
/// 3. Play Integrity token bound to that challenge (when the server uses it);
/// 4. POST /api/mobile/clock with an idempotency key, retried on network
///    failures with the same key and body.
class ClockService {
  ClockService({
    required BAttendApi api,
    required LocationService location,
    required DeviceIntegrityService integrity,
    String Function()? idGenerator,
    Future<void> Function(Duration)? delay,
    this.maxNetworkRetries = 2,
    this.offline,
    DateTime Function()? now,
  }) : _now = now ?? DateTime.now,
       _api = api,
       _location = location,
       _integrity = integrity,
       _newId = idGenerator ?? (() => const Uuid().v4()),
       _delay = delay ?? Future<void>.delayed;

  final BAttendApi _api;
  final LocationService _location;
  final DeviceIntegrityService _integrity;
  final String Function() _newId;
  final Future<void> Function(Duration) _delay;
  final int maxNetworkRetries;

  /// When set, a punch made with no internet is kept and sent later.
  final OfflinePunchQueue? offline;
  final DateTime Function() _now;

  LocationService get location => _location;

  Future<ClockResult> clock(
    String type, {
    void Function(ClockStage stage)? onStage,
  }) async {
    final pressedAt = _now();
    onStage?.call(ClockStage.locating);
    final fix = await _location.currentFix();
    if (fix.isMocked) throw const MockLocationException();

    final base = <String, dynamic>{
      'type': type,
      'latitude': fix.latitude,
      'longitude': fix.longitude,
      'accuracyMeters': _clampAccuracy(fix.accuracyMeters),
      'idempotencyKey': _newId(),
      // Only non-mocked fixes reach this point; the server believes `false`
      // only together with a verified Play Integrity verdict.
      'locationSignals': {'isMocked': false},
    };

    // Older punches still waiting on the phone go first, in order.
    final queue = offline;
    if (queue != null && (await queue.pending()).isNotEmpty) {
      final synced = await queue.sync(_api);
      if (synced.left > 0) return _queue(queue, type, pressedAt, base);
    }

    try {
      onStage?.call(ClockStage.verifying);
      final challenge = await _api.clockChallenge();
      final verification = await _verification(challenge);

      onStage?.call(ClockStage.sending);
      return await _postWithRetry({...base, 'verification': ?verification});
    } on ApiException catch (error) {
      if (queue == null || !error.isNetworkError) rethrow;
      return _queue(queue, type, pressedAt, base);
    }
  }

  Future<Never> _queue(
    OfflinePunchQueue queue,
    String type,
    DateTime pressedAt,
    Map<String, dynamic> base,
  ) async {
    final punch = QueuedPunch(
      type: type,
      capturedAt: pressedAt,
      body: {...base, 'offlineCapturedAt': pressedAt.toUtc().toIso8601String()},
    );
    await queue.add(punch);
    throw ClockQueuedOffline(punch);
  }

  double _clampAccuracy(double value) {
    if (value.isNaN || value < 0) return 0;
    return value > 10000 ? 10000 : value;
  }

  Future<Map<String, dynamic>?> _verification(ClockChallenge challenge) async {
    if (!challenge.hasChallenge) return null;

    if (!challenge.usesPlayIntegrity) {
      // A provider this app version can't satisfy (e.g. face/liveness only).
      if (challenge.verificationRequired) {
        throw const ClockVerificationException('VERIFICATION_UNSUPPORTED');
      }
      return null;
    }

    if (!_integrity.isAvailable) {
      if (challenge.verificationRequired) {
        throw const ClockVerificationException('INTEGRITY_UNAVAILABLE');
      }
      return null;
    }

    try {
      final token = await _integrity.requestToken(
        playIntegrityRequestHash(challenge.challengeValue!),
      );
      return {
        'challengeId': challenge.challengeId,
        'challenge': challenge.challengeValue,
        'deviceIntegrityToken': token,
      };
    } on IntegrityException catch (error) {
      if (challenge.verificationRequired) {
        throw ClockVerificationException('INTEGRITY_UNAVAILABLE', error);
      }
      // Not required by the company: send the punch without device proof;
      // the server scores it as "device integrity unknown".
      return null;
    }
  }

  Future<ClockResult> _postWithRetry(Map<String, dynamic> body) async {
    var attempt = 0;
    while (true) {
      try {
        return await _api.clock(body);
      } on ApiException catch (error) {
        // Same idempotency key: if the first attempt was committed the server
        // replays it instead of creating a second punch.
        if (!error.isNetworkError || attempt >= maxNetworkRetries) rethrow;
        attempt++;
        await _delay(Duration(seconds: attempt * 2));
      }
    }
  }
}
