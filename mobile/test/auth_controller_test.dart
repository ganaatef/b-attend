import 'package:battend_staff/src/api/models.dart';
import 'package:battend_staff/src/auth/auth_controller.dart';
import 'package:battend_staff/src/auth/session_store.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  final now = DateTime.utc(2026, 12, 19, 8);

  Future<LoginResult> login({
    required String email,
    required String password,
    String? workspace,
  }) async => const LoginResult(
    token: 'jwt',
    expiresInSeconds: 604800,
    workspace: 'acme',
    employeeName: 'Mona',
  );

  test('signIn stores the session and signs in', () async {
    final store = MemorySessionStore();
    final auth = AuthController(store: store, login: login, clock: () => now);

    await auth.signIn(email: 'a@b.co', password: 'p');

    expect(auth.status, AuthStatus.signedIn);
    expect(await auth.token(), 'jwt');
    final stored = await store.read();
    expect(stored!.workspace, 'acme');
    expect(stored.expiresAt.isAfter(now.add(const Duration(days: 6))), isTrue);
  });

  test('restore signs out an expired session with a reason', () async {
    final store = MemorySessionStore(
      StoredSession(
        token: 'old',
        expiresAt: now.subtract(const Duration(minutes: 1)),
        workspace: 'acme',
        employeeName: 'Mona',
      ),
    );
    final auth = AuthController(store: store, login: login, clock: () => now);

    await auth.restore();

    expect(auth.status, AuthStatus.signedOut);
    expect(auth.signOutReason, SignOutReason.sessionExpired);
    expect(await store.read(), isNull);
  });

  test('restore keeps a valid session', () async {
    final store = MemorySessionStore(
      StoredSession(
        token: 'live',
        expiresAt: now.add(const Duration(days: 2)),
        workspace: 'acme',
        employeeName: 'Mona',
      ),
    );
    final auth = AuthController(store: store, login: login, clock: () => now);
    await auth.restore();
    expect(auth.status, AuthStatus.signedIn);
    expect(await auth.token(), 'live');
  });

  test('handleUnauthorized clears the token', () async {
    final store = MemorySessionStore();
    final auth = AuthController(store: store, login: login, clock: () => now);
    await auth.signIn(email: 'a@b.co', password: 'p');

    await auth.handleUnauthorized();

    expect(auth.status, AuthStatus.signedOut);
    expect(auth.signOutReason, SignOutReason.sessionExpired);
    expect(await auth.token(), isNull);
    expect(await store.read(), isNull);
  });

  test('signOut has no expiry reason', () async {
    final auth = AuthController(
      store: MemorySessionStore(),
      login: login,
      clock: () => now,
    );
    await auth.signIn(email: 'a@b.co', password: 'p');
    await auth.signOut();
    expect(auth.status, AuthStatus.signedOut);
    expect(auth.signOutReason, isNull);
  });
}
