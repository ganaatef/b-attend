import 'package:material_ui/material_ui.dart';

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
    _future ??= AppScope.of(context).api.profile();
  }

  Future<void> _refresh() async {
    setState(() => _future = AppScope.of(context).api.profile());
    try {
      await _future;
    } on Object {
      // Shown by the FutureBuilder.
    }
  }

  Future<void> _changePassword() async {
    final changed = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      builder: (_) => const ChangePasswordSheet(),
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
                FadeSlideIn(
                  child: _ProfileHeader(profile: profile, arabic: arabic),
                ),
                const SizedBox(height: Gap.l),
                SectionHeader(l.profileWorkInfo, icon: Icons.badge_outlined),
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
                SectionHeader(
                  l.profileContact,
                  icon: Icons.contact_phone_outlined,
                ),
                _InfoCard(
                  rows: [
                    (l.profilePhone, profile.loginPhone ?? profile.phone),
                    (l.profileEmail, profile.email),
                  ],
                ),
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
                SectionHeader(l.myRecords, icon: Icons.folder_shared_outlined),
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
                SectionHeader(l.profileSettings, icon: Icons.tune),
                SurfaceCard(
                  padding: EdgeInsets.zero,
                  child: Column(
                    children: [
                      ListTile(
                        key: const Key('profile.changePassword'),
                        leading: const Icon(Icons.lock_reset),
                        title: Text(l.changePassword),
                        trailing: const Icon(Icons.chevron_right),
                        onTap: _changePassword,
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
    final theme = Theme.of(context);
    final name = profile.displayName(arabic: arabic);
    final initial = name.isEmpty ? '?' : name.characters.first.toUpperCase();
    return Container(
      padding: const EdgeInsets.all(Gap.xl),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(Radii.xl),
        gradient: const LinearGradient(
          begin: AlignmentDirectional.topStart,
          end: AlignmentDirectional.bottomEnd,
          colors: [
            BrandColors.navy,
            BrandColors.blueDeep,
            BrandColors.glowBlue,
          ],
        ),
        boxShadow: [
          BoxShadow(
            color: BrandColors.navy.withValues(alpha: 0.28),
            blurRadius: 28,
            offset: const Offset(0, 12),
          ),
        ],
      ),
      child: Row(
        children: [
          Container(
            width: 64,
            height: 64,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: Colors.white.withValues(alpha: 0.16),
              border: Border.all(
                color: Colors.white.withValues(alpha: 0.4),
                width: 2,
              ),
            ),
            child: Text(
              initial,
              style: theme.textTheme.headlineSmall?.copyWith(
                color: Colors.white,
                fontWeight: FontWeight.w800,
              ),
            ),
          ),
          const SizedBox(width: Gap.l),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  name,
                  style: theme.textTheme.titleLarge?.copyWith(
                    color: Colors.white,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                if (profile.jobTitle != null)
                  Text(
                    profile.jobTitle!,
                    style: theme.textTheme.bodyLarge?.copyWith(
                      color: Colors.white.withValues(alpha: 0.85),
                    ),
                  ),
                if (profile.employeeCode != null) ...[
                  const SizedBox(height: Gap.s),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 3,
                    ),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.14),
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      profile.employeeCode!,
                      textDirection: TextDirection.ltr,
                      style: theme.textTheme.labelLarge?.copyWith(
                        color: Colors.white,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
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
                      row.$2!,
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
  const ChangePasswordSheet({super.key});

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

  static bool _validShape(String value) =>
      value.length >= 6 &&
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
          'INVALID_NEW_PASSWORD' => l.passwordRuleHint,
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
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: Gap.xs),
              Text(
                l.passwordRuleHint,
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
                validator: (value) =>
                    _validShape(value ?? '') ? null : l.passwordRuleHint,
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
              GradientButton(
                key: const Key('password.save'),
                onPressed: _busy ? null : _submit,
                child: _busy
                    ? const SizedBox(
                        width: 22,
                        height: 22,
                        child: CircularProgressIndicator(
                          strokeWidth: 2.5,
                          color: Colors.white,
                        ),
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
