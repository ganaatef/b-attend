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
                  if (rows.isEmpty) EmptyState(message: l.closingEmpty),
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
                                        ?.copyWith(fontWeight: FontWeight.w700),
                                  ),
                                  Text(
                                    [
                                      row.code,
                                      row.jobTitle,
                                      row.branch,
                                    ].whereType<String>().join(l.comma),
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

  Future<void> _settle(
    List<String> dates,
    String action, [
    Map<String, Object> details = const {},
  ]) async {
    final l = AppLocalizations.of(context);
    final api = AppScope.of(context).api;
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _busy = true);
    try {
      final result = await api.settleAbsences(
        widget.row.id,
        [...dates]..sort(),
        action,
        details,
      );
      messenger.showSnackBar(
        SnackBar(
          content: Text(
            [
              if (result.ok > 0) l.closingSettled(result.ok),
              for (final code in result.errors) absenceError(l, code),
            ].join(' '),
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

  /// What were the picked days?
  Future<void> _decide(ClosingDetail data) async {
    final l = AppLocalizations.of(context);
    final dates = _selected.toList();
    final left = data.restLeft;
    final action = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      builder: (context) => SafeArea(
        child: ListView(
          shrinkWrap: true,
          children: [
            Padding(
              padding: const EdgeInsets.all(Gap.m),
              child: Text(
                l.absenceWhat(dates.length),
                style: Theme.of(context).textTheme.titleMedium,
              ),
            ),
            for (final (code, title, hint, enabled) in [
              (
                'DAY_OFF',
                data.restLimit == null
                    ? l.absenceRest
                    : l.absenceRestLeft(left),
                left > 0 ? l.absenceRestHint : l.absenceNoRestLeft,
                left > 0,
              ),
              if (data.canConvertToLeave && data.leaveTypes.isNotEmpty)
                ('LEAVE', l.absenceLeave, l.absenceLeaveHint, true),
              ('EXCUSED', l.absenceExcused, l.absenceExcusedHint, true),
              ('UNEXCUSED', l.absenceUnexcused, l.absenceUnexcusedHint, true),
              ('PRESENT', l.absencePresent, l.absencePresentHint, true),
              ('MISSION', l.absenceMission, l.absenceMissionHint, true),
            ])
              ListTile(
                key: Key('absence.$code'),
                enabled: enabled,
                title: Text(title),
                subtitle: Text(hint),
                onTap: () => Navigator.pop(context, code),
              ),
          ],
        ),
      ),
    );
    if (action == null || !mounted) return;
    if (action == 'LEAVE') {
      final type = await _pickLeaveType(data);
      if (type != null) await _settle(dates, 'LEAVE', {'leaveTypeId': type});
      return;
    }
    if (action == 'PRESENT' || action == 'MISSION') {
      final times = await showModalBottomSheet<Map<String, Object>>(
        context: context,
        isScrollControlled: true,
        builder: (_) => WorkedHoursSheet(mission: action == 'MISSION'),
      );
      if (times != null) await _settle(dates, 'PRESENT', times);
      return;
    }
    await _settle(dates, action);
  }

  Future<String?> _pickLeaveType(ClosingDetail data) {
    final l = AppLocalizations.of(context);
    final arabic = Localizations.localeOf(context).languageCode == 'ar';
    return showModalBottomSheet<String>(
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
    if (data.absentDays.isEmpty && data.restDays.isEmpty) {
      return Center(child: EmptyState(message: l.closingNoAbsences));
    }
    final all =
        data.absentDays.isNotEmpty &&
        _selected.length == data.absentDays.length;
    return Column(
      children: [
        Expanded(
          child: RefreshIndicator(
            onRefresh: _refresh,
            child: ListView(
              padding: pagePadding(context),
              children: [
                if (data.restLimit case final limit?)
                  Text(
                    data.restFixed
                        ? l.absenceFixedSummary(limit, data.restLeft)
                        : l.absenceRestSummary(
                            data.restUsed,
                            limit,
                            data.restLeft,
                          ),
                    style: Theme.of(context).textTheme.bodyMedium,
                  ),
                if (data.absentDays.isEmpty)
                  EmptyState(message: l.closingNoAbsences)
                else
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
                    subtitle: switch (data.kinds[ymd]) {
                      'EXCUSED' => Text(l.absenceExcused),
                      'UNEXCUSED' => Text(l.absenceUnexcused),
                      _ => null,
                    },
                    controlAffinity: ListTileControlAffinity.leading,
                  ),
                const SizedBox(height: Gap.s),
                Text(
                  l.closingAbsentNote,
                  style: TextStyle(
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
                ),
                if (data.restDays.isNotEmpty) ...[
                  const SizedBox(height: Gap.l),
                  SectionHeader(l.absenceRestGiven),
                  for (final ymd in data.restDays)
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text(formatDate(locale, DateTime.tryParse(ymd))),
                      trailing: TextButton(
                        onPressed: _busy
                            ? null
                            : () => _settle([ymd], 'UNDO_DAY_OFF'),
                        child: Text(l.absenceUndo),
                      ),
                    ),
                ],
              ],
            ),
          ),
        ),
        if (_selected.isNotEmpty)
          SafeArea(
            child: Padding(
              padding: const EdgeInsets.all(Gap.m),
              child: BigButton(
                key: const Key('closing.decide'),
                label: l.absenceDecide(_selected.length),
                onPressed: _busy ? null : () => _decide(data),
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
            EmptyState(message: l.closingNoRequests),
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
                    l.closingSetOut,
                  ].join(l.comma),
                ),
                trailing: const Icon(Icons.chevron_right),
                enabled: !_busy,
                onTap: () async {
                  final details =
                      await showModalBottomSheet<Map<String, Object>>(
                        context: context,
                        isScrollControlled: true,
                        builder: (_) => WorkedHoursSheet(
                          mission: false,
                          cameAt: m.clockIn == null
                              ? null
                              : TimeOfDay.fromDateTime(m.clockIn!),
                          onlyOut: true,
                        ),
                      );
                  if (details != null) {
                    await _settle([m.date], 'CLOCK_OUT', details);
                  }
                },
              ),
          ],
        ],
      ),
    );
  }
}

String absenceError(AppLocalizations l, String code) => switch (code) {
  'PERIOD_CLOSED' => l.absenceErrClosed,
  'NO_REST_LEFT' => l.absenceErrNoRest,
  'INSUFFICIENT_LEAVE_BALANCE' => l.absenceErrBalance,
  'TIME_IN_FUTURE' => l.absenceErrFuture,
  'TOO_LONG' => l.absenceErrTooLong,
  'HAS_PUNCHES' => l.absenceErrHasPunches,
  'REQUEST_WAITING' => l.absenceErrWaiting,
  _ => l.absenceErrChanged,
};

/// When they came and left, for a day they worked without clocking in; or only
/// when they left, for a day they never clocked out.
class WorkedHoursSheet extends StatefulWidget {
  const WorkedHoursSheet({
    super.key,
    required this.mission,
    this.cameAt,
    this.onlyOut = false,
  });

  final bool mission;
  final TimeOfDay? cameAt;
  final bool onlyOut;

  @override
  State<WorkedHoursSheet> createState() => _WorkedHoursSheetState();
}

class _WorkedHoursSheetState extends State<WorkedHoursSheet> {
  TimeOfDay _in = const TimeOfDay(hour: 9, minute: 0);
  TimeOfDay _out = const TimeOfDay(hour: 17, minute: 0);
  final _reason = TextEditingController();
  bool _missing = false;

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  String _hhmm(TimeOfDay t) =>
      '${t.hour.toString().padLeft(2, '0')}:${t.minute.toString().padLeft(2, '0')}';

  Future<void> _pick({required bool start}) async {
    final time = await showTimePicker(
      context: context,
      initialTime: start ? _in : _out,
    );
    if (time != null) setState(() => start ? _in = time : _out = time);
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return SafeArea(
      child: Padding(
        padding: EdgeInsets.fromLTRB(
          Gap.m,
          Gap.m,
          Gap.m,
          Gap.m + MediaQuery.viewInsetsOf(context).bottom,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              widget.onlyOut
                  ? l.closingMissingOutTitle
                  : widget.mission
                  ? l.absenceMission
                  : l.absencePresent,
              style: Theme.of(context).textTheme.titleMedium,
            ),
            for (final (start, label, time) in [
              (true, l.absenceCameAt, _in),
              (false, l.absenceLeftAt, _out),
            ])
              ListTile(
                key: Key(start ? 'worked.in' : 'worked.out'),
                contentPadding: EdgeInsets.zero,
                title: Text(label),
                trailing: Text(
                  (start && widget.onlyOut ? widget.cameAt : time)?.format(
                        context,
                      ) ??
                      '—',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                onTap: start && widget.onlyOut
                    ? null
                    : () => _pick(start: start),
              ),
            TextField(
              key: const Key('worked.reason'),
              controller: _reason,
              maxLength: 300,
              decoration: InputDecoration(
                labelText: widget.mission
                    ? l.absenceMissionReason
                    : l.absenceReason,
                errorText: _missing ? l.absenceReasonRequired : null,
              ),
            ),
            const SizedBox(height: Gap.s),
            BigButton(
              key: const Key('worked.save'),
              label: l.absenceSave,
              onPressed: () {
                if (_reason.text.trim().length < 3) {
                  setState(() => _missing = true);
                  return;
                }
                Navigator.pop(context, <String, Object>{
                  if (!widget.onlyOut) 'clockIn': _hhmm(_in),
                  'clockOut': _hhmm(_out),
                  'reason': _reason.text.trim(),
                  if (!widget.onlyOut) 'mission': widget.mission,
                });
              },
            ),
          ],
        ),
      ),
    );
  }
}
