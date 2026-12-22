import 'dart:async';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import '../api/api_client.dart';
import '../api/models.dart';
import 'app_scope.dart';
import 'messages.dart';
import 'widgets.dart';

class PhoneLoginForm extends StatefulWidget {
  const PhoneLoginForm({
    super.key,
    required this.onPassword,
    this.sessionNotice,
  });

  final VoidCallback onPassword;
  final String? sessionNotice;

  @override
  State<PhoneLoginForm> createState() => _PhoneLoginFormState();
}

/// Accepts Arabic-Indic numerals without restricting the user's keyboard.
String _westernDigits(String text) => text.runes.map((rune) {
  if (rune >= 0x660 && rune <= 0x669) {
    return String.fromCharCode(0x30 + rune - 0x660);
  }
  if (rune >= 0x6f0 && rune <= 0x6f9) {
    return String.fromCharCode(0x30 + rune - 0x6f0);
  }
  return String.fromCharCode(rune);
}).join();

/// Egyptian mobiles as typed locally, or Gulf ones with their country code.
String? _mobilePhone(String input) {
  var phone = _westernDigits(input).replaceAll(RegExp(r'[\s()\-]'), '');
  if (phone.startsWith('0020')) phone = '+${phone.substring(2)}';
  if (phone.startsWith('20')) phone = '+$phone';
  if (RegExp(r'^01[0125][0-9]{8}$').hasMatch(phone)) {
    phone = '+20${phone.substring(1)}';
  }
  if (phone.startsWith('00')) phone = '+${phone.substring(2)}';
  return RegExp(
        r'^\+(201[0125]\d{8}|9665\d{8}|9715\d{8}|965[4569]\d{7}|974[3567]\d{7}|973[36]\d{7}|968[79]\d{7})$',
      ).hasMatch(phone)
      ? phone
      : null;
}

class _PhoneLoginFormState extends State<PhoneLoginForm> {
  final _key = GlobalKey<FormState>();
  final _phone = TextEditingController();
  final _code = TextEditingController();
  String? _requestId;
  String? _selectionToken;
  List<({String id, String name})> _workspaces = const [];
  Object? _error;
  bool _busy = false;
  bool _hideNotice = false;
  Timer? _retryTimer;
  DateTime? _retryAt;
  int _remaining = 0;

  @override
  void dispose() {
    _retryTimer?.cancel();
    _phone.dispose();
    _code.dispose();
    super.dispose();
  }

