import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import '../api/staff_extras.dart';
import 'app_scope.dart';
import 'fx.dart';
import 'manager_screens.dart';
import 'messages.dart';
import 'month_tracker.dart';
import 'theme.dart';
import 'widgets.dart';

String _monthKey(DateTime m) =>
    '${m.year.toString().padLeft(4, '0')}-${m.month.toString().padLeft(2, '0')}';

/// Month closing: team members with open items this month, like Bluworks.
class ClosingScreen extends StatefulWidget {
  const ClosingScreen({super.key});

  @override
  State<ClosingScreen> createState() => _ClosingScreenState();
}

class _ClosingScreenState extends State<ClosingScreen> {
  /// Null until the server says which payroll month is running.
  DateTime? _month;
  DateTime? _current;
  String? _branchId;
  String _query = '';
  Future<ClosingOverview>? _future;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= _load();
  }

  Future<ClosingOverview> _load() async {
    final month = _month;
    final data = await AppScope.of(context).api.closing(
      month: month == null ? null : _monthKey(month),
      branchId: _branchId,
    );
    _month ??= DateTime.tryParse('${data.month}-01');
    _current ??= DateTime.tryParse('${data.current ?? data.month}-01');
    return data;
  }

  Future<void> _refresh() async {
    final next = _load();
    setState(() => _future = next);
    await next;
  }

  void _shiftMonth(int delta) {
    final month = _month;
    if (month == null) return;
    _month = DateTime(month.year, month.month + delta);
    _refresh();
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final arabic = Localizations.localeOf(context).languageCode == 'ar';
    return Scaffold(
      appBar: AppBar(title: Text(l.closingTitle)),
      body: FutureBuilder<ClosingOverview>(
        future: _future,
        builder: (context, snapshot) => RefreshIndicator(
          onRefresh: _refresh,
          child: AsyncBody<ClosingOverview>(
            snapshot: snapshot,
            onRetry: _refresh,
            errorText: (e) => errorMessage(l, e),
            builder: (data) {
              final month = _month ?? DateTime.now();
              final q = _query.trim().toLowerCase();
              final rows = data.employees
                  .where(
                    (r) =>
                        q.isEmpty ||
                        r.name.toLowerCase().contains(q) ||
                        (r.arabicName ?? '').contains(q) ||
                        r.code.toLowerCase().contains(q),
                  )
                  .toList();
              return ListView(
                padding: pagePadding(context),
                children: [
                  Row(
                    children: [
                      IconButton(
                        key: const Key('closing.prev'),
                        onPressed: () => _shiftMonth(-1),
                        icon: const Icon(Icons.chevron_left),
                      ),
                      Expanded(
                        child: Column(
                          children: [
                            Text(
                              MaterialLocalizations.of(
                                context,
                              ).formatMonthYear(month),
                              style: Theme.of(context).textTheme.titleMedium,
                            ),
                            if (data.from != null && data.to != null)
                              Text(
                                l.periodRange(
                                  periodDay(context, data.from!),
                                  periodDay(context, data.to!),
                                ),
                                style: Theme.of(context).textTheme.bodySmall,
                              ),
                          ],
                        ),
                      ),
                      IconButton(
                        key: const Key('closing.next'),
                        onPressed: month.isBefore(_current ?? month)
                            ? () => _shiftMonth(1)
                            : null,
                        icon: const Icon(Icons.chevron_right),
                      ),
                    ],
                  ),
                  TextField(
                    key: const Key('closing.search'),
                    decoration: InputDecoration(
                      prefixIcon: const Icon(Icons.search),
                      hintText: l.closingSearch,
                    ),
                    onChanged: (v) => setState(() => _query = v),
                  ),
                  const SizedBox(height: Gap.s),
                  if (data.branches.length > 1)
                    DropdownButtonFormField<String?>(
                      key: const Key('closing.branch'),
                      initialValue: _branchId,
                      isExpanded: true,
                      items: [
                        DropdownMenuItem(
                          value: null,
                          child: Text(l.closingAllBranches),
                        ),
                        for (final b in data.branches)
                          DropdownMenuItem(value: b.id, child: Text(b.name)),
                      ],
                      onChanged: (v) {
                        _branchId = v;
                        _refresh();
                      },
                    ),
                  const SizedBox(height: Gap.s),
                  Text(
                    l.closingCount(rows.length),
                    style: TextStyle(
                      color: Theme.of(context).colorScheme.onSurfaceVariant,
                    ),
                  ),
                  const SizedBox(height: Gap.s),
                  if (rows.isEmpty)
                    EmptyState(icon: Icons.task_alt, message: l.closingEmpty),
                  for (final row in rows)
                    Padding(
                      padding: const EdgeInsets.only(bottom: Gap.s),
                      child: SurfaceCard(
                        key: Key('closing.${row.id}'),
                        onTap: () async {
                          await Navigator.of(context).push(
                            MaterialPageRoute<void>(
                              builder: (_) => ClosingEmployeeScreen(
                                row: row,
                                month: _monthKey(month),
                              ),
                            ),
                          );
                          await _refresh();
                        },
                        child: Row(
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    row.display(arabic),
                                    style: Theme.of(context)
                                        .textTheme
                                        .titleMedium
                                        ?.copyWith(fontWeight: FontWeight.w800),
                                  ),
                                  Text(
                                    [
                                      '#${row.code}',
                                      row.jobTitle,
                                      row.branch,
                                    ].whereType<String>().join(' · '),
                                    style: TextStyle(
                                      color: Theme.of(
                                        context,
                                      ).colorScheme.onSurfaceVariant,
                                    ),
                                  ),
                                  const SizedBox(height: Gap.xs),
                                  Wrap(
                                    spacing: Gap.xs,
                                    runSpacing: Gap.xs,
                                    children: [
                                      if (row.absent > 0)
                                        StatusChip(
                                          label: l.closingAbsent(row.absent),
                                          color: Theme.of(
                                            context,
                                          ).colorScheme.error,
                                        ),
                                      if (row.missingOut > 0)
                                        StatusChip(
                                          label: l.closingMissingOut(
                                            row.missingOut,
                                          ),
                                          color: Theme.of(
                                            context,
                                          ).colorScheme.error,
                                        ),
                                      if (row.pending > 0)
                                        StatusChip(
                                          label: l.closingPending(row.pending),
                                          color: pendingColor(context),
                                        ),
                                    ],
                                  ),
                                ],
                              ),
                            ),
                            const Icon(Icons.chevron_right),
                          ],
                        ),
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

/// One team member: settle absent days, decide waiting requests.
class ClosingEmployeeScreen extends StatefulWidget {
  const ClosingEmployeeScreen({
    super.key,
    required this.row,
    required this.month,
  });

  final ClosingRow row;
  final String month;

  @override
  State<ClosingEmployeeScreen> createState() => _ClosingEmployeeScreenState();
}

class _ClosingEmployeeScreenState extends State<ClosingEmployeeScreen> {
  Future<ClosingDetail>? _future;
  final Set<String> _selected = {};
  bool _busy = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= _load();
  }

  Future<ClosingDetail> _load() =>
      AppScope.of(context).api.closingDetail(widget.row.id, widget.month);

  Future<void> _refresh() async {
    final next = _load();
    setState(() {
      _future = next;
      _selected.clear();
    });
    await next;
  }

  Future<void> _settle(ClosingDetail data, {required bool asLeave}) async {
    final l = AppLocalizations.of(context);
    final api = AppScope.of(context).api;
    final messenger = ScaffoldMessenger.of(context);
    String? leaveTypeId;
    if (asLeave) {
      final arabic = Localizations.localeOf(context).languageCode == 'ar';
      leaveTypeId = await showModalBottomSheet<String>(
        context: context,
        builder: (context) => SafeArea(
          child: ListView(
            shrinkWrap: true,
            children: [
              ListTile(
                title: Text(
                  l.closingPickLeaveType,
                  style: Theme.of(context).textTheme.titleMedium,
                ),
              ),
              for (final t in data.leaveTypes)
                ListTile(
                  title: Text(arabic ? (t.nameAr ?? t.name) : t.name),
                  onTap: () => Navigator.pop(context, t.id),
                ),
            ],
          ),
        ),
      );
      if (leaveTypeId == null) return;
    }
    setState(() => _busy = true);
    try {
      final result = await api.settleAbsences(
        widget.row.id,
        _selected.toList()..sort(),
        leaveTypeId: leaveTypeId,
      );
      messenger.showSnackBar(
        SnackBar(
          content: Text(
            result.failed > 0
                ? '${l.closingSettled(result.ok)} · ${l.closingSomeFailed(result.failed)}'
                : l.closingSettled(result.ok),
          ),
        ),
      );
      await _refresh();
    } on Object catch (error) {
      messenger.showSnackBar(SnackBar(content: Text(errorMessage(l, error))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    final arabic = Localizations.localeOf(context).languageCode == 'ar';
    return FutureBuilder<ClosingDetail>(
      future: _future,
      builder: (context, snapshot) {
        final data = snapshot.data;
        return DefaultTabController(
          length: 2,
          child: Scaffold(
            appBar: AppBar(
              title: Text(widget.row.display(arabic)),
              bottom: TabBar(
                tabs: [
                  Tab(text: l.closingTabAbsent(data?.absentDays.length ?? 0)),
                  Tab(
                    text: l.closingTabRequests(
                      (data?.requests.length ?? 0) +
                          (data?.missingOut
                                  .where((m) => !m.pendingFix)
                                  .length ??
                              0),
                    ),
                  ),
                ],
              ),
            ),
            body: data == null
                ? AsyncBody<ClosingDetail>(
                    snapshot: snapshot,
                    onRetry: _refresh,
                    errorText: (e) => errorMessage(l, e),
                    builder: (_) => const SizedBox.shrink(),
                  )
                : TabBarView(
                    children: [
                      _absences(context, l, locale, data),
                      _requests(context, l, locale, data),
                    ],
                  ),
          ),
        );
      },
    );
  }

  Widget _absences(
    BuildContext context,
    AppLocalizations l,
    String locale,
    ClosingDetail data,
  ) {
    if (data.absentDays.isEmpty) {
      return Center(
        child: EmptyState(icon: Icons.task_alt, message: l.closingNoAbsences),
      );
    }
    final all = _selected.length == data.absentDays.length;
    return Column(
      children: [
        Expanded(
          child: RefreshIndicator(
            onRefresh: _refresh,
            child: ListView(
              padding: pagePadding(context),
              children: [
                Align(
                  alignment: AlignmentDirectional.centerStart,
                  child: TextButton(
                    key: const Key('closing.selectAll'),
                    onPressed: () => setState(() {
                      if (all) {
                        _selected.clear();
                      } else {
                        _selected.addAll(data.absentDays);
                      }
                    }),
                    child: Text(l.closingSelectAll),
                  ),
                ),
                for (final ymd in data.absentDays)
                  CheckboxListTile(
                    key: Key('closing.day.$ymd'),
                    value: _selected.contains(ymd),
                    onChanged: (v) => setState(() {
                      if (v == true) {
                        _selected.add(ymd);
                      } else {
                        _selected.remove(ymd);
                      }
                    }),
                    title: Text(formatDate(locale, DateTime.tryParse(ymd))),
                    controlAffinity: ListTileControlAffinity.leading,
                  ),
                const SizedBox(height: Gap.s),
                Text(
                  l.closingAbsentNote,
                  style: TextStyle(
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
                ),
              ],
            ),
          ),
        ),
        if (_selected.isNotEmpty)
          SafeArea(
            child: Padding(
              padding: const EdgeInsets.all(Gap.m),
              child: Row(
                children: [
                  if (data.canConvertToLeave && data.leaveTypes.isNotEmpty)
                    Expanded(
                      child: FilledButton(
                        key: const Key('closing.toLeave'),
                        onPressed: _busy
                            ? null
                            : () => _settle(data, asLeave: true),
                        child: Text(l.closingToLeave),
                      ),
                    ),
                  if (data.canConvertToLeave && data.canMarkDayOff)
                    const SizedBox(width: Gap.s),
                  if (data.canMarkDayOff)
                    Expanded(
                      child: OutlinedButton(
                        key: const Key('closing.toDayOff'),
                        onPressed: _busy
                            ? null
                            : () => _settle(data, asLeave: false),
                        child: Text(l.closingToDayOff),
                      ),
                    ),
                ],
              ),
            ),
          ),
      ],
    );
  }

  Widget _requests(
    BuildContext context,
    AppLocalizations l,
    String locale,
    ClosingDetail data,
  ) {
    final waiting = data.missingOut.where((m) => !m.pendingFix).toList();
    return RefreshIndicator(
      onRefresh: _refresh,
      child: ListView(
        padding: pagePadding(context),
        children: [
          if (data.requests.isEmpty && waiting.isEmpty)
            EmptyState(icon: Icons.task_alt, message: l.closingNoRequests),
          for (final item in data.requests)
            Padding(
              padding: const EdgeInsets.only(bottom: Gap.s),
              child: InboxItemCard(
                item: item,
                onDecide: (approve) async {
                  if (await decideInboxItem(context, item, approve)) {
                    await _refresh();
                  }
                },
              ),
            ),
          if (waiting.isNotEmpty) ...[
            const SizedBox(height: Gap.s),
            Text(
              l.closingMissingOutTitle,
              style: Theme.of(context).textTheme.titleSmall,
            ),
            for (final m in waiting)
              ListTile(
                leading: Icon(
                  Icons.logout,
                  color: Theme.of(context).colorScheme.error,
                ),
                title: Text(formatDate(locale, DateTime.tryParse(m.date))),
                subtitle: Text(
                  [
                    if (m.clockIn != null)
                      l.closingClockedIn(
                        TimeOfDay.fromDateTime(m.clockIn!).format(context),
                      ),
                    l.closingMissingOutWaiting,
                  ].join(' · '),
                ),
              ),
          ],
        ],
      ),
    );
  }
}
