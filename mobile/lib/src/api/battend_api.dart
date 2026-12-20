import 'api_client.dart';
import 'models.dart';

/// Typed access to the B-Attend `/api/mobile/**` endpoints.
class BAttendApi {
  BAttendApi(this.client);

  final ApiClient client;

  Future<LoginResult> login({
    required String email,
    required String password,
    String? workspace,
  }) async {
    final json = await client.post('/api/mobile/auth/login', {
      'email': email.trim(),
      'password': password,
      if (workspace != null && workspace.trim().isNotEmpty)
        'workspace': workspace.trim(),
    }, auth: false);
    return LoginResult.fromJson(json);
  }

  Future<Dashboard> dashboard() async =>
      Dashboard.fromJson(await client.get('/api/mobile/dashboard'));

  /// Upcoming schedule; the server defaults to today + 14 days.
  Future<List<ScheduleDay>> schedule() async {
    final json = await client.get('/api/mobile/schedule');
    final list = json['schedules'];
    if (list is! List) return const [];
    return list
        .whereType<Map<String, dynamic>>()
        .map(ScheduleDay.fromJson)
        .toList();
  }

  Future<ClockChallenge> clockChallenge() async => ClockChallenge.fromJson(
    await client.post('/api/mobile/clock/challenge', const {}),
  );

  Future<ClockResult> clock(Map<String, dynamic> body) async =>
      ClockResult.fromJson(await client.post('/api/mobile/clock', body));

  Future<RequestsOverview> requests() async =>
      RequestsOverview.fromJson(await client.get('/api/mobile/requests'));

  Future<LeaveRequest> createLeaveRequest({
    required String leaveTypeId,
    required DateTime startDate,
    required DateTime endDate,
    String? reason,
  }) async {
    final json = await client.post('/api/mobile/requests', {
      'leaveTypeId': leaveTypeId,
      'startDate': formatApiDate(startDate),
      'endDate': formatApiDate(endDate),
      if (reason != null && reason.trim().isNotEmpty) 'reason': reason.trim(),
    });
    return LeaveRequest.fromJson(json);
  }

  Future<AdvancesOverview> advances() async =>
      AdvancesOverview.fromJson(await client.get('/api/mobile/advances'));

  /// Asks for a salary advance of [amount] whole pounds.
  Future<SalaryAdvance> requestAdvance({
    required int amount,
    String? reason,
  }) async {
    final json = await client.post('/api/mobile/advances', {
      'amount': amount,
      if (reason != null && reason.trim().isNotEmpty) 'reason': reason.trim(),
    });
    return SalaryAdvance.fromJson(json);
  }
}

/// `YYYY-MM-DD` as expected by the server's `z.string().date()`.
String formatApiDate(DateTime date) {
  String two(int value) => value.toString().padLeft(2, '0');
  return '${date.year.toString().padLeft(4, '0')}-${two(date.month)}-${two(date.day)}';
}
