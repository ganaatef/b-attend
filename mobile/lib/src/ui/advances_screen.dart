import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../api/saved_answers.dart';
import '../../l10n/app_localizations.dart';
import '../api/models.dart';
import 'app_scope.dart';
import 'fx.dart';
import 'messages.dart';
import 'theme.dart';
import 'widgets.dart';

/// Largest advance the server accepts in one request, whatever the salary
/// (MAX_ADVANCE_AMOUNT in src/lib/hr/salary-advance-rules.ts).
const int maxAdvanceRequest = 1000000;

/// Salary advances (سلفة): the employee's requests and a way to ask for one.
class AdvancesScreen extends StatefulWidget {
  const AdvancesScreen({super.key});

  @override
  State<AdvancesScreen> createState() => _AdvancesScreenState();
}

class _AdvancesScreenState extends State<AdvancesScreen> {
  Future<AdvancesOverview>? _future;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= savedFirst(
      () => AppScope.of(context).api.advances(),
      () => _future,
      (fresh) {
        if (mounted) setState(() => _future = fresh);
      },
    );
  }

  Future<void> _refresh() async {
    final future = AppScope.of(context).api.advances();
    setState(() {
      _future = future;
    });
    try {
      await future;
    } on Object {
      // Shown by the FutureBuilder.
    }
  }

  Future<void> _newAdvance(AdvancesOverview overview) async {
    final created = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) => NewAdvanceScreen(
          maxAmount: overview.maxAmount,
          currency: overview.currency,
        ),
      ),
    );
    if (created == true && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(AppLocalizations.of(context).advanceSubmitted)),
      );
      await _refresh();
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return FutureBuilder<AdvancesOverview>(
      future: _future,
      builder: (context, snapshot) {
        final overview = snapshot.data;
        final canAsk =
            overview != null &&
            overview.canRequest &&
            (overview.maxAmount == null || overview.maxAmount! > 0);
        return Scaffold(
          floatingActionButton: canAsk
              ? FloatingActionButton.extended(
                  key: const Key('advances.new'),
                  // The leave requests tab keeps its own button alive in the
                  // shell's IndexedStack, so the default hero tag would clash.
                  heroTag: 'advances.new',
                  onPressed: () => _newAdvance(overview),
                  icon: const Icon(Icons.add),
                  label: Text(l.newAdvance),
                )
              : null,
          body: RefreshIndicator(
            onRefresh: _refresh,
            child: AsyncBody<AdvancesOverview>(
              snapshot: snapshot,
              onRetry: _refresh,
              errorText: (error) => errorMessage(l, error),
              builder: (overview) => _content(context, overview),
            ),
          ),
        );
      },
    );
  }

  Widget _content(BuildContext context, AdvancesOverview overview) {
    final l = AppLocalizations.of(context);
    return ListView(
      padding: pagePadding(context, bottom: 96),
      children: [
        !overview.canRequest
            ? ErrorBanner(
                key: const Key('advances.unavailable'),
                message: l.errAdvancesUnavailable,
              )
            : _AllowanceCard(overview: overview),
        const SizedBox(height: Gap.xl),
        SectionHeader(l.myAdvances),
        if (overview.advances.isEmpty)
          EmptyState(message: l.noAdvances)
        else
          for (final advance in overview.advances)
            _AdvanceCard(advance: advance),
      ],
    );
  }
}

/// What the employee can ask for now.
class _AllowanceCard extends StatelessWidget {
  const _AllowanceCard({required this.overview});

  final AdvancesOverview overview;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final text = Theme.of(context).textTheme;
    final muted = Theme.of(context).colorScheme.onSurfaceVariant;
    final max = overview.maxAmount;
    return Padding(
      key: const Key('advances.allowance'),
      padding: const EdgeInsets.only(bottom: Gap.l),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (max == null)
            Text(l.advancesNoLimit, style: text.bodyLarge)
          else if (max <= 0)
            Text(l.advancesNoneAvailable, style: text.bodyLarge)
          else ...[
            Text(
              l.advancesAvailableTitle,
              style: text.bodyMedium?.copyWith(color: muted),
            ),
            Text(
              formatMoney(l, max, overview.currency),
              style: text.displaySmall,
            ),
          ],
          if (overview.outstanding > 0)
            Text(
              l.advancesOutstanding(
                formatMoney(l, overview.outstanding, overview.currency),
              ),
              style: text.bodyMedium?.copyWith(color: muted),
            ),
        ],
      ),
    );
  }
}

class _AdvanceCard extends StatelessWidget {
  const _AdvanceCard({required this.advance});

