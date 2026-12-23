import 'package:battend_staff/src/api/api_client.dart';
import 'package:battend_staff/src/api/models.dart';
import 'package:battend_staff/src/clock/clock_service.dart';
import 'package:battend_staff/src/clock/integrity_service.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'helpers/fakes.dart';

const challengeValue = 'tq8Yc0mG3cVnX9ZtQ2wR1yLkP4sJ7hDf_aBcDeFgHiJ';

Map<String, dynamic> playChallenge({bool required = false}) => {
  'verificationRequired': required,
  'provider': 'google_play_integrity',
  'capabilities': ['DEVICE_INTEGRITY'],
  'challenge': {
    'id': 'challenge-1',
    'value': challengeValue,
    'expiresAt': '2026-12-19T07:05:00.000Z',
  },
  'ttlSeconds': 300,
};

const noProviderChallenge = {
  'verificationRequired': false,
  'provider': 'none',
  'capabilities': <String>[],
  'challenge': null,
  'ttlSeconds': 300,
};

void main() {
  late FakeLocationService location;
  late FakeIntegrityService integrity;

  setUp(() {
    location = FakeLocationService(genuineFix);
    integrity = FakeIntegrityService();
  });

  ClockService service(FakeServer server, {List<Duration>? delays}) =>
      ClockService(
        api: server.api(),
        location: location,
        integrity: integrity,
        idGenerator: () => '4e7fa4fb-f55f-4f44-9344-07abf501c8d0',
        delay: (duration) async => delays?.add(duration),
      );

  test('refuses a mocked fix before contacting the server', () async {
    location.fix = mockedFix;
    final server = FakeServer({});

    await expectLater(
      service(server).clock(PunchType.clockIn),
      throwsA(isA<MockLocationException>()),
    );
    expect(server.requests, isEmpty);
    expect(integrity.requestHashes, isEmpty);
  });

  test(
    'binds a Play Integrity token to the challenge and sends signals',
    () async {
      final server = FakeServer({
        'POST /api/mobile/clock/challenge': (_) => json(playChallenge()),
        'POST /api/mobile/clock': (_) => json(acceptedPunch(), 201),
      });
      final stages = <ClockStage>[];

      final result = await service(
        server,
      ).clock(PunchType.clockIn, onStage: stages.add);

      expect(stages, [
        ClockStage.locating,
        ClockStage.verifying,
        ClockStage.sending,
      ]);
      expect(integrity.requestHashes, [
        'h5lNQV1IkMP9cwxevNetrhRwvGzb4y1SpV1_yqxH62Q',
      ]);
      final body = server.to('/api/mobile/clock').single.body!;
      expect(body, {
        'type': 'CLOCK_IN',
        'latitude': 30.0444,
        'longitude': 31.2357,
        'accuracyMeters': 8.0,
        'idempotencyKey': '4e7fa4fb-f55f-4f44-9344-07abf501c8d0',
        'locationSignals': {'isMocked': false},
        'verification': {
          'challengeId': 'challenge-1',
          'challenge': challengeValue,
          'deviceIntegrityToken': 'play-token',
        },
      });
      expect(
        server.to('/api/mobile/clock').single.headers['authorization'],
        'Bearer test-token',
      );
      expect(result.status, PunchStatus.accepted);
      expect(result.distanceMeters, 12.4);
    },
  );

  test('sends no verification block when no provider is configured', () async {
    final server = FakeServer({
      'POST /api/mobile/clock/challenge': (_) => json(noProviderChallenge),
      'POST /api/mobile/clock': (_) => json(acceptedPunch(), 201),
    });

    await service(server).clock(PunchType.clockIn);

    final body = server.to('/api/mobile/clock').single.body!;
    expect(body.containsKey('verification'), isFalse);
    expect(body['locationSignals'], {'isMocked': false});
    expect(integrity.requestHashes, isEmpty);
  });

  test('uses the location the screen confirmed, in a single request', () async {
    final server = FakeServer({
      'POST /api/mobile/clock/challenge': (_) => json(noProviderChallenge),
      'POST /api/mobile/clock': (_) => json(acceptedPunch(), 201),
    });
    final clock = service(server);
    await clock.prepare();
    expect(server.to('/api/mobile/clock/challenge'), hasLength(1));

    await clock.clock(PunchType.clockIn, known: genuineFix);

    expect(location.calls, 0);
    expect(server.to('/api/mobile/clock/challenge'), hasLength(1));
    expect(server.to('/api/mobile/clock'), hasLength(1));
  });

  test('a mocked known location is still refused', () async {
    final server = FakeServer({});
    await expectLater(
      service(server).clock(PunchType.clockIn, known: mockedFix),
      throwsA(isA<MockLocationException>()),
    );
    expect(server.requests, isEmpty);
  });

  test('verifies when the company turned verification on meanwhile', () async {
    var challenges = 0;
    final server = FakeServer({
      'POST /api/mobile/clock/challenge': (_) => json(
        challenges++ == 0 ? noProviderChallenge : playChallenge(required: true),
      ),
      'POST /api/mobile/clock': (request) =>
          request.body!.containsKey('verification')
          ? json(acceptedPunch(), 201)
          : json({'error': 'VERIFICATION_REQUIRED'}, 422),
    });
    final clock = service(server);
    await clock.prepare();

    final result = await clock.clock(PunchType.clockIn, known: genuineFix);

    expect(result.status, PunchStatus.accepted);
    expect(server.to('/api/mobile/clock'), hasLength(2));
  });

  test('falls back to an unverified punch when not required', () async {
    integrity.error = const IntegrityException('PLAY_INTEGRITY_-2');
    final server = FakeServer({
      'POST /api/mobile/clock/challenge': (_) => json(playChallenge()),
      'POST /api/mobile/clock': (_) => json(acceptedPunch(), 201),
    });

    await service(server).clock(PunchType.clockIn);

    expect(
      server.to('/api/mobile/clock').single.body!.containsKey('verification'),
      isFalse,
    );
  });

  test('stops when the company requires integrity and it fails', () async {
    integrity.error = const IntegrityException('PLAY_INTEGRITY_-2');
    final server = FakeServer({
      'POST /api/mobile/clock/challenge': (_) =>
          json(playChallenge(required: true)),
    });

    await expectLater(
      service(server).clock(PunchType.clockIn),
      throwsA(
        isA<ClockVerificationException>().having(
          (error) => error.code,
          'code',
          'INTEGRITY_UNAVAILABLE',
        ),
      ),
    );
    expect(server.to('/api/mobile/clock'), isEmpty);
  });

  test('stops when required and the build has no project number', () async {
    integrity.isAvailable = false;
    final server = FakeServer({
      'POST /api/mobile/clock/challenge': (_) =>
          json(playChallenge(required: true)),
    });

    await expectLater(
      service(server).clock(PunchType.clockIn),
      throwsA(isA<ClockVerificationException>()),
    );
  });

  test('requires an unsupported provider -> clear error', () async {
    final server = FakeServer({
      'POST /api/mobile/clock/challenge': (_) => json({
        'verificationRequired': true,
        'provider': 'aws_rekognition',
        'capabilities': ['FACE_MATCH', 'LIVENESS'],
        'challenge': {'id': 'c', 'value': challengeValue},
      }),
    });

    await expectLater(
      service(server).clock(PunchType.clockIn),
      throwsA(
        isA<ClockVerificationException>().having(
          (error) => error.code,
          'code',
          'VERIFICATION_UNSUPPORTED',
        ),
      ),
    );
  });

  test(
    'retries network failures with the same idempotency key and body',
    () async {
      var attempts = 0;
      final delays = <Duration>[];
      final server = FakeServer({
        'POST /api/mobile/clock/challenge': (_) => json(playChallenge()),
        'POST /api/mobile/clock': (_) {
          attempts++;
          if (attempts == 1) throw http.ClientException('connection reset');
          return json({...acceptedPunch(), 'idempotentReplay': true});
        },
      });

      final result = await service(
        server,
        delays: delays,
      ).clock(PunchType.clockIn);

      final bodies = server
          .to('/api/mobile/clock')
          .map((request) => request.body)
          .toList();
      expect(bodies, hasLength(2));
      expect(bodies[0], bodies[1]);
      expect(server.to('/api/mobile/clock/challenge'), hasLength(1));
      expect(delays, [const Duration(seconds: 2)]);
      expect(result.idempotentReplay, isTrue);
    },
  );

  test('does not retry server errors', () async {
    final server = FakeServer({
      'POST /api/mobile/clock/challenge': (_) => json(noProviderChallenge),
      'POST /api/mobile/clock': (_) =>
          json({'error': 'ALREADY_CLOCKED_IN'}, 409),
    });

    await expectLater(
      service(server).clock(PunchType.clockIn),
      throwsA(
        isA<ApiException>().having(
          (error) => error.code,
          'code',
          'ALREADY_CLOCKED_IN',
        ),
      ),
    );
    expect(server.to('/api/mobile/clock'), hasLength(1));
  });

  test('parses a review verdict with reasons', () async {
    final server = FakeServer({
      'POST /api/mobile/clock/challenge': (_) => json(noProviderChallenge),
      'POST /api/mobile/clock': (_) => json({
        ...acceptedPunch(),
        'status': 'NEEDS_APPROVAL',
        'insideGeofence': false,
        'distanceMeters': 420,
        'approvalRequired': true,
        'trust': {
          'score': 60,
          'riskLevel': 'MEDIUM',
          'decision': 'REVIEW',
          'reasons': ['Location is outside the configured geofence'],
        },
      }, 201),
    });

    final result = await service(server).clock(PunchType.clockIn);

    expect(result.status, PunchStatus.needsApproval);
    expect(result.approvalRequired, isTrue);
    expect(result.insideGeofence, isFalse);
    expect(result.reasons, ['Location is outside the configured geofence']);
  });
}
