import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../l10n/app_localizations.dart';
import '../api/api_client.dart';
import '../api/models.dart';
import 'app_scope.dart';
import 'fx.dart';
import 'messages.dart';
import 'manager_screens.dart';
import 'tasks_screen.dart';
import 'team_screens.dart';
import 'team_tasks.dart';
import 'theme.dart';
import 'widgets.dart';

/// Pages opened from "My records" on the Account tab, plus the updates feed.

const _green = Color(0xFF15803D);
const _amber = Color(0xFFD97706);
const _red = Color(0xFFDC2626);
const _slate = Color(0xFF64748B);
const _cyan = Color(0xFF0891B2);

/// Error text that knows the self-service codes (plan, payslips switched off).
String recordsError(AppLocalizations l, Object error) {
  if (error is ApiException) {
    if (error.code == 'FEATURE_NOT_IN_PLAN') return l.featureNotInPlan;
    if (error.code == 'PAYSLIPS_DISABLED') return l.payslipsDisabled;
  }
  return errorMessage(l, error);
}

/// Scaffold + pull-to-refresh + loading/error/empty for one list endpoint.
class _RecordsPage<T> extends StatefulWidget {
  const _RecordsPage({
    required this.title,
    required this.load,
    required this.emptyIcon,
    required this.emptyText,
    required this.itemBuilder,
    this.header,
  });

  final String title;
  final Future<List<T>> Function(BuildContext context) load;
  final IconData emptyIcon;
  final String emptyText;
  final Widget Function(BuildContext context, T item, VoidCallback reload)
  itemBuilder;
  final Widget? header;

  @override
  State<_RecordsPage<T>> createState() => _RecordsPageState<T>();
}