  final SalaryAdvance advance;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    final month = advance.deductMonth;
    final lines = <String>[
      l.advanceRequestedOn(formatDate(locale, advance.createdAt)),
      if (month != null && advance.status == AdvanceStatus.approved)
        l.advanceDeductIn(formatMonth(locale, month)),
      if (month != null && advance.status == AdvanceStatus.deducted)
        l.advanceDeductedIn(formatMonth(locale, month)),
      if (advance.reason?.isNotEmpty ?? false) advance.reason!,
      if (advance.decisionNote?.isNotEmpty ?? false)
        l.advanceDecisionNote(advance.decisionNote!),
    ];
    return SurfaceCard(
      key: Key('advance.${advance.id}'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  formatMoney(l, advance.amount, advance.currency),
                  style: theme.textTheme.titleLarge,
                ),
              ),
              const SizedBox(width: 8),
              _StatusChip(status: advance.status),
            ],
          ),
          const SizedBox(height: Gap.xs),
          for (final line in lines)
            Padding(
              padding: const EdgeInsets.only(top: Gap.xs),
              child: Text(
                line,
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _StatusChip extends StatelessWidget {
  const _StatusChip({required this.status});

  final String status;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final color = switch (status) {
      AdvanceStatus.approved => approvedColor(context),
      AdvanceStatus.deducted => scheme.primary,
      AdvanceStatus.rejected => scheme.error,
      AdvanceStatus.cancelled => scheme.outline,
      _ => pendingColor(context),
    };
    return StatusChip(
      label: advanceStatusLabel(AppLocalizations.of(context), status),
      color: color,
    );
  }
}

class NewAdvanceScreen extends StatefulWidget {
  const NewAdvanceScreen({super.key, this.maxAmount, this.currency = 'EGP'});

  /// Most the employee can ask for now; null when no salary limit applies.
  final int? maxAmount;
  final String currency;

  @override
  State<NewAdvanceScreen> createState() => _NewAdvanceScreenState();
}

class _NewAdvanceScreenState extends State<NewAdvanceScreen> {
  final _formKey = GlobalKey<FormState>();
  final _amount = TextEditingController();
  final _reason = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _amount.dispose();
    _reason.dispose();
    super.dispose();
  }

  String? _validateAmount(AppLocalizations l, String? text) {
    if (text == null || text.trim().isEmpty) return l.fieldRequired;
    final amount = parseWholeAmount(text);
    if (amount == null || amount <= 0) return l.errAdvanceAmountInvalid;
    final max = widget.maxAmount;
    if (max != null && amount > max) {
      return max <= 0
          ? l.advancesNoneAvailable
          : l.errAdvanceAboveLimit(formatMoney(l, max, widget.currency));
    }
    if (amount > maxAdvanceRequest) return l.errAdvanceAmountTooLarge;
    return null;
  }

  Future<void> _submit() async {
    final l = AppLocalizations.of(context);
    if (_busy || !(_formKey.currentState?.validate() ?? false)) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await AppScope.of(context).api.requestAdvance(
        amount: parseWholeAmount(_amount.text)!,
        reason: _reason.text,
      );
      if (mounted) Navigator.of(context).pop(true);
    } on Object catch (error) {
      if (mounted) setState(() => _error = errorMessage(l, error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final max = widget.maxAmount;
    return Scaffold(
      appBar: AppBar(title: Text(l.newAdvance)),
      body: SafeArea(
        child: Form(
          key: _formKey,
          child: ListView(
            padding: pagePadding(context, top: Gap.xl),
            children: [
              TextFormField(
                key: const Key('advance.amount'),
                controller: _amount,
                autofocus: true,
                keyboardType: TextInputType.number,
                textInputAction: TextInputAction.next,
                inputFormatters: [
                  FilteringTextInputFormatter.allow(RegExp('[0-9٠-٩۰-۹,٬ ]')),
                  LengthLimitingTextInputFormatter(12),
                ],
                decoration: InputDecoration(
                  labelText: l.advanceAmount,
                  suffixText: widget.currency == 'EGP'
                      ? l.currencyEgp
                      : widget.currency,
                  helperText: max != null && max > 0
                      ? l.advanceMaxHint(formatMoney(l, max, widget.currency))
                      : l.advanceAmountHelper,
                ),
                validator: (text) => _validateAmount(l, text),
              ),
              const SizedBox(height: 16),
              TextFormField(
                key: const Key('advance.reason'),
                controller: _reason,
                maxLength: 500,
                maxLines: 3,
                decoration: InputDecoration(labelText: l.advanceReason),
              ),
              if (_error != null) ...[
                const SizedBox(height: 8),
                ErrorBanner(message: _error!),
              ],
              const SizedBox(height: 16),
              BigButton(
                key: const Key('advance.submit'),
                label: l.submit,
                icon: Icons.send,
                busy: _busy,
                onPressed: _submit,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
