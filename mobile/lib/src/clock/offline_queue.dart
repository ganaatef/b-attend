import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

import '../api/api_client.dart';
import '../api/battend_api.dart';

/// A punch made with no internet, waiting to be sent.
class QueuedPunch {
  const QueuedPunch({
    required this.type,
    required this.capturedAt,
    required this.body,
    this.owner,
  });

  final String type;
  final DateTime capturedAt;

  /// Whose punch it is: a colleague signing in later never sends it as theirs.
  final String? owner;

  /// The exact request body (with `offlineCapturedAt` and the idempotency key).
  final Map<String, dynamic> body;

  Map<String, dynamic> toJson() => {
    'type': type,
    'capturedAt': capturedAt.toUtc().toIso8601String(),
    'body': body,
    'owner': ?owner,
  };

  static QueuedPunch? fromJson(Object? json) {
    if (json is! Map) return null;
    final type = json['type'];
    final at = DateTime.tryParse('${json['capturedAt']}');
    final body = json['body'];
    if (type is! String || at == null || body is! Map) return null;
    return QueuedPunch(
      type: type,
      capturedAt: at,
      body: Map<String, dynamic>.from(body),
      owner: json['owner'] as String?,
    );
  }
}

/// A queued punch the server refused when it was finally sent.
class RejectedPunch {
  const RejectedPunch(this.punch, this.code);
  final QueuedPunch punch;

  /// The server's error code, e.g. `OFFLINE_TOO_OLD`.
  final String code;
}

class SyncResult {
  const SyncResult({this.sent = 0, this.rejected = const [], this.left = 0});
  final int sent;
  final List<RejectedPunch> rejected;
  final int left;
}

/// Where queued punches and the last home screen are kept on the phone.
abstract class OfflineStore {
  Future<List<QueuedPunch>> load();
  Future<void> save(List<QueuedPunch> punches);
  Future<Map<String, dynamic>?> loadDashboard();
  Future<void> saveDashboard(Map<String, dynamic> json);
}

class PrefsOfflineStore implements OfflineStore {
  static const _punchesKey = 'offline_punches_v1';
  static const _dashboardKey = 'offline_dashboard_v1';

  @override
  Future<List<QueuedPunch>> load() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_punchesKey);
    if (raw == null) return [];
    try {
      final list = jsonDecode(raw);
      if (list is! List) return [];
      return list.map(QueuedPunch.fromJson).whereType<QueuedPunch>().toList();
    } on FormatException {
      return [];
    }
  }

  @override
  Future<void> save(List<QueuedPunch> punches) async {
    final prefs = await SharedPreferences.getInstance();
    if (punches.isEmpty) {
      await prefs.remove(_punchesKey);
    } else {
      await prefs.setString(
        _punchesKey,
        jsonEncode(punches.map((p) => p.toJson()).toList()),
      );
    }
  }

  @override
  Future<Map<String, dynamic>?> loadDashboard() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_dashboardKey);
    if (raw == null) return null;
    try {
      final json = jsonDecode(raw);
      return json is Map<String, dynamic> ? json : null;
    } on FormatException {
      return null;
    }
  }

  @override
  Future<void> saveDashboard(Map<String, dynamic> json) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_dashboardKey, jsonEncode(json));
  }
}

class MemoryOfflineStore implements OfflineStore {
  List<QueuedPunch> punches = [];
  Map<String, dynamic>? dashboard;
  @override
  Future<List<QueuedPunch>> load() async => List.of(punches);
  @override
  Future<void> save(List<QueuedPunch> value) async => punches = List.of(value);
  @override
  Future<Map<String, dynamic>?> loadDashboard() async => dashboard;
  @override
  Future<void> saveDashboard(Map<String, dynamic> json) async =>
      dashboard = json;
}

/// Keeps punches made with no internet and sends them, oldest first, when the
/// connection is back. Each keeps its idempotency key, so sending one twice
/// (a reply lost on the way back) never makes a second punch.
class OfflinePunchQueue {
  OfflinePunchQueue(this._store, {this.owner});

  /// The signed-in login, or null when it cannot be told.
  final String? Function()? owner;

  bool _mine(QueuedPunch punch) {
    final me = owner?.call();
    return punch.owner == null || me == null || punch.owner == me;
  }

  final OfflineStore _store;
  bool _syncing = false;

  OfflineStore get store => _store;

  Future<List<QueuedPunch>> pending() async =>
      (await _store.load()).where(_mine).toList();

  Future<void> add(QueuedPunch punch) async {
    final list = await _store.load();
    list.add(
      QueuedPunch(
        type: punch.type,
        capturedAt: punch.capturedAt,
        body: punch.body,
        owner: punch.owner ?? owner?.call(),
      ),
    );
    list.sort((a, b) => a.capturedAt.compareTo(b.capturedAt));
    await _store.save(list);
  }

  Future<SyncResult> sync(BAttendApi api) async {
    if (_syncing) return const SyncResult();
    _syncing = true;
    try {
      final all = await _store.load();
      final list = all.where(_mine).toList();
      final others = all.where((p) => !_mine(p)).toList();
      var sent = 0;
      final rejected = <RejectedPunch>[];
      while (list.isNotEmpty) {
        final next = list.first;
        try {
          await api.clock(next.body);
          sent++;
        } on ApiException catch (error) {
          // Still offline (or the server is down): try again later.
          if (error.isNetworkError || (error.statusCode ?? 0) >= 500) break;
          // Signed out: keep it for after sign-in.
          if (error.isUnauthorized) break;
          rejected.add(RejectedPunch(next, error.code));
        }
        list.removeAt(0);
        await _store.save([...others, ...list]);
      }
      return SyncResult(sent: sent, rejected: rejected, left: list.length);
    } finally {
      _syncing = false;
    }
  }
}