class _RecordsPageState<T> extends State<_RecordsPage<T>> {
  Future<List<T>>? _future;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= widget.load(context);
  }

  Future<void> _refresh() async {
    setState(() => _future = widget.load(context));
    try {
      await _future;
    } on Object {
      // Shown by the FutureBuilder.
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(widget.title)),
      body: FutureBuilder<List<T>>(
        future: _future,
        builder: (context, snapshot) => RefreshIndicator(
          onRefresh: _refresh,
          child: AsyncBody<List<T>>(
            snapshot: snapshot,
            onRetry: _refresh,
            errorText: (error) => recordsError(l, error),
            builder: (items) => ListView(
              padding: pagePadding(context),
              children: [
                ?widget.header,
                if (items.isEmpty)
                  EmptyState(message: widget.emptyText)
                else
                  for (final item in items)
                    widget.itemBuilder(context, item, _refresh),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

String _localeOf(BuildContext context) =>
    Localizations.localeOf(context).toLanguageTag();

TextStyle? _muted(BuildContext context) => Theme.of(context)
    .textTheme
    .bodyMedium
    ?.copyWith(color: Theme.of(context).colorScheme.onSurfaceVariant);

// ---------------------------------------------------------------- Warnings

class WarningsScreen extends StatelessWidget {
  const WarningsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return _RecordsPage<EmployeeWarningItem>(
      title: l.warningsTitle,
      load: (context) => AppScope.of(context).api.warnings(),
      emptyIcon: Icons.verified_outlined,
      emptyText: l.noWarnings,
      itemBuilder: (context, item, reload) =>
          _WarningCard(item: item, onChanged: reload),
    );
  }
}

class _WarningCard extends StatefulWidget {
  const _WarningCard({required this.item, required this.onChanged});

  final EmployeeWarningItem item;
  final VoidCallback onChanged;

  @override
  State<_WarningCard> createState() => _WarningCardState();
}

class _WarningCardState extends State<_WarningCard> {
  bool _busy = false;

  Future<void> _acknowledge() async {
    final l = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _busy = true);
    try {
      await AppScope.of(context).api.acknowledgeWarning(widget.item.id);
      widget.onChanged();
    } on Object catch (error) {
      messenger.showSnackBar(SnackBar(content: Text(recordsError(l, error))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final item = widget.item;
    final severityColor = switch (item.severity) {
      'LOW' => _slate,
      'MEDIUM' => _amber,
      _ => _red,
    };
    final severity = switch (item.severity) {
      'LOW' => l.severity_LOW,
      'MEDIUM' => l.severity_MEDIUM,
      'HIGH' => l.severity_HIGH,
      _ => l.severity_CRITICAL,
    };
    final type = switch (item.type) {
      'ATTENDANCE' => l.warnType_ATTENDANCE,
      'BEHAVIOR' => l.warnType_BEHAVIOR,
      'POLICY' => l.warnType_POLICY,
      'SAFETY' => l.warnType_SAFETY,
      'CASHIER' => l.warnType_CASHIER,
      'CUSTOMER_COMPLAINT' => l.warnType_CUSTOMER_COMPLAINT,
      _ => l.warnType_OTHER,
    };
    final resolved = item.status == 'RESOLVED';
    return SurfaceCard(
      accent: resolved ? _slate : severityColor,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: Gap.s,
            runSpacing: Gap.xs,
            children: [
              StatusChip(label: severity, color: severityColor),
              StatusChip(label: type, color: _slate),
              if (resolved)
                StatusChip(label: l.warningResolved, color: _green)
              else if (item.acknowledged)
                StatusChip(label: l.acknowledged, color: _cyan),
            ],
          ),
          const SizedBox(height: Gap.s),
          Text(
            item.reason,
            style: theme.textTheme.bodyLarge?.copyWith(
              fontWeight: FontWeight.w600,
            ),
          ),
          if (item.actionTaken != null && item.actionTaken!.isNotEmpty) ...[
            const SizedBox(height: Gap.xs),
            Text(
              '${l.actionTaken}: ${item.actionTaken}',
              style: _muted(context),
            ),
          ],
          const SizedBox(height: Gap.xs),
          Text(
            formatLongDate(_localeOf(context), item.date ?? DateTime.now()),
            style: _muted(context),
          ),
          if (!item.acknowledged && !resolved) ...[
            const SizedBox(height: Gap.m),
            SizedBox(
              width: double.infinity,
              child: FilledButton.icon(
                key: Key('warning.ack.${item.id}'),
                onPressed: _busy ? null : _acknowledge,
                icon: _busy
                    ? const SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Icon(Icons.done_all),
                label: Text(l.acknowledge),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

// ---------------------------------------------------------------- Training

class TrainingScreen extends StatelessWidget {
  const TrainingScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return _RecordsPage<TrainingItem>(
      title: l.trainingTitle,
      load: (context) => AppScope.of(context).api.training(),
      emptyIcon: Icons.school_outlined,
      emptyText: l.noTraining,
      itemBuilder: (context, item, _) {
        final locale = _localeOf(context);
        final (label, color) = switch (item.status) {
          'COMPLETED' => (l.training_COMPLETED, _green),
          'IN_PROGRESS' => (l.training_IN_PROGRESS, _amber),
          'OVERDUE' => (l.training_OVERDUE, _red),
          _ => (l.training_ASSIGNED, _cyan),
        };
        final details = [
          if (item.completedAt != null)
            l.completedOn(formatLongDate(locale, item.completedAt!))
          else if (item.dueDate != null)
            l.dueOn(formatLongDate(locale, item.dueDate!)),
          if (item.score != null) l.scoreValue(item.score!),
        ];
        return SurfaceCard(
          accent: color,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Text(
                      item.title,
                      style: Theme.of(context).textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                  const SizedBox(width: Gap.s),
                  StatusChip(label: label, color: color),
                ],
              ),
              if (item.description != null && item.description!.isNotEmpty) ...[
                const SizedBox(height: Gap.xs),
                Text(item.description!, style: _muted(context)),
              ],
              if (details.isNotEmpty) ...[
                const SizedBox(height: Gap.s),
                Text(details.join(l.comma), style: _muted(context)),
              ],
            ],
          ),
        );
      },
    );
  }
}

// ---------------------------------------------------------------- Assets

class AssetsScreen extends StatelessWidget {
  const AssetsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return _RecordsPage<AssetItem>(
      title: l.assetsTitle,
      load: (context) => AppScope.of(context).api.assets(),
      emptyIcon: Icons.inventory_2_outlined,
      emptyText: l.noAssets,
      itemBuilder: (context, item, _) {
        final locale = _localeOf(context);
        final (label, color) = switch (item.status) {
          'RETURNED' => (l.asset_RETURNED, _slate),
          'LOST' => (l.asset_LOST, _red),
          'DAMAGED' => (l.asset_DAMAGED, _red),
          _ => (l.asset_ASSIGNED, _green),
        };
        final icon = switch (item.type) {
          'UNIFORM' => Icons.checkroom,
          'DEVICE' => Icons.smartphone,
          'CARD' => Icons.badge_outlined,
          'KEY' => Icons.key,
          'TOOLS' => Icons.handyman_outlined,
          _ => Icons.inventory_2_outlined,
        };
        return SurfaceCard(
          child: Row(
            children: [
              Container(
                width: 46,
                height: 46,
                decoration: BoxDecoration(
                  color: color.withValues(alpha: 0.1),
                  borderRadius: BorderRadius.circular(Radii.m),
                ),
                child: Icon(icon, color: color),
              ),
              const SizedBox(width: Gap.m),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      item.code == null
                          ? item.name
                          : '${item.name}${l.comma}${item.code}',
                      style: Theme.of(context).textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      item.returnedAt != null
                          ? l.returnedOn(
                              formatLongDate(locale, item.returnedAt!),
                            )
                          : l.receivedOn(
                              formatLongDate(
                                locale,
                                item.assignedAt ?? DateTime.now(),
                              ),
                            ),
                      style: _muted(context),
                    ),
                  ],
                ),
              ),
              StatusChip(label: label, color: color),
            ],
          ),
        );
      },
    );
  }
}

// ---------------------------------------------------------------- Payslips

class PayslipsScreen extends StatefulWidget {
  const PayslipsScreen({super.key});

  @override
  State<PayslipsScreen> createState() => _PayslipsScreenState();
}

class _PayslipsScreenState extends State<PayslipsScreen> {
  String _currency = 'EGP';

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return _RecordsPage<Payslip>(
      title: l.payslipsTitle,
      load: (context) async {
        final result = await AppScope.of(context).api.payslips();
        _currency = result.currency;
        return result.payslips;
      },
      emptyIcon: Icons.receipt_long_outlined,
      emptyText: l.noPayslips,
      itemBuilder: (context, item, _) =>
          _PayslipCard(slip: item, currency: _currency),
    );
  }
}

class _PayslipCard extends StatelessWidget {
  const _PayslipCard({required this.slip, required this.currency});

  final Payslip slip;
  final String currency;

  Future<void> _openPdf(BuildContext context) async {
    final l = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    final api = AppScope.of(context).api;
    final lang = Localizations.localeOf(context).languageCode == 'en'
        ? 'en'
        : 'ar';
    try {
      final url = await api.payslipPdfLink(slip.id, lang: lang);
      final ok = await launchUrl(
        Uri.parse(url),
        mode: LaunchMode.externalApplication,
        // On an iPhone a new window opened after a wait is blocked.
        webOnlyWindowName: '_self',
      );
      if (!ok) throw const FormatException('launch');
    } on Object catch (error) {
      messenger.showSnackBar(SnackBar(content: Text(recordsError(l, error))));
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final locale = _localeOf(context);
    String money(int amount) => formatMoney(l, amount, currency);
    final otherAdditions = slip.grossAdditions - slip.overtimePay;
    final rows = <(String, int, bool)>[
      (l.baseSalary, slip.baseSalary, false),
      if (slip.overtimePay > 0) (l.overtimePay, slip.overtimePay, false),
      if (otherAdditions > 0) (l.otherAdditions, otherAdditions, false),
      if (slip.absenceDeduction > 0)
        (l.absenceDeduction, slip.absenceDeduction, true),
      if (slip.lateDeduction > 0) (l.lateDeduction, slip.lateDeduction, true),
      if (slip.insuranceEmployee > 0)
        (l.insurance, slip.insuranceEmployee, true),
      if (slip.incomeTax > 0) (l.incomeTax, slip.incomeTax, true),
      if (slip.martyrsFund > 0) (l.martyrsFund, slip.martyrsFund, true),
      if (slip.statutoryCompanyPaid > 0)
        (l.paidByCompany, slip.statutoryCompanyPaid, false),
      if (slip.grossDeductions > 0)
        (l.totalDeductions, slip.grossDeductions, true),
    ];
    return SurfaceCard(
      padding: EdgeInsets.zero,
      child: Theme(
        data: theme.copyWith(dividerColor: Colors.transparent),
        child: ExpansionTile(
          tilePadding: const EdgeInsets.symmetric(
            horizontal: Gap.l,
            vertical: Gap.xs,
          ),
          childrenPadding: const EdgeInsets.fromLTRB(Gap.l, 0, Gap.l, Gap.l),
          title: Text(
            formatMonth(locale, DateTime(slip.year, slip.month)),
            style: theme.textTheme.titleMedium?.copyWith(
              fontWeight: FontWeight.w700,
            ),
          ),
          subtitle: Text(
            '${l.netSalary}: ${money(slip.netAmount)}',
            style: theme.textTheme.bodyLarge?.copyWith(
              color: readable(context, _green),
              fontWeight: FontWeight.w700,
            ),
          ),
          children: [
            Text(
              l.payslipDays(slip.presentDays, slip.absentDays, slip.leaveDays),
              style: _muted(context),
            ),
            const SizedBox(height: Gap.s),
            for (final (label, amount, deduction) in rows)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 6),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(label, style: theme.textTheme.bodyMedium),
                    ),
                    Text(
                      deduction ? '− ${money(amount)}' : money(amount),
                      style: theme.textTheme.bodyMedium?.copyWith(
                        fontWeight: FontWeight.w700,
                        color: deduction ? readable(context, _red) : null,
                      ),
                    ),
                  ],
                ),
              ),
            const Divider(),
            Row(
              children: [
                Expanded(
                  child: Text(
                    l.netSalary,
                    style: theme.textTheme.titleSmall?.copyWith(
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
                Text(
                  money(slip.netAmount),
                  style: theme.textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w700,
                    color: readable(context, _green),
                  ),
                ),
              ],
            ),
            const SizedBox(height: Gap.s),
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: OutlinedButton.icon(
                onPressed: () => _openPdf(context),
                icon: const Icon(Icons.picture_as_pdf_outlined, size: 18),
                label: Text(l.payslipPdf),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// ---------------------------------------------------------------- Updates

class UpdatesScreen extends StatelessWidget {
  const UpdatesScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return _RecordsPage<UpdateItem>(
      title: l.updatesTitle,
      load: (context) => AppScope.of(context).api.updates(),
      emptyIcon: Icons.notifications_none,
      emptyText: l.noUpdates,
      itemBuilder: (context, item, _) {
        final locale = _localeOf(context);
        final approved = item.status == 'APPROVED' || item.status == 'DEDUCTED';
        final rejected = item.status == 'REJECTED';
        final (title, icon, color) = switch (item.kind) {
          'ANNOUNCEMENT' => (
            item.title ??
                (l.localeName.startsWith('ar') ? 'إعلان' : 'Announcement'),
            Icons.campaign_outlined,
            _cyan,
          ),
          'LEAVE' => (
            approved
                ? l.update_LEAVE_APPROVED
                : rejected
                ? l.update_LEAVE_REJECTED
                : l.update_OTHER,
            Icons.beach_access_outlined,
            approved
                ? _green
                : rejected
                ? _red
                : _slate,
          ),
          'MISSION' => (
            approved
                ? l.update_MISSION_APPROVED
                : rejected
                ? l.update_MISSION_REJECTED
                : l.update_OTHER,
            Icons.business_center_outlined,
            approved
                ? _green
                : rejected
                ? _red
                : _slate,
          ),
          'ADVANCE' => (
            approved
                ? l.update_ADVANCE_APPROVED
                : rejected
                ? l.update_ADVANCE_REJECTED
                : l.update_OTHER,
            Icons.payments_outlined,
            approved
                ? _green
                : rejected
                ? _red
                : _slate,
          ),
          'OVERTIME' => (
            approved
                ? l.update_OVERTIME_APPROVED
                : rejected
                ? l.update_OVERTIME_REJECTED
                : l.update_OTHER,
            Icons.more_time,
            approved
                ? _green
                : rejected
                ? _red
                : _slate,
          ),
          'WARNING' => (l.update_WARNING, Icons.report_gmailerrorred, _red),
          'TRAINING' => (l.update_TRAINING, Icons.school_outlined, _cyan),
          'ASSET' => (l.update_ASSET, Icons.inventory_2_outlined, _cyan),
          'CASE' => (
            switch (item.status) {
              'INVESTIGATION_OPENED' => l.update_INVESTIGATION_OPENED,
              'INVESTIGATION_QUESTION' => l.update_INVESTIGATION_QUESTION,
              'INVESTIGATION_CLOSED' => l.update_INVESTIGATION_CLOSED,
              'EMPLOYEE_SUSPENDED' => l.update_EMPLOYEE_SUSPENDED,
              'PENALTY_STATEMENT_ASKED' => l.update_PENALTY_STATEMENT_ASKED,
              'DEVICE_APPROVED' => l.update_DEVICE_APPROVED,
              'DEVICE_REJECTED' => l.update_DEVICE_REJECTED,
              _ => l.update_OTHER,
            },
            item.status.startsWith('DEVICE')
                ? Icons.phone_android
                : Icons.gavel_outlined,
            item.status == 'DEVICE_APPROVED' ? _green : _red,
          ),
          'TASK' => (
            switch (item.status) {
              'TASK_ASSIGNED' => l.update_TASK_ASSIGNED,
              'TASK_DUE_SOON' => l.update_TASK_DUE_SOON,
              'TASK_APPROVED' => l.update_TASK_APPROVED,
              'TASK_CHANGES_REQUESTED' => l.update_TASK_CHANGES_REQUESTED,
              'TASK_CANCELLED' => l.update_TASK_CANCELLED,
              'TASK_CLOSED_NOT_DONE' => l.update_TASK_CLOSED_NOT_DONE,
              'TASK_COMMENTED' => l.update_TASK_COMMENTED,
              'TASK_EDITED' => l.update_TASK_EDITED,
              'TASK_SUBMITTED' => l.update_TASK_SUBMITTED,
              _ => l.update_OTHER,
            },
            Icons.task_alt,
            item.status == 'TASK_APPROVED'
                ? _green
                : item.status == 'TASK_CHANGES_REQUESTED' ||
                      item.status == 'TASK_CANCELLED' ||
                      item.status == 'TASK_CLOSED_NOT_DONE'
                ? _red
                : _cyan,
          ),
          'MANAGER' => (
            switch (item.status) {
              'LEAVE_REQUESTED' => l.update_LEAVE_REQUESTED,
              'MISSION_REQUESTED' => l.update_MISSION_REQUESTED,
              'ADVANCE_REQUESTED' => l.update_ADVANCE_REQUESTED,
              'OVERTIME_REQUESTED' ||
              'OVERTIME_AWAITING_HR' => l.update_OVERTIME_REQUESTED,
              'SHIFT_SWAP_TO_APPROVE' => l.update_SWAP_REQUESTED,
              'CLOCK_OUT_REQUESTED' => l.update_CLOCK_OUT_REQUESTED,
              'DEVICE_REQUESTED' => l.update_DEVICE_REQUESTED,
              'DEVICE_MISUSE' => l.update_DEVICE_MISUSE,
              'PENALTY_REQUESTED' => l.update_PENALTY_REQUESTED,
              'INVESTIGATION_REFERRED' => l.update_INVESTIGATION_REFERRED,
              'INVESTIGATION_ANSWERED' => l.update_INVESTIGATION_ANSWERED,
              _ => l.update_OTHER,
            },
            item.status == 'DEVICE_MISUSE'
                ? Icons.gpp_maybe_outlined
                : Icons.inbox_outlined,
            item.status == 'DEVICE_MISUSE' ? _red : _amber,
          ),
          _ => (l.update_OTHER, Icons.notifications_none, _slate),
        };
        final screen = item.kind == 'TASK' && item.taskId != null
            ? (item.team
                  ? TeamTaskDetailScreen(taskId: item.taskId!)
                  : TaskDetailScreen(taskId: item.taskId!))
            : item.kind == 'MANAGER'
            ? (item.status.startsWith('INVESTIGATION')
                  ? const TeamInvestigationsScreen()
                  : item.status.startsWith('PENALTY')
                  ? const TeamPenaltiesScreen()
                  : const TeamInboxScreen())
            : null;
        final detail = [
          if ((item.kind == 'ANNOUNCEMENT' || item.kind == 'TASK') &&
              item.body?.isNotEmpty == true)
            item.body!,
          if (item.kind != 'ANNOUNCEMENT' &&
              item.title != null &&
              item.title!.isNotEmpty)
            item.title!,
          if (item.amount != null) formatMoney(l, item.amount!),
          if (item.minutes != null) l.minutesValue(item.minutes!),
          if (item.date != null && item.kind != 'WARNING')
            formatDate(locale, item.date),
        ].join(l.comma);
        return SurfaceCard(
          onTap: screen == null
              ? null
              : () => Navigator.of(
                  context,
                ).push(MaterialPageRoute<void>(builder: (_) => screen)),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(icon, color: readable(context, color), size: 22),
              const SizedBox(width: Gap.m),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: Theme.of(context).textTheme.titleSmall?.copyWith(
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    if (detail.isNotEmpty) ...[
                      const SizedBox(height: 2),
                      Text(
                        detail,
                        style: _muted(context),
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ],
                    const SizedBox(height: 2),
                    Text(
                      formatDateTime(locale, item.at),
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: Theme.of(context).colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}
