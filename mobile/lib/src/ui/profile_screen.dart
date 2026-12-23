import 'package:material_ui/material_ui.dart';

import '../api/saved_answers.dart';
import '../../l10n/app_localizations.dart';
import '../api/api_client.dart';
import '../api/models.dart';
import 'app_scope.dart';
import 'fx.dart';
import 'messages.dart';
import 'records_screens.dart';
import 'theme.dart';
import 'widgets.dart';

/// "My account": work details, contact details, password change, language
/// and sign-out.
class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key, required this.onSignOut});

  final VoidCallback onSignOut;

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  Future<EmployeeProfile>? _future;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= savedFirst(
      () => AppScope.of(context).api.profile(),
      () => _future,
      (fresh) {
        if (mounted) setState(() => _future = fresh);
      },
    );
  }

  Future<void> _refresh() async {
    setState(() => _future = AppScope.of(context).api.profile());
    try {
      await _future;
    } on Object {
      // Shown by the FutureBuilder.
    }
  }

  Future<void> _changePassword(int minLength) async {
    final changed = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      builder: (_) => ChangePasswordSheet(minLength: minLength),
    );
    if (changed == true && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(AppLocalizations.of(context).passwordChanged)),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    final arabic = l.localeName.startsWith('ar');
    final managerOnly = AppScope.of(context).auth.session?.managerOnly ?? false;
    return FutureBuilder<EmployeeProfile>(
      future: _future,
      builder: (context, snapshot) => RefreshIndicator(
        onRefresh: _refresh,
        child: AsyncBody<EmployeeProfile>(
          snapshot: snapshot,
          onRetry: _refresh,
          errorText: (error) => errorMessage(l, error),
          builder: (profile) {
            final manager = profile.managerName == null
                ? null
                : (arabic && (profile.managerArabicName?.isNotEmpty ?? false)
                      ? profile.managerArabicName
                      : profile.managerName);
            final company =
                arabic && (profile.companyArabic?.isNotEmpty ?? false)
                ? profile.companyArabic
                : profile.company;
            return ListView(
              padding: pagePadding(context),
              children: [
                _ProfileHeader(profile: profile, arabic: arabic),
                const SizedBox(height: Gap.l),
                SectionHeader(l.profileWorkInfo),
                _InfoCard(
                  rows: [
                    (l.profileCode, profile.employeeCode),
                    (l.profileJob, profile.jobTitle),
                    (l.profileDepartment, profile.department),
                    (l.profileBranch, profile.branch),
                    (l.profileManager, manager),
                    (l.profileCompany, company),
                    (
                      l.profileStartDate,
                      profile.startDate == null
                          ? null
                          : formatLongDate(locale, profile.startDate!),
                    ),
                  ],
                ),
                SectionHeader(l.profileContact),
                _InfoCard(
                  rows: [
                    (l.profilePhone, profile.loginPhone ?? profile.phone),
                    (l.profileEmail, profile.email),
                  ],
                ),
                if (!managerOnly)
                  Padding(
                    padding: const EdgeInsetsDirectional.only(
                      start: 4,
                      bottom: Gap.l,
                    ),
                    child: Text(
                      l.profileDataHint,
                      style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                        color: Theme.of(context).colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ),
                if (!managerOnly) ...[
                  SectionHeader(l.myRecords),
                  SurfaceCard(
                    padding: EdgeInsets.zero,
                    child: Column(
                      children: [
                        for (final (index, entry)
                            in <(Key, IconData, String, Widget)>[
                              (
                                const Key('records.warnings'),
                                Icons.report_gmailerrorred,
                                l.warningsTitle,
                                const WarningsScreen(),
                              ),
                              (
                                const Key('records.training'),
                                Icons.school_outlined,
                                l.trainingTitle,
                                const TrainingScreen(),
                              ),
                              (
                                const Key('records.assets'),
                                Icons.inventory_2_outlined,
                                l.assetsTitle,
                                const AssetsScreen(),
                              ),
                              (
                                const Key('records.payslips'),
                                Icons.receipt_long_outlined,
                                l.payslipsTitle,
                                const PayslipsScreen(),
                              ),
                            ].indexed) ...[
                          if (index > 0) const Divider(height: 1),
                          ListTile(
                            key: entry.$1,
                            leading: Icon(entry.$2),
                            title: Text(entry.$3),
                            trailing: const Icon(Icons.chevron_right),
                            onTap: () => Navigator.of(context).push(
                              MaterialPageRoute<void>(builder: (_) => entry.$4),
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                ],
                SectionHeader(l.profileSettings),
                SurfaceCard(
                  padding: EdgeInsets.zero,
                  child: Column(
                    children: [
                      ListTile(
                        key: const Key('profile.changePassword'),
                        leading: const Icon(Icons.lock_reset),
                        title: Text(l.changePassword),
                        trailing: const Icon(Icons.chevron_right),
                        onTap: () => _changePassword(profile.passwordMin),
                      ),
                      const Divider(height: 1),
                      ListTile(
                        leading: const Icon(Icons.translate),
                        title: Text(l.language),
                        trailing: const LanguageButton(),
                      ),
                      const Divider(height: 1),
                      ListTile(
                        key: const Key('signOut'),
                        leading: Icon(
                          Icons.logout,
                          color: Theme.of(context).colorScheme.error,
                        ),
                        title: Text(
                          l.signOut,
                          style: TextStyle(
                            color: Theme.of(context).colorScheme.error,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        onTap: widget.onSignOut,
                      ),
                    ],
                  ),
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _ProfileHeader extends StatelessWidget {
  const _ProfileHeader({required this.profile, required this.arabic});

  final EmployeeProfile profile;
  final bool arabic;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final muted = Theme.of(context).colorScheme.onSurfaceVariant;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(profile.displayName(arabic: arabic), style: text.headlineMedium),
        if (profile.jobTitle != null)
          Text(
            profile.jobTitle!,
            style: text.bodyLarge?.copyWith(color: muted),
          ),
        if (profile.employeeCode != null)
          Text(
            profile.employeeCode!,
            textDirection: TextDirection.ltr,
            style: text.bodyMedium?.copyWith(color: muted),
          ),
      ],
    );
  }
}

class _InfoCard extends StatelessWidget {
  const _InfoCard({required this.rows});

  final List<(String, String?)> rows;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final visible = rows
        .where((row) => row.$2 != null && row.$2!.trim().isNotEmpty)
        .toList();
    if (visible.isEmpty) return const SizedBox.shrink();
    return SurfaceCard(
      padding: const EdgeInsets.symmetric(horizontal: Gap.l, vertical: Gap.s),
      child: Column(
        children: [
          for (final (index, row) in visible.indexed) ...[
            if (index > 0) const Divider(height: 1),
            Padding(
              padding: const EdgeInsets.symmetric(vertical: Gap.m),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    flex: 2,
                    child: Text(
                      row.$1,
                      style: theme.textTheme.bodyMedium?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ),
                  const SizedBox(width: Gap.m),
                  Expanded(
                    flex: 3,
                    child: Text(
                      // Phone numbers and codes keep their own direction.
                      RegExp(r'^[+\d]').hasMatch(row.$2!)
                          ? '\u2066${row.$2!}\u2069'
                          : row.$2!,
                      textAlign: TextAlign.end,
                      style: theme.textTheme.bodyLarge?.copyWith(
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// Bottom sheet that changes the password and keeps the employee signed in.
class ChangePasswordSheet extends StatefulWidget {
  const ChangePasswordSheet({super.key, this.minLength = 6});

  final int minLength;

  @override
  State<ChangePasswordSheet> createState() => _ChangePasswordSheetState();
}

class _ChangePasswordSheetState extends State<ChangePasswordSheet> {
  final _form = GlobalKey<FormState>();
  final _current = TextEditingController();
  final _next = TextEditingController();
  final _confirm = TextEditingController();
  bool _busy = false;
  bool _obscure = true;
  String? _error;

  @override
  void dispose() {
    _current.dispose();
    _next.dispose();
    _confirm.dispose();
    super.dispose();
  }

  bool _validShape(String value) =>
      value.length >= widget.minLength &&
      RegExp(r'\p{L}', unicode: true).hasMatch(value) &&
      RegExp(r'[0-9]').hasMatch(value);

  Future<void> _submit() async {
    final l = AppLocalizations.of(context);
    if (!(_form.currentState?.validate() ?? false)) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    final scope = AppScope.of(context);
    try {
      final result = await scope.api.changePassword(
        currentPassword: _current.text,
        newPassword: _next.text,
      );
      await scope.auth.replaceToken(result.token, result.expiresInSeconds);
      if (mounted) Navigator.of(context).pop(true);
    } on ApiException catch (error) {
      setState(() {
        _busy = false;
        _error = switch (error.code) {
          'INVALID_CURRENT_PASSWORD' => l.errInvalidCurrentPassword,
          'INVALID_NEW_PASSWORD' ||
          'NEW_PASSWORD_TOO_SHORT' => l.passwordRuleHint(widget.minLength),
          'ACCOUNT_LOCKED' => l.errAccountLocked,
          _ => apiErrorMessage(l, error),
        };
      });
    } on Object catch (error) {
      setState(() {
        _busy = false;
        _error = errorMessage(l, error);
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final toggle = IconButton(
      onPressed: () => setState(() => _obscure = !_obscure),
      icon: Icon(
        _obscure ? Icons.visibility_outlined : Icons.visibility_off_outlined,
      ),
    );
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(Gap.page, 0, Gap.page, Gap.xl),
        child: Form(
          key: _form,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                l.changePassword,
                style: theme.textTheme.titleLarge?.copyWith(
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: Gap.xs),
              Text(
                l.passwordRuleHint(widget.minLength),
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
              const SizedBox(height: Gap.l),
              if (_error != null) ...[
                ErrorBanner(message: _error!),
                const SizedBox(height: Gap.m),
              ],
              TextFormField(
                key: const Key('password.current'),
                controller: _current,
                obscureText: _obscure,
                autofillHints: const [AutofillHints.password],
                decoration: InputDecoration(
                  labelText: l.currentPassword,
                  suffixIcon: toggle,
                ),
                validator: (value) =>
                    (value ?? '').isEmpty ? l.currentPassword : null,
              ),
              const SizedBox(height: Gap.m),
              TextFormField(
                key: const Key('password.new'),
                controller: _next,
                obscureText: _obscure,
                autofillHints: const [AutofillHints.newPassword],
                decoration: InputDecoration(labelText: l.newPasswordLabel),
                validator: (value) => _validShape(value ?? '')
                    ? null
                    : l.passwordRuleHint(widget.minLength),
              ),
              const SizedBox(height: Gap.m),
              TextFormField(
                key: const Key('password.confirm'),
                controller: _confirm,
                obscureText: _obscure,
                decoration: InputDecoration(labelText: l.confirmNewPassword),
                validator: (value) =>
                    value == _next.text ? null : l.passwordsDoNotMatch,
                onFieldSubmitted: (_) => _busy ? null : _submit(),
              ),
              const SizedBox(height: Gap.xl),
              SolidButton(
                key: const Key('password.save'),
                onPressed: _busy ? null : _submit,
                child: _busy
                    ? const SizedBox(
                        width: 22,
                        height: 22,
                        child: CircularProgressIndicator(strokeWidth: 2.5),
                      )
                    : Text(l.save),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
