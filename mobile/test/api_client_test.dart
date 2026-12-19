import 'package:battend_staff/src/api/api_client.dart';
import 'package:battend_staff/src/api/battend_api.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'helpers/fakes.dart';

void main() {
  test('login posts credentials without a bearer token', () async {
    final server = FakeServer({
      'POST /api/mobile/auth/login': (_) => json({
        'token': 'jwt',
        'expiresInSeconds': 604800,
        'workspace': 'acme',
        'employee': {'id': 'e1', 'name': 'Mona Adel', 'arabicName': 'منى عادل'},
      }),
    });

    final result = await server
        .api(token: null)
        .login(
          email: ' Mona@Acme.com ',
          password: 'secret',
          workspace: ' acme ',
        );

    final request = server.requests.single;
    expect(request.headers.containsKey('authorization'), isFalse);
    expect(request.body, {
      'email': 'Mona@Acme.com',
      'password': 'secret',
      'workspace': 'acme',
    });
    expect(result.token, 'jwt');
    expect(result.employeeArabicName, 'منى عادل');
  });

  test('omits an empty workspace', () async {
    final server = FakeServer({
      'POST /api/mobile/auth/login': (_) => json({'token': 't'}),
    });
    await server
        .api(token: null)
        .login(email: 'a@b.co', password: 'p', workspace: '  ');
    expect(server.requests.single.body!.containsKey('workspace'), isFalse);
  });

  test('surfaces the server error code', () async {
    final server = FakeServer({
      'POST /api/mobile/auth/login': (_) => json({
        'error': 'WORKSPACE_REQUIRED',
        'message': 'Enter your company workspace code.',
      }, 409),
    });

    await expectLater(
      server.api(token: null).login(email: 'a@b.co', password: 'p'),
      throwsA(
        isA<ApiException>()
            .having((error) => error.code, 'code', 'WORKSPACE_REQUIRED')
            .having((error) => error.statusCode, 'status', 409),
      ),
    );
  });

  test('calls onUnauthorized on 401 for authenticated calls', () async {
    var unauthorized = 0;
    final client = ApiClient(
      baseUrl: 'https://api.test',
      httpClient: MockClient(
        (_) async => http.Response('{"error":"UNAUTHORIZED"}', 401),
      ),
      tokenReader: () async => 'expired',
    )..onUnauthorized = () => unauthorized++;

    await expectLater(
      BAttendApi(client).dashboard(),
      throwsA(isA<ApiException>().having((e) => e.isUnauthorized, '401', true)),
    );
    expect(unauthorized, 1);
  });

  test('does not call onUnauthorized for a failed login', () async {
    var unauthorized = 0;
    final client = ApiClient(
      baseUrl: 'https://api.test',
      httpClient: MockClient(
        (_) async => http.Response('{"error":"INVALID_CREDENTIALS"}', 401),
      ),
      tokenReader: () async => null,
    )..onUnauthorized = () => unauthorized++;

    await expectLater(
      BAttendApi(client).login(email: 'a@b.co', password: 'x'),
      throwsA(isA<ApiException>()),
    );
    expect(unauthorized, 0);
  });

  test('maps transport failures to NETWORK_ERROR', () async {
    final client = ApiClient(
      baseUrl: 'https://api.test',
      httpClient: MockClient((_) async => throw http.ClientException('down')),
      tokenReader: () async => 't',
    );
    await expectLater(
      BAttendApi(client).requests(),
      throwsA(isA<ApiException>().having((e) => e.isNetworkError, 'net', true)),
    );
  });

  test('parses requests overview and creates a leave request', () async {
    final server = FakeServer({
      'GET /api/mobile/requests': (_) => json({
        'leaveTypes': [
          {'id': 'lt1', 'name': 'Annual', 'code': 'AL'},
        ],
        'balances': [
          {
            'id': 'b1',
            'leaveType': {'id': 'lt1', 'name': 'Annual', 'code': 'AL'},
            'year': 2026,
            'remaining': 14.5,
            'used': 6,
            'pending': 0,
            'total': 21,
          },
        ],
        'requests': [
          {
            'id': 'r1',
            'leaveType': {'id': 'lt1', 'name': 'Annual', 'code': 'AL'},
            'startDate': '2026-12-24T00:00:00.000Z',
            'endDate': '2026-12-25T00:00:00.000Z',
            'daysCount': 2,
            'status': 'PENDING',
            'reason': null,
            'createdAt': '2026-12-19T08:00:00.000Z',
          },
        ],
      }),
      'POST /api/mobile/requests': (request) => json({
        'id': 'r2',
        'leaveType': {'id': 'lt1', 'name': 'Annual'},
        'startDate': '2026-12-28T00:00:00.000Z',
        'endDate': '2026-12-28T00:00:00.000Z',
        'daysCount': 1,
        'status': 'PENDING',
      }, 201),
    });
    final api = server.api();

    final overview = await api.requests();
    expect(overview.leaveTypes.single.name, 'Annual');
    expect(overview.balances.single.remaining, 14.5);
    expect(overview.requests.single.daysCount, 2);

    await api.createLeaveRequest(
      leaveTypeId: 'lt1',
      startDate: DateTime(2026, 12, 28),
      endDate: DateTime(2026, 12, 28),
      reason: '  family  ',
    );
    expect(server.to('/api/mobile/requests').last.body, {
      'leaveTypeId': 'lt1',
      'startDate': '2026-12-28',
      'endDate': '2026-12-28',
      'reason': 'family',
    });
  });

  test('formatApiDate pads months and days', () {
    expect(formatApiDate(DateTime(2027, 1, 5)), '2027-01-05');
  });
}
