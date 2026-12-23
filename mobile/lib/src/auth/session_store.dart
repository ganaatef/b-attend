import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// What the app keeps after a successful login.
class StoredSession {
  const StoredSession({
    required this.token,
    required this.expiresAt,
    required this.workspace,
    required this.employeeName,
    this.employeeArabicName,
    this.managerOnly = false,
  });

  factory StoredSession.fromJson(Map<String, dynamic> json) => StoredSession(
    token: json['token'] as String,
    expiresAt: DateTime.parse(json['expiresAt'] as String),
    workspace: json['workspace'] as String? ?? '',
    employeeName: json['employeeName'] as String? ?? '',
    employeeArabicName: json['employeeArabicName'] as String?,
    managerOnly: json['managerOnly'] == true,
  );

  final String token;
  final DateTime expiresAt;
  final String workspace;
  final String employeeName;
  final String? employeeArabicName;

  /// No employee record: the app shows the team screens only.
  final bool managerOnly;

  bool isExpired(DateTime now) => !now.isBefore(expiresAt);

  Map<String, dynamic> toJson() => {
    'token': token,
    'expiresAt': expiresAt.toUtc().toIso8601String(),
    'workspace': workspace,
    'employeeName': employeeName,
    'employeeArabicName': employeeArabicName,
    'managerOnly': managerOnly,
  };
}

abstract class SessionStore {
  Future<StoredSession?> read();
  Future<void> write(StoredSession session);
  Future<void> clear();
}

/// Keeps the bearer token in the Android Keystore-backed secure storage.
class SecureSessionStore implements SessionStore {
  SecureSessionStore([FlutterSecureStorage? storage])
    : _storage = storage ?? const FlutterSecureStorage();

  static const String _key = 'battend.session.v1';
  final FlutterSecureStorage _storage;

  @override
  Future<StoredSession?> read() async {
    try {
      final raw = await _storage.read(key: _key);
      if (raw == null) return null;
      return StoredSession.fromJson(jsonDecode(raw) as Map<String, dynamic>);
    } on Object {
      // Corrupt or unreadable entry (e.g. keystore reset): treat as signed out.
      await clear();
      return null;
    }
  }

  @override
  Future<void> write(StoredSession session) =>
      _storage.write(key: _key, value: jsonEncode(session.toJson()));

  @override
  Future<void> clear() async {
    try {
      await _storage.delete(key: _key);
    } on Object {
      // Nothing else to do; the next read will fail closed.
    }
  }
}

/// In-memory store for tests.
class MemorySessionStore implements SessionStore {
  MemorySessionStore([this._session]);

  StoredSession? _session;

  @override
  Future<StoredSession?> read() async => _session;

  @override
  Future<void> write(StoredSession session) async => _session = session;

  @override
  Future<void> clear() async => _session = null;
}
