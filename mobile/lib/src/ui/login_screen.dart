import 'dart:async';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../l10n/app_localizations.dart';
import '../api/api_client.dart';
import '../auth/auth_controller.dart';
import 'app_scope.dart';
import 'fx.dart';
import 'messages.dart';
import 'phone_login_form.dart';
import 'theme.dart';
import 'widgets.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _phone = TextEditingController();
  final _newPassword = TextEditingController();
  final _password = TextEditingController();
  final _workspace = TextEditingController();
  bool _showWorkspace = false;
  bool _phoneAvailable = false;
  bool _usePhone = false;
  bool _phonePasswordAvailable = false;
  bool _usePhonePassword = false;
  bool _mustChangePassword = false;
  bool _busy = false;

  /// The server says which sign-ins it offers; until then the last known
  /// one is shown (or a short wait on a first run), so the form never swaps
  /// under the employee's hands.
  bool _ready = false;
  static const String _modeKey = 'battend.login.mode';
  bool _obscure = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final scope = AppScope.of(context);
      final auth = scope.auth;
      _checkPhoneAvailability();
      if (auth.signOutReason == SignOutReason.sessionExpired) {
        setState(() => _error = AppLocalizations.of(context).errSessionExpired);
      }
    });
  }

  void _applyModes(bool sms, bool password) {
    _phoneAvailable = sms && !password;
    _phonePasswordAvailable = password;
    _usePhonePassword = password;
    _usePhone = _phoneAvailable;
    _ready = true;
  }

  Future<void> _checkPhoneAvailability() async {
    final api = AppScope.of(context).api;
    SharedPreferences? prefs;
    try {
      prefs = await SharedPreferences.getInstance();
      final last = prefs.getString(_modeKey);
      if (last != null && mounted) {
        setState(() => _applyModes(last == 'sms', last == 'password'));
      }
    } on Object {
      // Remembering the last form is best effort.
    }
    try {
      final modes = await api.phoneLoginModes().timeout(
        const Duration(seconds: 6),
      );
      unawaited(
        prefs?.setString(
          _modeKey,
          modes.password
              ? 'password'
              : modes.sms
              ? 'sms'
              : 'email',
        ),
      );
      if (!_ready && mounted) {
        setState(() => _applyModes(modes.sms, modes.password));
        return;
      }
      // Already showing a form: only offer the other choices, never switch.
      if (mounted) {
        setState(() {
          _phoneAvailable = modes.sms && !modes.password;
          _phonePasswordAvailable = modes.password;
        });
      }
    } on Object {
      // Older or unavailable servers keep the password sign-in.
      if (!_ready && mounted) setState(() => _ready = true);
    }
  }

  @override
  void dispose() {
    _email.dispose();
    _phone.dispose();
    _newPassword.dispose();
    _password.dispose();
    _workspace.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_busy || !(_formKey.currentState?.validate() ?? false)) return;
    final l = AppLocalizations.of(context);
    final scope = AppScope.of(context);
    final auth = scope.auth;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      if (_usePhonePassword) {
        final result = await scope.api.loginWithPhonePassword(
          phone: _phone.text,
          password: _password.text,
          newPassword: _mustChangePassword ? _newPassword.text : null,
          workspace: _showWorkspace ? _workspace.text : null,
        );
        await auth.completeLogin(result);
        return;
      }
      await auth.signIn(
        email: _email.text,
        password: _password.text,
        workspace: _showWorkspace ? _workspace.text : null,
      );
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() {
        if (error.code == 'PASSWORD_CHANGE_REQUIRED' && _usePhonePassword) {
          _mustChangePassword = true;
          _error = null;
        } else {
          _error = switch (error.code) {
            'INVALID_NEW_PASSWORD' => l.loginPilotPasswordRequirements,
            'INVALID_CREDENTIALS' when _usePhonePassword =>
              l.loginPilotInvalidCredentials,
            'TEMP_PASSWORD_EXPIRED' => l.loginPilotPasswordExpired,
            _ => apiErrorMessage(l, error),
          };
        }
        if (error.code == 'WORKSPACE_REQUIRED') _showWorkspace = true;
      });
    } on Object catch (error) {
      if (!mounted) return;
      setState(() => _error = errorMessage(l, error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    return Scaffold(
      backgroundColor: BrandColors.ink,
      body: AnnotatedRegion<SystemUiOverlayStyle>(
        value: SystemUiOverlayStyle.light,
        child: AuroraBackground(
          child: SafeArea(
            child: Stack(
              children: [
                Center(
                  child: SingleChildScrollView(
                    // Top room for the language button.
                    padding: const EdgeInsets.fromLTRB(20, 52, 20, 24),
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 440),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          const FadeSlideIn(child: Center(child: _GlowLogo())),
                          const SizedBox(height: Gap.l),
                          FadeSlideIn(
                            index: 1,
                            child: Text(
                              l.appTitle,
                              textAlign: TextAlign.center,
                              style: theme.textTheme.headlineSmall?.copyWith(
                                color: Colors.white,
                              ),
                            ),
                          ),
                          const SizedBox(height: Gap.s),
                          FadeSlideIn(
                            index: 1,
                            child: Text(
                              _usePhonePassword
                                  ? l.loginPilotMobileSubtitle
                                  : l.loginSubtitle,
                              textAlign: TextAlign.center,
                              style: theme.textTheme.bodyLarge?.copyWith(
                                color: const Color(0xFFC9D6EA),
                              ),
                            ),
                          ),
                          const SizedBox(height: Gap.xl),
                          FadeSlideIn(
                            index: 2,
                            child: GlassCard(
                              padding: const EdgeInsets.fromLTRB(
                                18,
                                20,
                                18,
                                18,
                              ),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  if (!_ready)
                                    const SizedBox(
                                      height: 220,
                                      child: Center(
                                        child: CircularProgressIndicator(),
                                      ),
                                    )
                                  else if (_usePhone)
                                    PhoneLoginForm(
                                      onPassword: () =>
                                          setState(() => _usePhone = false),
                                      sessionNotice: _error,
                                    )
                                  else ...[
                                    _form(l),
                                    if (_phonePasswordAvailable)
                                      TextButton(
                                        key: const Key(
                                          'login.togglePhonePassword',
                                        ),
                                        onPressed: _busy
                                            ? null
                                            : () => setState(() {
                                                _usePhonePassword =
                                                    !_usePhonePassword;
                                                _mustChangePassword = false;
                                                _password.clear();
                                                _newPassword.clear();
                                                _workspace.clear();
                                                _showWorkspace = false;
                                                _error = null;
                                              }),
                                        child: Text(
                                          _usePhonePassword
                                              ? l.loginPilotUseEmail
                                              : l.loginPilotUseMobile,
                                        ),
                                      ),
                                    if (_phoneAvailable)
                                      TextButton(
                                        key: const Key('login.usePhone'),
                                        onPressed: _busy
                                            ? null
                                            : () => setState(() {
                                                _error = null;
                                                _usePhone = true;
                                              }),
                                        child: Text(l.loginUsePhone),
                                      ),
                                  ],
                                ],
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
                const PositionedDirectional(
                  top: 4,
                  end: 8,
                  child: LanguageButton(color: Colors.white),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _form(AppLocalizations l) {
    return AutofillGroup(
      child: Form(
        key: _formKey,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (_usePhonePassword)
              TextFormField(
                key: const Key('login.phonePasswordNumber'),
                controller: _phone,
                readOnly: _mustChangePassword,
                keyboardType: TextInputType.phone,
                textDirection: TextDirection.ltr,
                autofillHints: const [AutofillHints.telephoneNumber],
                textInputAction: TextInputAction.next,
                decoration: InputDecoration(
                  labelText: l.loginPhoneNumber,
                  prefixIcon: const Icon(Icons.phone_outlined),
                ),
                validator: (value) =>
                    (value?.trim().isEmpty ?? true) ? l.fieldRequired : null,
              )
            else
              TextFormField(
                key: const Key('login.email'),
                controller: _email,
                keyboardType: TextInputType.emailAddress,
                textDirection: TextDirection.ltr,
                autofillHints: const [AutofillHints.email],
                textInputAction: TextInputAction.next,
                decoration: InputDecoration(
                  labelText: l.email,
                  prefixIcon: const Icon(Icons.email_outlined),
                ),
                validator: (value) {
                  final text = value?.trim() ?? '';
                  if (text.isEmpty) return l.fieldRequired;
                  if (!text.contains('@') || !text.contains('.')) {
                    return l.invalidEmail;
                  }
                  return null;
                },
              ),
            const SizedBox(height: 16),
            TextFormField(
              key: const Key('login.password'),
              controller: _password,
              obscureText: _obscure,
              readOnly: _mustChangePassword,
              textDirection: TextDirection.ltr,
              autofillHints: const [AutofillHints.password],
              textInputAction: (_showWorkspace || _mustChangePassword)
                  ? TextInputAction.next
                  : TextInputAction.done,
              onFieldSubmitted: (_) =>
                  (_showWorkspace || _mustChangePassword) ? null : _submit(),
              decoration: InputDecoration(
                labelText: l.password,
                prefixIcon: const Icon(Icons.lock_outline),
                suffixIcon: IconButton(
                  icon: Icon(
                    _obscure
                        ? Icons.visibility_outlined
                        : Icons.visibility_off_outlined,
                  ),
                  onPressed: () => setState(() => _obscure = !_obscure),
                ),
              ),
              validator: (value) =>
                  (value == null || value.isEmpty) ? l.fieldRequired : null,
            ),
            if (_mustChangePassword) ...[
              const SizedBox(height: 12),
              Text(l.loginPilotFirstSignIn),
              const SizedBox(height: 8),
              TextFormField(
                key: const Key('login.newPassword'),
                controller: _newPassword,
                obscureText: true,
                textDirection: TextDirection.ltr,
                autofillHints: const [AutofillHints.newPassword],
                textInputAction: TextInputAction.done,
                onFieldSubmitted: (_) => _submit(),
                decoration: InputDecoration(labelText: l.loginPilotNewPassword),
                validator: (value) =>
                    value == null ||
                        value.length < 6 ||
                        !RegExp(r'[0-9]').hasMatch(value) ||
                        value == _password.text
                    ? l.loginPilotPasswordRequirements
                    : null,
              ),
            ],
            const SizedBox(height: 8),
            if (!_showWorkspace && !_mustChangePassword)
              Align(
                alignment: AlignmentDirectional.centerStart,
                child: TextButton(
                  onPressed: () => setState(() => _showWorkspace = true),
                  child: Text(l.haveWorkspaceCode),
                ),
              )
            else if (_showWorkspace) ...[
              const SizedBox(height: 8),
              TextFormField(
                key: const Key('login.workspace'),
                controller: _workspace,
                textDirection: TextDirection.ltr,
                textInputAction: TextInputAction.done,
                onFieldSubmitted: (_) => _submit(),
                decoration: InputDecoration(
                  labelText: l.workspaceCode,
                  helperText: l.workspaceHint,
                  prefixIcon: const Icon(Icons.business_outlined),
                ),
                validator: (value) => (value == null || value.trim().isEmpty)
                    ? l.fieldRequired
                    : null,
              ),
            ],
            if (_error != null) ...[
              const SizedBox(height: 16),
              ErrorBanner(message: _error!),
            ],
            const SizedBox(height: 24),
            BigButton(
              key: const Key('login.submit'),
              label: l.signIn,
              busy: _busy,
              onPressed: _submit,
            ),
          ],
        ),
      ),
    );
  }
}

/// The app mark: a fingerprint on the brand gradient, with a blue glow.
class _GlowLogo extends StatelessWidget {
  const _GlowLogo();

  @override
  Widget build(BuildContext context) {
    return ExcludeSemantics(
      child: Container(
        width: 72,
        height: 72,
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(22),
          gradient: const LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [BrandColors.glowBlue, BrandColors.blue, Color(0xFF0E7490)],
          ),
          border: Border.all(color: const Color(0x40FFFFFF)),
          boxShadow: [
            BoxShadow(
              color: BrandColors.glowBlue.withValues(alpha: 0.7),
              blurRadius: 40,
              spreadRadius: -4,
            ),
            BoxShadow(
              color: BrandColors.glowCyan.withValues(alpha: 0.35),
              blurRadius: 70,
              spreadRadius: 6,
            ),
          ],
        ),
        child: const Icon(Icons.fingerprint, size: 44, color: Colors.white),
      ),
    );
  }
}
