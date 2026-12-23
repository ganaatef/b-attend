import 'package:flutter/services.dart';
import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

import '../api/saved_answers.dart';
import '../../l10n/app_localizations.dart';
import 'app_scope.dart';
import 'messages.dart';
import 'fx.dart';
import 'theme.dart';
import 'widgets.dart';

typedef _Json = Map<String, dynamic>;

List<_Json> _rows(Object? value) =>
    value is List ? value.whereType<_Json>().toList() : const [];
int _n(Object? value) => value is num ? value.toInt() : 0;

String _month(BuildContext context, Object? ym) {
  final date = DateTime.tryParse('$ym-01');
  return date == null
      ? ''
      : DateFormat.yMMMM(
          Localizations.localeOf(context).toLanguageTag(),
        ).format(date);
}

String _status(AppLocalizations l, Object? status) => switch (status) {
  'REVIEW' => l.payrollStatusReview,
  'APPROVED' => l.payrollStatusApproved,
  'LOCKED' => l.payrollStatusLocked,
  'CANCELLED' => l.payrollStatusCancelled,
  _ => l.payrollStatusDraft,
};

/// The company's payroll months, for owners, HR and accountants. View only.
class PayrollRunsScreen extends StatefulWidget {
  const PayrollRunsScreen({super.key});

  @override
  State<PayrollRunsScreen> createState() => _PayrollRunsScreenState();
}

class _PayrollRunsScreenState extends State<PayrollRunsScreen> {
  Future<_Json>? _future;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= savedFirst(() => _load(), () => _future, (fresh) {
      if (mounted) setState(() => _future = fresh);
    });
  }

  Future<_Json> _load() =>
      AppScope.of(context).api.client.get('/api/mobile/manager/payroll');

  Future<void> _reload() async {
    final next = _load();
    setState(() => _future = next);
    await next;
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(l.payrollTitle)),
      body: FutureBuilder<_Json>(
        future: _future,
        builder: (context, snapshot) => RefreshIndicator(
          onRefresh: _reload,
          child: AsyncBody<_Json>(
            snapshot: snapshot,
            onRetry: _reload,
            errorText: (e) => errorMessage(l, e),
            builder: (data) {
              final runs = _rows(data['runs']);
              return ListView(
                padding: pagePadding(context, top: Gap.m),
                children: [
                  Text(
                    runs.isEmpty ? l.payrollEmpty : l.payrollReadOnly,
                    style: theme.textTheme.bodyMedium,
                  ),
                  const SizedBox(height: Gap.m),
                  for (final run in runs)
                    SurfaceCard(
                      onTap: () => Navigator.of(context).push(
                        MaterialPageRoute<void>(
                          builder: (_) => PayrollRunScreen(
                            id: run['id'] as String,
                            title: _month(context, run['month']),
                          ),
                        ),
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  _month(context, run['month']),
                                  style: theme.textTheme.titleMedium,
                                ),
                                Text(
                                  '${_status(l, run['status'])}، ${l.payrollEmployees(_n(run['employees']))}',
                                  style: theme.textTheme.bodyMedium,
                                ),
                              ],
                            ),
                          ),
                          Text(
                            formatMoney(l, _n(run['net'])),
                            style: theme.textTheme.titleMedium,
                          ),
                          const Icon(Icons.chevron_right, size: 20),
                        ],
                      ),
                    ),
                ],
              );
            },
          ),
        ),
      ),
    );
  }
}

/// One month: the total, then what each employee gets.
class PayrollRunScreen extends StatefulWidget {
  const PayrollRunScreen({super.key, required this.id, required this.title});

  final String id;
  final String title;

  @override
  State<PayrollRunScreen> createState() => _PayrollRunScreenState();
}

class _PayrollRunScreenState extends State<PayrollRunScreen> {
  Future<_Json>? _future;
  String _query = '';

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= savedFirst(() => _load(), () => _future, (fresh) {
      if (mounted) setState(() => _future = fresh);
    });
  }

  Future<_Json> _load() => AppScope.of(
    context,
  ).api.client.get('/api/mobile/manager/payroll', query: {'id': widget.id});

  Future<void> _reload() async {
    final next = _load();
    setState(() => _future = next);
    await next;
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final arabic = l.localeName.startsWith('ar');
    return Scaffold(
      appBar: AppBar(title: Text(widget.title)),
      body: FutureBuilder<_Json>(
        future: _future,
        builder: (context, snapshot) => RefreshIndicator(
          onRefresh: _reload,
          child: AsyncBody<_Json>(
            snapshot: snapshot,
            onRetry: _reload,
            errorText: (e) => errorMessage(l, e),
            builder: (data) {
              final run = data['run'] as _Json? ?? const {};
              final all = _rows(data['lines']);
              final lines = _query.isEmpty
                  ? all
                  : all
                        .where(
                          (e) =>
                              '${e['name']} ${e['arabicName'] ?? ''} ${e['code']}'
                                  .toLowerCase()
                                  .contains(_query),
                        )
                        .toList();
              return ListView.builder(
                padding: pagePadding(context, top: Gap.m),
                itemCount: lines.length + 1,
                itemBuilder: (context, i) {
                  if (i == 0) {
                    return Padding(
                      padding: const EdgeInsets.only(bottom: Gap.m),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            formatMoney(l, _n(run['net'])),
                            style: theme.textTheme.headlineMedium,
                          ),
                          Text(
                            '${_status(l, run['status'])}، ${l.payrollEmployees(_n(run['employees']))}',
                            style: theme.textTheme.bodyMedium,
                          ),
                          if (all.length > 10) ...[
                            const SizedBox(height: Gap.m),
                            TextField(
                              key: const Key('payroll.search'),
                              inputFormatters: [
                                LengthLimitingTextInputFormatter(60),
                              ],
                              decoration: InputDecoration(
                                labelText: l.payrollSearch,
                                prefixIcon: const Icon(Icons.search),
                              ),
                              onChanged: (value) => setState(
                                () => _query = value.trim().toLowerCase(),
                              ),
                            ),
                          ],
                        ],
                      ),
                    );
                  }
                  final line = lines[i - 1];
                  return SurfaceCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Text(
                                (arabic
                                        ? line['arabicName'] as String?
                                        : null) ??
                                    '${line['name']}',
                                style: theme.textTheme.titleMedium,
                              ),
                            ),
                            Text(
                              formatMoney(l, _n(line['net'])),
                              style: theme.textTheme.titleMedium,
                            ),
                          ],
                        ),
                        const SizedBox(height: Gap.xs),
                        Wrap(
                          spacing: Gap.l,
                          children: [
                            for (final (label, key) in [
                              (l.payrollBase, 'base'),
                              (l.payrollAdditions, 'additions'),
                              (l.payrollDeductions, 'deductions'),
                            ])
                              if (key == 'base' || _n(line[key]) != 0)
                                Text(
                                  '$label ${formatMoney(l, _n(line[key]))}',
                                  style: theme.textTheme.bodySmall,
                                ),
                          ],
                        ),
                      ],
                    ),
                  );
                },
              );
            },
          ),
        ),
      ),
    );
  }
}
