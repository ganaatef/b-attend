import 'api_client.dart';
import 'models.dart';

/// Typed access to the TeamLano `/api/mobile/**` endpoints.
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

  Future<LoginResult> loginWithPhonePassword({
    required String phone,
    required String password,
    String? newPassword,
    String? workspace,
  }) async => LoginResult.fromJson(
    await client.post('/api/mobile/auth/login', {
      'phone': phone.trim(),
      'password': password,
      'newPassword': ?newPassword,
      if (workspace != null && workspace.trim().isNotEmpty)
        'workspace': workspace.trim(),
    }, auth: false),
  );

  Future<({bool sms, bool password})> phoneLoginModes() async {
    final json = await client.get('/api/mobile/auth/phone', auth: false);
    return (
      sms: json['enabled'] == true,
      password: json['passwordPilot'] == true,
    );
  }

  Future<bool> phoneLoginEnabled() async {
    final json = await client.get('/api/mobile/auth/phone', auth: false);
    return json['enabled'] == true;
  }

  Future<({String requestId, int retryAfterSeconds})> startPhoneLogin(
    String phone,
  ) async {
    final json = await client.post('/api/mobile/auth/phone/start', {
      'phone': phone,
    }, auth: false);
    final requestId = json['requestId'];
    if (requestId is! String || requestId.isEmpty) {
      throw ApiException(ApiException.invalidResponse);
    }
    final retry = json['retryAfterSeconds'];
    return (requestId: requestId, retryAfterSeconds: retry is int ? retry : 30);
  }

  Future<Map<String, dynamic>> verifyPhoneLogin(
    String requestId,
    String code,
  ) => client.post('/api/mobile/auth/phone/verify', {
    'requestId': requestId,
    'code': code,
  }, auth: false);

  Future<LoginResult> selectPhoneWorkspace(
    String selectionToken,
    String workspaceId,
  ) async => LoginResult.fromJson(
    await client.post('/api/mobile/auth/phone/select', {
      'selectionToken': selectionToken,
      'workspaceId': workspaceId,
    }, auth: false),
  );

  Future<Dashboard> dashboard() async =>
      Dashboard.fromJson(await dashboardJson());

  /// The raw dashboard, kept on the phone for when there is no internet.
  Future<Map<String, dynamic>> dashboardJson() =>
      client.get('/api/mobile/dashboard');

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

  /// Schedule between two tenant dates (at most 31 days apart).
  Future<List<ScheduleDay>> scheduleRange(DateTime from, DateTime to) async {
    final json = await client.get(
      '/api/mobile/schedule?from=${formatApiDate(from)}&to=${formatApiDate(to)}',
    );
    return _list(json['schedules']).map(ScheduleDay.fromJson).toList();
  }

  Future<EmployeeProfile> profile() async =>
      EmployeeProfile.fromJson(await client.get('/api/mobile/profile'));

  /// Month of attendance: `month` is the first day of the month.
  Future<MonthSummary> monthSummary(DateTime month) async {
    final key =
        '${month.year.toString().padLeft(4, '0')}-${month.month.toString().padLeft(2, '0')}';
    return MonthSummary.fromJson(
      await client.get('/api/mobile/attendance/summary?month=$key'),
    );
  }

  /// Changes the password; returns the new session token and its lifetime.
  Future<({String token, int expiresInSeconds})> changePassword({
    required String currentPassword,
    required String newPassword,
  }) async {
    final json = await client.post('/api/mobile/profile/password', {
      'currentPassword': currentPassword,
      'newPassword': newPassword,
    });
    final token = json['token'];
    if (token is! String || token.isEmpty) {
      throw ApiException(ApiException.invalidResponse);
    }
    final expires = json['expiresInSeconds'];
    return (
      token: token,
      expiresInSeconds: expires is int ? expires : 60 * 60 * 24 * 7,
    );
  }

  Future<List<EmployeeWarningItem>> warnings() async => _list(
    (await client.get('/api/mobile/me/warnings'))['warnings'],
  ).map(EmployeeWarningItem.fromJson).toList();

  Future<void> acknowledgeWarning(String id) async {
    await client.post(
      '/api/mobile/me/warnings/${Uri.encodeComponent(id)}',
      const {},
    );
  }

  Future<List<TrainingItem>> training() async => _list(
    (await client.get('/api/mobile/me/training'))['training'],
  ).map(TrainingItem.fromJson).toList();

  Future<List<AssetItem>> assets() async => _list(
    (await client.get('/api/mobile/me/assets'))['assets'],
  ).map(AssetItem.fromJson).toList();

  /// A short-lived link that opens the payslip as a printable page (save as PDF).
  Future<String> payslipPdfLink(String lineId, {required String lang}) async {
    final json = await client.get(
      '/api/mobile/me/payslips/$lineId/link?lang=$lang',
    );
    final url = json['url'];
    if (url is! String) throw const FormatException('no url');
    return url;
  }

  Future<({String currency, List<Payslip> payslips})> payslips() async {
    final json = await client.get('/api/mobile/me/payslips');
    final currency = json['currency'];
    return (
      currency: currency is String ? currency : 'EGP',
      payslips: _list(json['payslips']).map(Payslip.fromJson).toList(),
    );
  }

  Future<List<UpdateItem>> updates() async => _list(
    (await client.get('/api/mobile/me/updates'))['updates'],
  ).map(UpdateItem.fromJson).toList();

  Future<BiometricStatus> biometricStatus() async => BiometricStatus.fromJson(
    await client.get('/api/mobile/biometrics/config'),
  );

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
    ({List<int> bytes, String name})? document,
  }) async {
    final fields = <String, String>{
      'leaveTypeId': leaveTypeId,
      'startDate': formatApiDate(startDate),
      'endDate': formatApiDate(endDate),
      if (reason != null && reason.trim().isNotEmpty) 'reason': reason.trim(),
    };
    final json = document == null
        ? await client.post('/api/mobile/requests', fields)
        : await client.postMultipart(
            '/api/mobile/requests',
            fields,
            fileField: 'document',
            fileBytes: document.bytes,
            fileName: document.name,
          );
    return LeaveRequest.fromJson(json);
  }

  /// An uploaded document (e.g. a medical certificate) the user may view.
  Future<({List<int> bytes, String contentType})> attachment(String id) =>
      client.getBytes('/api/mobile/attachments/$id');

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

  Future<MissionsOverview> missions() async =>
      MissionsOverview.fromJson(await client.get('/api/mobile/missions'));

  /// Asks for a mission from [date] to [endDate] (one day when null or the
  /// same day).
  Future<Mission> requestMission({
    required DateTime date,
    DateTime? endDate,
    required String reason,
    String? location,
  }) async {
    final json = await client.post(
      '/api/mobile/missions',
      missionRequestBody(
        date: date,
        endDate: endDate,
        reason: reason,
        location: location,
      ),
    );
    return Mission.fromJson(_mission(json));
  }

  /// Cancels a pending mission, or an approved one that has not started.
  Future<Mission> cancelMission(String id) async {
    final json = await client.delete(
      '/api/mobile/missions/${Uri.encodeComponent(id)}',
    );
    return Mission.fromJson(_mission(json));
  }

  Map<String, dynamic> _mission(Map<String, dynamic> json) {
    final mission = json['mission'];
    if (mission is! Map<String, dynamic>) {
      throw ApiException(ApiException.invalidResponse);
    }
    return mission;
  }
}

/// Body of `POST /api/mobile/missions`. The end date is left out for a
/// one-day mission and the location when it is empty.
Map<String, dynamic> missionRequestBody({
  required DateTime date,
  DateTime? endDate,
  required String reason,
  String? location,
}) {
  final place = location?.trim() ?? '';
  return {
    'date': formatApiDate(date),
    if (endDate != null && formatApiDate(endDate) != formatApiDate(date))
      'endDate': formatApiDate(endDate),
    'reason': reason.trim(),
    if (place.isNotEmpty) 'location': place,
  };
}

/// `YYYY-MM-DD` as expected by the server's `z.string().date()`.
String formatApiDate(DateTime date) {
  String two(int value) => value.toString().padLeft(2, '0');
  return '${date.year.toString().padLeft(4, '0')}-${two(date.month)}-${two(date.day)}';
}

List<Map<String, dynamic>> _list(Object? value) => value is List
    ? value.whereType<Map<String, dynamic>>().toList()
    : const <Map<String, dynamic>>[];
