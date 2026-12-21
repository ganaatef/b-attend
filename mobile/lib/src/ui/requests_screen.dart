import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import '../api/models.dart';
import 'app_scope.dart';
import 'document_picker.dart';
import 'fx.dart';
import 'messages.dart';
import 'theme.dart';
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
              padding: pagePadding(context, bottom: 96),
              children: [
                if (overview.balances.isNotEmpty) ...[
                  SectionHeader(
                    l.balancesTitle,
                    icon: Icons.beach_access_outlined,
                  ),
                  for (final (index, balance) in overview.balances.indexed)
                    FadeSlideIn(
                      index: index,
                      child: _BalanceCard(balance: balance, arabic: arabic),
                    ),
                  const SizedBox(height: Gap.m),
                ],
                SectionHeader(l.myRequests, icon: Icons.event_note_outlined),
                if (overview.requests.isEmpty)
                  EmptyState(
                    icon: Icons.event_available_outlined,
                    message: l.noRequests,
                  )
                else
                  for (final (index, request) in overview.requests.indexed)
                    FadeSlideIn(
                      index: index + overview.balances.length,
                      child: SurfaceCard(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Expanded(
                                  child: Text(
                                    request.leaveType.displayName(
                                      arabic: arabic,
                                    ),
                                    style: theme.textTheme.titleMedium,
                                  ),
                                ),
                                const SizedBox(width: Gap.s),
                                StatusChip(
                                  label: leaveStatusLabel(l, request.status),
                                  color: _statusColor(context, request.status),
                                ),
                              ],
                            ),
                            const SizedBox(height: Gap.s),
                            _IconLine(
                              icon: Icons.date_range_outlined,
                              text:
                                  '${formatDate(locale, request.startDate)} → '
                                  '${formatDate(locale, request.endDate)}',
                            ),
                            const SizedBox(height: Gap.xs),
                            _IconLine(
                              icon: Icons.timelapse_outlined,
                              text: l.daysCount(request.daysCount),
                            ),
                            if (request.hasDocument) ...[
                              const SizedBox(height: Gap.xs),
                              _IconLine(
                                icon: Icons.attach_file,
                                text: l.docAttached,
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
    );
  }

  Color _statusColor(BuildContext context, String status) => switch (status) {
    'APPROVED' => approvedColor(context),
    'REJECTED' => Theme.of(context).colorScheme.error,
    'CANCELLED' => Theme.of(context).colorScheme.outline,
    _ => pendingColor(context),
  };
}

/// A leave balance: remaining days, big, with a bar of what is left.
class _BalanceCard extends StatelessWidget {
  const _BalanceCard({required this.balance, required this.arabic});

  final LeaveBalance balance;
  final bool arabic;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final fraction = balance.total <= 0
        ? 0.0
        : (balance.remaining / balance.total).clamp(0.0, 1.0);
    return SurfaceCard(
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  balance.leaveType.displayName(arabic: arabic),
                  style: theme.textTheme.titleMedium,
                ),
                const SizedBox(height: 2),
                Text(
                  l.balanceRemaining(
                    formatDays(balance.remaining),
                    formatDays(balance.total),
                  ),
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: scheme.onSurfaceVariant,
                  ),
                ),
                const SizedBox(height: Gap.s + 2),
                ExcludeSemantics(
                  child: ClipRRect(
                    borderRadius: BorderRadius.circular(99),
                    child: LinearProgressIndicator(
                      value: fraction,
                      minHeight: 6,
                      backgroundColor: scheme.primary.withValues(alpha: 0.12),
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: Gap.l),
          ExcludeSemantics(
            child: Container(
              width: 60,
              height: 60,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: BrandTheme.primaryGradient,
                boxShadow: [
                  BoxShadow(
                    color: BrandColors.glowBlue.withValues(alpha: 0.35),
                    blurRadius: 16,
                    spreadRadius: -4,
                    offset: const Offset(0, 6),
                  ),
                ],
              ),
              child: FittedBox(
                child: Padding(
                  padding: const EdgeInsets.all(8),
                  child: Text(
                    formatDays(balance.remaining),
                    style: theme.textTheme.titleLarge?.copyWith(
                      color: Colors.white,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// A small muted icon before a line of text.
class _IconLine extends StatelessWidget {
  const _IconLine({required this.icon, required this.text});

  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final muted = theme.colorScheme.onSurfaceVariant;
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.only(top: 2),
          child: Icon(icon, size: 16, color: muted),
        ),
        const SizedBox(width: 6),
        Expanded(
          child: Text(
            text,
            style: theme.textTheme.bodyMedium?.copyWith(color: muted),
          ),
        ),
      ],
    );
  }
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
  PickedDocument? _document;
  bool _busy = false;
  String? _error;

  bool get _needsDocument =>
      widget.leaveTypes
          .where((type) => type.id == _leaveTypeId)
          .firstOrNull
          ?.requiresDocument ??
      false;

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
    if (_needsDocument && _document == null) {
      setState(() => _error = l.docMustAttach);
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
        document: _document,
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
                  padding: pagePadding(context, top: Gap.xl),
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
                    if (_leaveTypeId != null) ...[
                      const SizedBox(height: 8),
                      DocumentPickerCard(
                        key: const Key('leave.document'),
                        required: _needsDocument,
                        value: _document,
                        onChanged: (doc) => setState(() {
                          _document = doc;
                          _error = null;
                        }),
                        onError: (message) => setState(() => _error = message),
                      ),
                    ],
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
