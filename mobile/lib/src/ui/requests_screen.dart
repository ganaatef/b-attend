import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import '../api/models.dart';
import 'app_scope.dart';
import 'messages.dart';
import 'widgets.dart';

class RequestsScreen extends StatefulWidget {
  const RequestsScreen({super.key});

  @override
  State<RequestsScreen> createState() => _RequestsScreenState();
}

class _RequestsScreenState extends State<RequestsScreen> {
  Future<RequestsOverview>? _future;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= AppScope.of(context).api.requests();
  }

  Future<void> _refresh() async {
    final future = AppScope.of(context).api.requests();
    setState(() => _future = future);
    try {
      await future;
    } on Object {
      // Shown by the FutureBuilder.
    }
  }

  Future<void> _newRequest(RequestsOverview overview) async {
    final created = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) => NewLeaveRequestScreen(leaveTypes: overview.leaveTypes),
      ),
    );
    if (created == true && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(AppLocalizations.of(context).requestSubmitted)),
      );
      await _refresh();
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    final theme = Theme.of(context);
    final arabic = Localizations.localeOf(context).languageCode == 'ar';
    return FutureBuilder<RequestsOverview>(
      future: _future,
      builder: (context, snapshot) => Scaffold(
        floatingActionButton: snapshot.hasData
            ? FloatingActionButton.extended(
                key: const Key('requests.new'),
                onPressed: () => _newRequest(snapshot.data!),
                icon: const Icon(Icons.add),
                label: Text(l.newLeaveRequest),
              )
            : null,
        body: RefreshIndicator(
          onRefresh: _refresh,
          child: AsyncBody<RequestsOverview>(
            snapshot: snapshot,
            onRetry: _refresh,
            errorText: (error) => errorMessage(l, error),
            builder: (overview) => ListView(
              padding: const EdgeInsets.fromLTRB(20, 16, 20, 96),
              children: [
                if (overview.balances.isNotEmpty) ...[
                  Text(l.balancesTitle, style: theme.textTheme.titleMedium),
                  const SizedBox(height: 8),
                  for (final balance in overview.balances)
                    Card(
                      child: ListTile(
                        title: Text(
                          balance.leaveType.displayName(arabic: arabic),
                        ),
                        subtitle: Text(
                          l.balanceRemaining(
                            formatDays(balance.remaining),
                            formatDays(balance.total),
                          ),
                        ),
                        trailing: Text(
                          formatDays(balance.remaining),
                          style: theme.textTheme.headlineSmall,
                        ),
                      ),
                    ),
                  const SizedBox(height: 20),
                ],
                Text(l.myRequests, style: theme.textTheme.titleMedium),
                const SizedBox(height: 8),
                if (overview.requests.isEmpty)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 16),
                    child: Text(l.noRequests),
                  )
                else
                  for (final request in overview.requests)
                    Card(
                      child: ListTile(
                        minVerticalPadding: 12,
                        title: Text(
                          request.leaveType.displayName(arabic: arabic),
                        ),
                        subtitle: Text(
                          '${formatDate(locale, request.startDate)} → '
                          '${formatDate(locale, request.endDate)}\n'
                          '${l.daysCount(request.daysCount)}',
                        ),
                        isThreeLine: true,
                        trailing: Text(
                          leaveStatusLabel(l, request.status),
                          style: TextStyle(
                            fontWeight: FontWeight.w600,
                            color: _statusColor(context, request.status),
                          ),
                        ),
                      ),
                    ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Color _statusColor(BuildContext context, String status) => switch (status) {
    'APPROVED' => Colors.green.shade700,
    'REJECTED' => Theme.of(context).colorScheme.error,
    'CANCELLED' => Theme.of(context).colorScheme.outline,
    _ => Colors.amber.shade800,
  };
}

class NewLeaveRequestScreen extends StatefulWidget {
  const NewLeaveRequestScreen({super.key, required this.leaveTypes});

  final List<LeaveType> leaveTypes;

  @override
  State<NewLeaveRequestScreen> createState() => _NewLeaveRequestScreenState();
}

class _NewLeaveRequestScreenState extends State<NewLeaveRequestScreen> {
  final _formKey = GlobalKey<FormState>();
  final _reason = TextEditingController();
  String? _leaveTypeId;
  DateTimeRange? _dates;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  Future<void> _pickDates() async {
    final now = DateUtils.dateOnly(DateTime.now());
    final picked = await showDateRangePicker(
      context: context,
      firstDate: now.subtract(const Duration(days: 60)),
      lastDate: now.add(const Duration(days: 365)),
      initialDateRange: _dates,
    );
    if (picked != null) setState(() => _dates = picked);
  }

  Future<void> _submit() async {
    final l = AppLocalizations.of(context);
    if (_busy || !(_formKey.currentState?.validate() ?? false)) return;
    if (_dates == null) {
      setState(() => _error = l.pickDates);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await AppScope.of(context).api.createLeaveRequest(
        leaveTypeId: _leaveTypeId!,
        startDate: _dates!.start,
        endDate: _dates!.end,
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
    final locale = Localizations.localeOf(context).toLanguageTag();
    final dates = _dates;
    final arabic = Localizations.localeOf(context).languageCode == 'ar';
    return Scaffold(
      appBar: AppBar(title: Text(l.newLeaveRequest)),
      body: SafeArea(
        child: widget.leaveTypes.isEmpty
            ? Padding(
                padding: const EdgeInsets.all(24),
                child: Text(l.noLeaveTypes),
              )
            : Form(
                key: _formKey,
                child: ListView(
                  padding: const EdgeInsets.all(20),
                  children: [
                    DropdownButtonFormField<String>(
                      key: const Key('leave.type'),
                      initialValue: _leaveTypeId,
                      isExpanded: true,
                      decoration: InputDecoration(labelText: l.leaveType),
                      items: [
                        for (final type in widget.leaveTypes)
                          DropdownMenuItem(
                            value: type.id,
                            child: Text(type.displayName(arabic: arabic)),
                          ),
                      ],
                      onChanged: (value) =>
                          setState(() => _leaveTypeId = value),
                      validator: (value) =>
                          value == null ? l.fieldRequired : null,
                    ),
                    const SizedBox(height: 16),
                    OutlinedButton.icon(
                      key: const Key('leave.dates'),
                      style: OutlinedButton.styleFrom(
                        minimumSize: const Size.fromHeight(56),
                      ),
                      onPressed: _pickDates,
                      icon: const Icon(Icons.date_range),
                      label: Text(
                        dates == null
                            ? l.pickDates
                            : '${formatDate(locale, dates.start)} → '
                                  '${formatDate(locale, dates.end)} · '
                                  '${l.daysCount(dates.duration.inDays + 1)}',
                      ),
                    ),
                    const SizedBox(height: 16),
                    TextFormField(
                      key: const Key('leave.reason'),
                      controller: _reason,
                      maxLength: 500,
                      maxLines: 3,
                      decoration: InputDecoration(labelText: l.leaveReason),
                    ),
                    if (_error != null) ...[
                      const SizedBox(height: 8),
                      ErrorBanner(message: _error!),
                    ],
                    const SizedBox(height: 16),
                    BigButton(
                      key: const Key('leave.submit'),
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
