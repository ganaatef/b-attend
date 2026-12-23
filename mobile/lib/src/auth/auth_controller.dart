import 'dart:convert';

import 'package:flutter/foundation.dart';

import '../api/models.dart';
import 'session_store.dart';

enum AuthStatus { unknown, signedOut, signedIn }

/// Why the user was sent back to the login screen without asking.
enum SignOutReason { sessionExpired }

typedef LoginCall =
    Future<LoginResult> Function({
      required String email,
      required String password,
      String? workspace,
    });

class AuthController extends ChangeNotifier {
  AuthController({
    required SessionStore store,
    required LoginCall login,
    DateTime Function()? clock,
  }) : _store = store,
       _login = login,
       _now = clock ?? DateTime.now;

  final SessionStore _store;
  final LoginCall _login;
  final DateTime Function() _now;

  AuthStatus _status = AuthStatus.unknown;
  StoredSession? _session;
  SignOutReason? _signOutReason;

  AuthStatus get status => _status;
  StoredSession? get session => _session;
  SignOutReason? get signOutReason => _signOutReason;

  /// Token for API calls; null when signed out or expired.
  /// The signed-in login's id, read from the session token.
  String? get userId {
    final parts = _session?.token.split('.') ?? const [];
    if (parts.length != 3) return null;
    try {
      final json = jsonDecode(
        utf8.decode(base64Url.decode(base64Url.normalize(parts[1]))),
      );
      return json is Map ? json['sub'] as String? : null;
    } on Object {
      return null;
    }
  }

  Future<String?> token() async {
    final session = _session;
    if (session == null) return null;
    if (session.isExpired(_now())) {
      await handleUnauthorized();
      return null;
    }
    return session.token;
  }

  Future<void> restore() async {
    final stored = await _store.read();
    if (stored == null) {
      _set(AuthStatus.signedOut, null);
    } else if (stored.isExpired(_now())) {
      await _store.clear();
      _signOutReason = SignOutReason.sessionExpired;
      _set(AuthStatus.signedOut, null);
    } else {
      _set(AuthStatus.signedIn, stored);
    }
  }

  /// Throws [ApiException] with the server's code on failure, e.g.
  /// `INVALID_CREDENTIALS`, `WORKSPACE_REQUIRED`, `SUBSCRIPTION_INACTIVE`.
  Future<void> signIn({
    required String email,
    required String password,
    String? workspace,
  }) async {
    final result = await _login(
      email: email,
      password: password,
      workspace: workspace,
    );
    await completeLogin(result);
  }

  /// Persist a server-verified login regardless of the sign-in method.
  Future<void> completeLogin(LoginResult result) async {
    final session = StoredSession(
      token: result.token,
      // Expire locally a minute early to avoid racing the server.
      expiresAt: _now().add(Duration(seconds: result.expiresInSeconds - 60)),
      workspace: result.workspace,
      employeeName: result.employeeName,
      employeeArabicName: result.employeeArabicName,
      managerOnly: result.managerOnly,
    );
    await _store.write(session);
    _signOutReason = null;
    _set(AuthStatus.signedIn, session);
  }

  /// Swaps in a fresh token (after a password change) and keeps the rest.
  Future<void> replaceToken(String token, int expiresInSeconds) async {
    final current = _session;
    if (current == null) return;
    final session = StoredSession(
      token: token,
      expiresAt: _now().add(Duration(seconds: expiresInSeconds - 60)),
      workspace: current.workspace,
      employeeName: current.employeeName,
      employeeArabicName: current.employeeArabicName,
      managerOnly: current.managerOnly,
    );
    await _store.write(session);
    _set(AuthStatus.signedIn, session);
  }

  Future<void> signOut() async {
    await _store.clear();
    _signOutReason = null;
    _set(AuthStatus.signedOut, null);
  }

  /// Called on any 401: token expired, password changed, employee
  /// deactivated or the company subscription lapsed.
  Future<void> handleUnauthorized() async {
    if (_status == AuthStatus.signedOut) return;
    await _store.clear();
    _signOutReason = SignOutReason.sessionExpired;
    _set(AuthStatus.signedOut, null);
  }

  void _set(AuthStatus status, StoredSession? session) {
    _status = status;
    _session = session;
    notifyListeners();
  }
}
