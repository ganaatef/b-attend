import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import '../api/models.dart';
import 'app_scope.dart';
import 'messages.dart';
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
    _future ??= AppScope.of(context).api.advances();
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
    final theme = Theme.of(context);
    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 16, 20, 96),
      children: [
        if (!overview.canRequest)
          ErrorBanner(
            key: const Key('advances.unavailable'),
            message: l.errAdvancesUnavailable,
          )
        else
          _AllowanceCard(overview: overview),
        const SizedBox(height: 20),
        Text(l.myAdvances, style: theme.textTheme.titleMedium),
        const SizedBox(height: 8),
        if (overview.advances.isEmpty)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 16),
            child: Text(l.noAdvances),
          )
        else
          for (final advance in overview.advances)
            _AdvanceCard(advance: advance),
      ],
    );
  }
}

class _AllowanceCard extends StatelessWidget {
  const _AllowanceCard({required this.overview});

  final AdvancesOverview overview;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final max = overview.maxAmount;
    return Card(
      key: const Key('advances.allowance'),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (max == null)
              Text(l.advancesNoLimit, style: theme.textTheme.bodyLarge)
            else if (max <= 0)
              Text(l.advancesNoneAvailable, style: theme.textTheme.bodyLarge)
            else ...[
              Text(l.advancesAvailableTitle, style: theme.textTheme.titleSmall),
              const SizedBox(height: 4),
              Text(
                formatMoney(l, max, overview.currency),
                style: theme.textTheme.headlineSmall,
              ),
            ],
            if (overview.outstanding > 0) ...[
              const SizedBox(height: 8),
              Text(
                l.advancesOutstanding(
                  formatMoney(l, overview.outstanding, overview.currency),
                ),
              ),
            ],
          ],
        ),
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
    return Card(
      key: Key('advance.${advance.id}'),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    formatMoney(l, advance.amount, advance.currency),
                    style: theme.textTheme.titleMedium,
                  ),
                ),
                const SizedBox(width: 8),
                _StatusChip(status: advance.status),
              ],
            ),
            for (final line in lines)
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text(line, style: theme.textTheme.bodyMedium),
              ),
          ],
        ),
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
    final dark = Theme.of(context).brightness == Brightness.dark;
    final color = switch (status) {
      AdvanceStatus.approved =>
        dark ? Colors.green.shade300 : Colors.green.shade700,
      AdvanceStatus.deducted => scheme.primary,
      AdvanceStatus.rejected => scheme.error,
      AdvanceStatus.cancelled => scheme.outline,
      _ => dark ? Colors.amber.shade300 : Colors.amber.shade800,
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: color.withValues(alpha: 0.5)),
      ),
      child: Text(
        advanceStatusLabel(AppLocalizations.of(context), status),
        style: TextStyle(color: color, fontWeight: FontWeight.w600),
      ),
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
            padding: const EdgeInsets.all(20),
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
