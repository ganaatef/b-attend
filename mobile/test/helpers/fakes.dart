import 'dart:async';
import 'dart:convert';

import 'package:battend_staff/src/api/api_client.dart';
import 'package:battend_staff/src/api/battend_api.dart';
import 'package:battend_staff/src/clock/integrity_service.dart';
import 'package:battend_staff/src/clock/location_service.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

/// A recorded request to the fake server.
class RecordedRequest {
  RecordedRequest(this.method, this.path, this.headers, this.body);
  final String method;
  final String path;
  final Map<String, String> headers;
  final Map<String, dynamic>? body;
}

typedef Responder = FutureOr<http.Response> Function(RecordedRequest request);

/// Tiny fake of the TeamLano server keyed by "METHOD /path".
class FakeServer {
  FakeServer(this.routes);

  final Map<String, Responder> routes;
  final List<RecordedRequest> requests = [];

  List<RecordedRequest> to(String path) =>
      requests.where((request) => request.path == path).toList();

  http.Client get client => MockClient((request) async {
    final recorded = RecordedRequest(
      request.method,
      request.url.path,
      request.headers,
      request.body.isEmpty
          ? null
          : jsonDecode(request.body) as Map<String, dynamic>,
    );
    requests.add(recorded);
    final responder = routes['${request.method} ${request.url.path}'];
    if (responder == null) return json({'error': 'NOT_FOUND'}, 404);
    return responder(recorded);
  });

  BAttendApi api({String? token = 'test-token'}) => BAttendApi(
    ApiClient(
      baseUrl: 'https://api.test',
      httpClient: client,
      tokenReader: () async => token,
    ),
  );
}

http.Response json(Object body, [int status = 200]) => http.Response(
  jsonEncode(body),
  status,
  headers: {'content-type': 'application/json; charset=utf-8'},
);

class FakeLocationService implements LocationService {
  FakeLocationService(this.fix);

  LocationFix? fix;
  LocationException? error;
  Future<LocationFix>? pendingFix;
  int calls = 0;

  @override
  Future<LocationFix> currentFix({
    void Function(LocationFix fix)? onFix,
    bool Function(LocationFix fix)? enough,
  }) async {
    calls++;
    if (error != null) throw error!;
    final pending = pendingFix;
    if (pending != null) return pending;
    return fix!;
  }

  @override
  Future<void> openSettings(LocationFailure failure) async {}
}

class FakeIntegrityService implements DeviceIntegrityService {
  FakeIntegrityService({this.isAvailable = true, this.token = 'play-token'});

  @override
  bool isAvailable;
  String token;
  IntegrityException? error;
  final List<String> requestHashes = [];

  @override
  Future<void> warmUp() async {}

  @override
  Future<String> requestToken(String requestHash) async {
    requestHashes.add(requestHash);
    if (error != null) throw error!;
    return token;
  }
}

const genuineFix = LocationFix(
  latitude: 30.0444,
  longitude: 31.2357,
  accuracyMeters: 8,
  isMocked: false,
);

const mockedFix = LocationFix(
  latitude: 30.0444,
  longitude: 31.2357,
  accuracyMeters: 3,
  isMocked: true,
);

Map<String, dynamic> acceptedPunch({String type = 'CLOCK_IN'}) => {
  'id': 'mobile:emp-1:key',
  'type': type,
  'timestamp': '2026-12-19T07:02:00.000Z',
  'status': 'ACCEPTED',
  'insideGeofence': true,
  'distanceMeters': 12.4,
  'approvalRequired': false,
  'trust': {
    'score': 100,
    'riskLevel': 'LOW',
    'decision': 'ACCEPT',
    'reasons': <String>[],
  },
};