  void _startCountdown(int seconds) {
    _retryTimer?.cancel();
    final wait = seconds.clamp(0, 86400).toInt();
    _remaining = wait;
    _retryAt = DateTime.now().add(Duration(seconds: wait));
    if (wait == 0) return;
    _retryTimer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (!mounted) return timer.cancel();
      final millis = _retryAt!.difference(DateTime.now()).inMilliseconds;
      setState(
        () => _remaining = (millis / 1000).ceil().clamp(0, wait).toInt(),
      );
      if (_remaining == 0) timer.cancel();
    });
  }

  Future<void> _run(Future<void> Function() run) async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _error = null;
      _hideNotice = true;
    });
    try {
      await run();
    } on Object catch (error) {
      if (mounted) setState(() => _error = error);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _start({bool resend = false}) async {
    if (_remaining > 0 ||
        (!resend && !(_key.currentState?.validate() ?? false))) {
      return;
    }
    final phone = _mobilePhone(_phone.text);
    if (phone == null) return;
    final api = AppScope.of(context).api;
    await _run(() async {
      try {
        final result = await api.startPhoneLogin(phone);
        if (!mounted) return;
        setState(() {
          _requestId = result.requestId;
          _code.clear();
          _startCountdown(result.retryAfterSeconds);
        });
      } on ApiException catch (error) {
        if (mounted && error.code == 'PHONE_WAIT') {
          final retry = error.body?['retryAfterSeconds'];
          setState(() => _startCountdown(retry is int ? retry : 30));
        }
        rethrow;
      }
    });
  }

  Future<void> _verify() async {
    if (!(_key.currentState?.validate() ?? false)) return;
    final requestId = _requestId;
    if (requestId == null) return;
    final scope = AppScope.of(context);
    await _run(() async {
      final result = await scope.api.verifyPhoneLogin(
        requestId,
        _westernDigits(_code.text).trim(),
      );
      if (!mounted) return;
      final selection = result['selectionToken'];
      final choices = result['workspaces'];
      if (selection is String && selection.isNotEmpty && choices is List) {
        final workspaces = <({String id, String name})>[];
        final seen = <String>{};
        for (final choice in choices.whereType<Map<String, dynamic>>()) {
          final id = choice['id'];
          final name = choice['name'];
          if (id is String &&
              id.isNotEmpty &&
              name is String &&
              name.isNotEmpty &&
              seen.add(id)) {
            workspaces.add((id: id, name: name));
          }
        }
        if (workspaces.isEmpty) {
          throw ApiException(ApiException.invalidResponse);
        }
        setState(() {
          _selectionToken = selection;
          _workspaces = workspaces;
          _code.clear();
        });
      } else {
        await scope.auth.completeLogin(LoginResult.fromJson(result));
      }
    });
  }

  Future<void> _select(String workspaceId) async {
    final token = _selectionToken;
    if (token == null) return;
    final scope = AppScope.of(context);
    await _run(() async {
      final result = await scope.api.selectPhoneWorkspace(token, workspaceId);
      if (mounted) await scope.auth.completeLogin(result);
    });
  }

  void _changeNumber() {
    setState(() {
      _error = null;
      _requestId = null;
      _selectionToken = null;
      _workspaces = const [];
      _code.clear();
      // Keep the server cooldown for the same form.
    });
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final error = _error;
    final notice = error != null
        ? errorMessage(l, error)
        : (_hideNotice ? null : widget.sessionNotice);
    final choosing = _selectionToken != null;
    final verifying = _requestId != null && !choosing;
    return AutofillGroup(
      child: Form(
        key: _key,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (choosing) ...[
              Text(l.loginChooseWorkspace),
              for (final workspace in _workspaces)
                OutlinedButton(
                  key: ValueKey('login.phone.workspace.${workspace.id}'),
                  onPressed: _busy ? null : () => _select(workspace.id),
                  child: Text(workspace.name),
                ),
            ] else if (verifying) ...[
              Text(l.loginCodeInstructions),
              TextFormField(
                key: const Key('login.phone.code'),
                controller: _code,
                enabled: !_busy,
                keyboardType: TextInputType.number,
                textDirection: TextDirection.ltr,
                autofillHints: const [AutofillHints.oneTimeCode],
                textInputAction: TextInputAction.done,
                inputFormatters: [LengthLimitingTextInputFormatter(8)],
                decoration: InputDecoration(labelText: l.loginCode),
                onFieldSubmitted: (_) => _verify(),
                validator: (value) =>
                    RegExp(
                      r'^[0-9]{6}$',
                    ).hasMatch(_westernDigits(value ?? '').trim())
                    ? null
                    : l.errPhoneCodeInvalid,
              ),
              const SizedBox(height: 16),
              BigButton(
                key: const Key('login.phone.verify'),
                label: l.loginVerifyCode,
                busy: _busy,
                onPressed: _verify,
              ),
              TextButton(
                key: const Key('login.phone.resend'),
                onPressed: _busy || _remaining > 0
                    ? null
                    : () => _start(resend: true),
                child: Text(
                  _remaining > 0
                      ? l.loginResendAfter(_remaining)
                      : l.loginResendCode,
                ),
              ),
            ] else ...[
              TextFormField(
                key: const Key('login.phone.number'),
                controller: _phone,
                enabled: !_busy,
                keyboardType: TextInputType.phone,
                textDirection: TextDirection.ltr,
                autofillHints: const [AutofillHints.telephoneNumber],
                textInputAction: TextInputAction.done,
                decoration: InputDecoration(
                  labelText: l.loginPhoneNumber,
                  hintText: '01012345678',
                  prefixIcon: const Icon(Icons.phone_outlined),
                ),
                onFieldSubmitted: (_) => _start(),
                validator: (value) => _mobilePhone(value ?? '') == null
                    ? l.errPhoneInvalid
                    : null,
              ),
              const SizedBox(height: 16),
              BigButton(
                key: const Key('login.phone.send'),
                label: _remaining > 0
                    ? l.loginResendAfter(_remaining)
                    : l.loginSendCode,
                busy: _busy,
                onPressed: _remaining > 0 ? null : _start,
              ),
            ],
            if (notice != null) ...[
              const SizedBox(height: 12),
              ErrorBanner(message: notice),
            ],
            if (verifying || choosing)
              TextButton(
                key: const Key('login.phone.change'),
                onPressed: _busy ? null : _changeNumber,
                child: Text(l.loginChangeNumber),
              ),
            TextButton(
              key: const Key('login.usePassword'),
              onPressed: _busy ? null : widget.onPassword,
              child: Text(l.loginUsePassword),
            ),
          ],
        ),
      ),
    );
  }
}
