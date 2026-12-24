import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

import '../api/saved_answers.dart';
import '../../l10n/app_localizations.dart';
import '../api/staff_extras.dart';
import 'app_scope.dart';
import 'checklists.dart';
import 'closing_screens.dart';
import 'document_picker.dart';
import 'fx.dart';
import 'manager_screens.dart';
import 'messages.dart';
import 'month_tracker.dart';
import 'task_form.dart';
import 'payroll_screens.dart';
import 'team_tasks.dart';
import 'theme.dart';
import 'widgets.dart';

typedef Json = Map<String, dynamic>;

List<Json> _rows(Object? value) =>
    (value as List? ?? const []).whereType<Json>().toList();
int _n(Object? value) => value is num ? value.toInt() : 0;
DateTime? _at(Object? value) =>
    value is String ? DateTime.tryParse(value)?.toLocal() : null;
String _ymd(DateTime d) => DateFormat('yyyy-MM-dd', 'en').format(d);

Future<T?> _open<T>(BuildContext context, Widget screen) =>
    Navigator.of(context).push<T>(MaterialPageRoute<T>(builder: (_) => screen));

/// A person's initials.
class PersonAvatar extends StatelessWidget {
  const PersonAvatar(this.name, {super.key, this.size = 44});

  final String name;
  final double size;

  @override
  Widget build(BuildContext context) {
    final parts = name
        .trim()
        .split(RegExp(r'\s+'))
        .where((p) => p.isNotEmpty)
        .toList();
    final text = parts.isEmpty
        ? '؟'
        : parts.length == 1
        ? parts.first.characters.first
        : '${parts[0].characters.first} ${parts[1].characters.first}';
    final scheme = Theme.of(context).colorScheme;
    return ExcludeSemantics(
      child: Container(
        width: size,
        height: size,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: scheme.primaryContainer,
          shape: BoxShape.circle,
        ),
        child: Text(
          text,
          style: TextStyle(
            fontSize: size * 0.34,
            height: 1.2,
            fontWeight: FontWeight.w700,
            color: scheme.onPrimaryContainer,
          ),
        ),
      ),
    );
  }
}

// ------------------------------------------------------------------ The tab

/// Managers' home: who is in today, what waits for them, and their tools.
class TeamHubScreen extends StatefulWidget {
  const TeamHubScreen({super.key, required this.summary, this.onChanged});

  final ManagerSummary summary;

  /// Something was decided: the shell refreshes its badge.
  final VoidCallback? onChanged;

  @override
  State<TeamHubScreen> createState() => _TeamHubScreenState();
}

class _TeamHubScreenState extends State<TeamHubScreen> {
  Future<Json>? _future;
  String _filter = 'ALL';

  /// Everyone below, or one level of the company at a time.
  bool _everyone = false;

  /// The managers opened on the way down, from the top.
  final List<String> _path = [];

  /// People drawn so far; a large company's list grows on request.
  int _visible = 50;

  bool _can(String key) => widget.summary.can[key] ?? false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= savedFirst(() => _load(), () => _future, (fresh) {
      if (mounted) setState(() => _future = fresh);
    });
  }

  Future<Json> _load() => _can('today')
      ? AppScope.of(context).api.client.get('/api/mobile/manager/today')
      : Future.value(const {});

  Future<void> _reload() async {
    final next = _load();
    setState(() => _future = next);
    widget.onChanged?.call();
    await next;
  }

  Future<void> _go(Widget screen) async {
    await _open<Object?>(context, screen);
    if (mounted) await _reload();
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return FutureBuilder<Json>(
      future: _future,
      builder: (context, snapshot) => RefreshIndicator(
        onRefresh: _reload,
        child: AsyncBody<Json>(
          snapshot: snapshot,
          onRetry: _reload,
          errorText: (e) => errorMessage(l, e),
          builder: (data) => _body(context, l, data),
        ),
      ),
    );
  }

  Widget _body(BuildContext context, AppLocalizations l, Json data) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final brand = BrandTheme.of(context);
    final counts = data['counts'] as Json? ?? const {};
    final alerts = _rows(data['alerts']);
    final all = _rows(data['people']);
    // A team with managers in it is shown a level at a time: my own people,
    // then a manager's people when he is opened.
    final under = <String?, List<Json>>{};
    final known = {for (final p in all) p['id']};
    for (final p in all) {
      final boss = p['managerId'] as String?;
      (under[known.contains(boss) ? boss : null] ??= []).add(p);
    }
    final levels = under.length > 1;
    List<Json> managersFirst(List<Json> list) => [
      ...list.where((p) => under.containsKey(p['id'])),
      ...list.where((p) => !under.containsKey(p['id'])),
    ];
    _path.removeWhere((id) => !under.containsKey(id));
    final opened = _path.isEmpty
        ? null
        : all.firstWhere((p) => p['id'] == _path.last);
    final people = !levels || _everyone
        ? all
        : opened == null
        ? managersFirst(under[null] ?? const <Json>[])
        : [opened, ...managersFirst(under[_path.last]!)];
    final states = {
      'ALL': people.length,
      for (final state in _stateOrder)
        state: people.where((p) => p['state'] == state).length,
    };
    if ((states[_filter] ?? 0) == 0) _filter = 'ALL';
    final shown = _filter == 'ALL'
        ? people
        : people.where((p) => p['state'] == _filter).toList();
    final tools = <(Key, IconData, String, int, Widget)>[
      if (_can('schedule'))
        (
          const Key('team.week'),
          Icons.calendar_view_week_outlined,
          l.teamWeekTitle,
          0,
          const TeamWeekScreen(),
        ),
      if (_can('penalties'))
        (
          const Key('team.penalties'),
          Icons.gavel_outlined,
          l.teamPenaltiesTitle,
          0,
          const TeamPenaltiesScreen(),
        ),
      if (_can('penalties'))
        (
          const Key('team.investigations'),
          Icons.fact_check_outlined,
          l.investigationsTitle,
          0,
          const TeamInvestigationsScreen(),
        ),
      if (_can('today'))
        (
          const Key('team.overtime'),
          Icons.more_time,
          l.overtimeLogTitle,
          0,
          const TeamOvertimeScreen(),
        ),
      if (_can('overtime'))
        (
          const Key('more.closing'),
          Icons.event_available_outlined,
          l.closingTitle,
          0,
          const ClosingScreen(),
        ),
      if (_can('payroll'))
        (
          const Key('team.payroll'),
          Icons.payments_outlined,
          l.payrollTitle,
          0,
          const PayrollRunsScreen(),
        ),
      if (_can('employees'))
        (
          const Key('more.team'),
          Icons.people_outline,
          l.teamEmployees,
          0,
          const TeamScreen(),
        ),
    ];

    return ListView(
      key: const Key('team.hub'),
      padding: pagePadding(context, top: Gap.m),
      children: [
        if (_can('today')) ...[
          NightPanel(
            borderRadius: BorderRadius.circular(Radii.xl),
            padding: const EdgeInsets.all(Gap.xl),
            child: _TodayPanel(counts: counts),
          ),
          const SizedBox(height: Gap.l),
        ],
        if (_can('tasks')) ...[
          BigButton(
            key: const Key('team.giveTask'),
            label: l.taskGive,
            onPressed: () => _go(const TaskFormScreen()),
          ),
          const SizedBox(height: Gap.m),
        ],
        if (['overtime', 'leave', 'advances', 'swaps'].any(_can))
          SurfaceCard(
            key: const Key('more.teamInbox'),
            onTap: () => _go(const TeamInboxScreen()),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(l.teamInbox, style: theme.textTheme.titleMedium),
                      Text(
                        l.teamWaiting(widget.summary.pending),
                        style: theme.textTheme.bodyMedium?.copyWith(
                          color: widget.summary.pending > 0
                              ? brand.warning
                              : scheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                ),
                if (widget.summary.pending > 0) _Count(widget.summary.pending),
                const Icon(Icons.chevron_right, size: 20),
              ],
            ),
          ),
        if (_can('tasks'))
          SurfaceCard(
            key: const Key('more.teamTasks'),
            onTap: () => _go(
              TeamTasksScreen(start: widget.summary.tasksToReview > 0 ? 0 : 1),
            ),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        l.teamTasksTitle,
                        style: theme.textTheme.titleMedium,
                      ),
                      Text(
                        l.teamTasksWaiting(widget.summary.tasksToReview),
                        style: theme.textTheme.bodyMedium?.copyWith(
                          color: widget.summary.tasksToReview > 0
                              ? brand.warning
                              : scheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                ),
                if (widget.summary.tasksToReview > 0)
                  _Count(widget.summary.tasksToReview),
                const Icon(Icons.chevron_right, size: 20),
              ],
            ),
          ),
        if (_can('tasks'))
          SurfaceCard(
            key: const Key('more.teamChecklists'),
            onTap: () => _go(const TeamChecklistsScreen()),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        l.checklistsTitle,
                        style: theme.textTheme.titleMedium,
                      ),
                      Text(
                        l.checklistsHint,
                        style: theme.textTheme.bodyMedium?.copyWith(
                          color: scheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                ),
                const Icon(Icons.chevron_right, size: 20),
              ],
            ),
          ),
        const SizedBox(height: Gap.m),
        if (_n(counts['noShift']) + _n(counts['outsideShift']) > 0)
          Padding(
            padding: const EdgeInsets.only(bottom: Gap.m),
            child: _Notice(
              icon: Icons.event_busy_outlined,
              text: [
                if (_n(counts['noShift']) > 0)
                  l.teamNoShiftCount(_n(counts['noShift'])),
                if (_n(counts['outsideShift']) > 0)
                  l.teamOutsideShiftCount(_n(counts['outsideShift'])),
              ].join(l.comma),
            ),
          ),
        for (final alert in alerts)
          Padding(
            padding: const EdgeInsets.only(bottom: Gap.m),
            child: _Notice(
              icon: Icons.warning_amber_rounded,
              text: l.teamAbsentRun(
                alert['name'] as String? ?? '',
                _n(alert['days']),
              ),
              onTap: _can('employees')
                  ? () => _go(EmployeeFileScreen(id: alert['id'] as String))
                  : null,
            ),
          ),
        SectionHeader(l.teamTools),
        for (var i = 0; i < tools.length; i += 2)
          IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Expanded(child: _tool(tools[i])),
                const SizedBox(width: Gap.m),
                Expanded(
                  child: i + 1 < tools.length
                      ? _tool(tools[i + 1])
                      : const SizedBox.shrink(),
                ),
              ],
            ),
          ),
        if (people.isNotEmpty) ...[
          SectionHeader(
            levels && !_everyone && opened != null
                ? l.teamOf(opened['name'] as String? ?? '')
                : l.teamTodayPeople,
          ),
          if (levels) ...[
            SizedBox(
              width: double.infinity,
              child: SegmentedButton<bool>(
                key: const Key('team.levels'),
                showSelectedIcon: false,
                segments: [
                  ButtonSegment(value: false, label: Text(l.teamDirect)),
                  ButtonSegment(value: true, label: Text(l.teamEveryone)),
                ],
                selected: {_everyone},
                onSelectionChanged: (value) => setState(() {
                  _everyone = value.first;
                  _path.clear();
                  _filter = 'ALL';
                  _visible = 50;
                }),
              ),
            ),
            if (!_everyone && opened != null)
              Align(
                alignment: AlignmentDirectional.centerStart,
                child: TextButton.icon(
                  key: const Key('team.up'),
                  onPressed: () => setState(() {
                    _path.removeLast();
                    _filter = 'ALL';
                  }),
                  icon: const Icon(Icons.arrow_upward, size: 18),
                  label: Text(l.teamBack),
                ),
              ),
            const SizedBox(height: Gap.m),
          ],
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                for (final entry in states.entries)
                  if (entry.value > 0)
                    Padding(
                      padding: const EdgeInsetsDirectional.only(end: Gap.s),
                      child: ChoiceChip(
                        key: Key('team.filter.${entry.key}'),
                        showCheckmark: false,
                        selected: _filter == entry.key,
                        label: Text(
                          '${entry.key == 'ALL' ? l.teamAll : _stateLabel(l, entry.key)} ${entry.value}',
                        ),
                        onSelected: (_) => setState(() {
                          _filter = entry.key;
                          _visible = 50;
                        }),
                      ),
                    ),
              ],
            ),
          ),
          const SizedBox(height: Gap.m),
          SurfaceCard(
            padding: EdgeInsets.zero,
            child: Column(
              children: [
                for (final (index, person) in shown.take(_visible).indexed) ...[
                  if (index > 0) const Divider(height: 1),
                  if (levels &&
                      !_everyone &&
                      under.containsKey(person['id']) &&
                      person['id'] != _path.lastOrNull)
                    _ManagerRow(
                      person: person,
                      team: _below(under, person['id'] as String),
                      onTap: () => setState(() {
                        _path.add(person['id'] as String);
                        _filter = 'ALL';
                        _visible = 50;
                      }),
                    )
                  else
                    _PersonRow(
                      person: person,
                      onTap: () => _personSheet(person, data),
                    ),
                ],
              ],
            ),
          ),
          if (shown.length > _visible)
            TextButton(
              key: const Key('team.more'),
              onPressed: () => setState(() => _visible += 100),
              child: Text(l.showMorePeople(shown.length - _visible)),
            ),
        ],
      ],
    );
  }

  Widget _tool((Key, IconData, String, int, Widget) tool) => SurfaceCard(
    key: tool.$1,
    onTap: () => _go(tool.$5),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [IconTile(tool.$2), if (tool.$4 > 0) _Count(tool.$4)],
        ),
        const SizedBox(height: Gap.m),
        Text(tool.$3, style: Theme.of(context).textTheme.titleSmall),
      ],
    ),
  );

  Future<void> _resetPhone(Json person) async {
    final l = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    final client = AppScope.of(context).api.client;
    final sure = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(l.deviceReset),
        content: Text(l.deviceResetAsk(person['name'] as String? ?? '')),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: Text(l.cancel),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: Text(l.deviceReset),
          ),
        ],
      ),
    );
    if (sure != true) return;
    try {
      await client.post('/api/mobile/manager/device', {
        'employeeId': person['id'],
      });
      messenger.showSnackBar(SnackBar(content: Text(l.deviceResetDone)));
    } on Object catch (error) {
      messenger.showSnackBar(SnackBar(content: Text(teamError(l, error))));
    }
  }

  Future<void> _personSheet(Json person, Json data) async {
    final l = AppLocalizations.of(context);
    final inNow = person['state'] == 'IN' || person['state'] == 'LATE';
    final choice = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (context) => SafeArea(
        child: ListView(
          shrinkWrap: true,
          children: [
            ListTile(
              leading: PersonAvatar(person['name'] as String? ?? ''),
              title: Text(
                person['name'] as String? ?? '',
                style: Theme.of(context).textTheme.titleMedium,
              ),
              subtitle: Text(_personLine(context, l, person)),
            ),
            const Divider(height: Gap.l),
            if (data['canRecord'] == true &&
                person['state'] != 'LEAVE' &&
                person['state'] != 'SUSPENDED')
              ListTile(
                key: const Key('team.record'),
                leading: const Icon(Icons.touch_app_outlined),
                title: Text(inNow ? l.teamRecordOut : l.teamRecordIn),
                onTap: () => Navigator.pop(context, 'punch'),
              ),
            if (_can('tasks')) ...[
              ListTile(
                key: const Key('team.giveTaskTo'),
                leading: const Icon(Icons.add_task),
                title: Text(l.taskGive),
                onTap: () => Navigator.pop(context, 'task'),
              ),
              ListTile(
                key: const Key('team.tasksOf'),
                leading: const Icon(Icons.assignment_turned_in_outlined),
                title: Text(l.teamTasksOf(person['name'] as String? ?? '')),
                onTap: () => Navigator.pop(context, 'tasks'),
              ),
              ListTile(
                key: const Key('team.checklistsOf'),
                leading: const Icon(Icons.checklist),
                title: Text(l.checklistsOne),
                onTap: () => Navigator.pop(context, 'checklists'),
              ),
            ],
            if (_can('penalties'))
              ListTile(
                leading: const Icon(Icons.gavel_outlined),
                title: Text(l.penaltyNew),
                onTap: () => Navigator.pop(context, 'penalty'),
              ),
            if (_can('penalties'))
              ListTile(
                key: const Key('team.refer'),
                leading: const Icon(Icons.fact_check_outlined),
                title: Text(l.investigationRefer),
                onTap: () => Navigator.pop(context, 'refer'),
              ),
            if (data['canRecord'] == true)
              ListTile(
                key: const Key('team.resetPhone'),
                leading: const Icon(Icons.phonelink_erase),
                title: Text(l.deviceReset),
                onTap: () => Navigator.pop(context, 'phone'),
              ),
            if (_can('employees'))
              ListTile(
                leading: const Icon(Icons.badge_outlined),
                title: Text(l.teamOpenFile),
                onTap: () => Navigator.pop(context, 'file'),
              ),
            const SizedBox(height: Gap.s),
          ],
        ),
      ),
    );
    if (!mounted || choice == null) return;
    switch (choice) {
      case 'punch':
        final done = await showModalBottomSheet<bool>(
          context: context,
          isScrollControlled: true,
          showDragHandle: true,
          builder: (_) => _PunchSheet(
            person: person,
            branches: _rows(data['branches']),
            clockIn: !inNow,
            today: data['date'] as String? ?? _ymd(DateTime.now()),
          ),
        );
        if (done == true && mounted) await _reload();
      case 'task':
        await _go(TaskFormScreen(employeeId: person['id'] as String));
      case 'tasks':
        await _go(
          TeamTasksOfScreen(
            title: l.teamTasksOf(person['name'] as String? ?? ''),
            employeeId: person['id'] as String,
          ),
        );
      case 'checklists':
        await _go(
          TeamChecklistsScreen(
            employeeId: person['id'] as String,
            employeeName: person['name'] as String?,
          ),
        );
      case 'penalty':
        await _go(PenaltyFormScreen(employeeId: person['id'] as String));
      case 'refer':
        await _go(InvestigationFormScreen(employeeId: person['id'] as String));
      case 'phone':
        await _resetPhone(person);
      case 'file':
        await _go(EmployeeFileScreen(id: person['id'] as String));
    }
  }
}

const _stateOrder = [
  'NO_SHOW',
  'LATE',
  'IN',
  'NOT_YET',
  'OUT',
  'LEAVE',
  'SUSPENDED',
  'OFF',
];

String _stateLabel(AppLocalizations l, String? state) => switch (state) {
  'IN' => l.teamStateIn,
  'LATE' => l.teamStateLate,
  'OUT' => l.teamStateOut,
  'NOT_YET' => l.teamStateNotYet,
  'NO_SHOW' => l.teamStateNoShow,
  'LEAVE' => l.teamStateLeave,
  'SUSPENDED' => l.teamStateSuspended,
  _ => l.teamStateOff,
};

Color _stateColor(BuildContext context, String? state) {
  final scheme = Theme.of(context).colorScheme;
  final brand = BrandTheme.of(context);
  return switch (state) {
    'IN' => brand.success,
    'LATE' => brand.warning,
    'NO_SHOW' => scheme.error,
    _ => scheme.onSurfaceVariant,
  };
}

String _personLine(BuildContext context, AppLocalizations l, Json person) {
  final locale = Localizations.localeOf(context).toLanguageTag();
  final clockIn = _at(person['clockIn']);
  final clockOut = _at(person['clockOut']);
  final start = _at(person['shiftStart']);
  if (clockIn != null) {
    return [
      l.teamInAt(formatTime(locale, clockIn)),
      if (clockOut != null) l.teamOutAt(formatTime(locale, clockOut)),
      if (_n(person['lateMinutes']) > 0)
        l.teamLateBy(_n(person['lateMinutes'])),
      if (person['flag'] == 'NO_SHIFT') l.dayOn_NO_SCHEDULE,
      if (person['flag'] == 'OUTSIDE_SHIFT') l.outsideShift,
    ].join(l.comma);
  }
  if (start != null &&
      person['state'] != 'LEAVE' &&
      person['state'] != 'SUSPENDED') {
    return l.teamShiftAt(formatTime(locale, start));
  }
  return [
    person['jobTitle'] as String?,
    person['branch'] as String?,
  ].whereType<String>().join(l.comma);
}

/// Everyone under [id], at any depth.
List<Json> _below(Map<String?, List<Json>> under, String id) => [
  for (final p in under[id] ?? const <Json>[]) ...[
    p,
    ..._below(under, p['id'] as String),
  ],
];

/// A manager in my team: how his people are doing; opens his team.
class _ManagerRow extends StatelessWidget {
  const _ManagerRow({
    required this.person,
    required this.team,
    required this.onTap,
  });

  final Json person;
  final List<Json> team;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final here = team
        .where((p) => p['state'] == 'IN' || p['state'] == 'LATE')
        .length;
    final place = [
      person['jobTitle'],
      person['branch'],
    ].whereType<String>().where((t) => t.isNotEmpty).join(' · ');
    return ListTile(
      key: Key('team.manager.${person['id']}'),
      onTap: onTap,
      isThreeLine: place.isNotEmpty,
      leading: PersonAvatar(person['name'] as String? ?? '', size: 40),
      title: Text(
        person['name'] as String? ?? '',
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: const TextStyle(fontWeight: FontWeight.w700),
      ),
      subtitle: Text(
        [
          if (place.isNotEmpty) place,
          l.teamPresentOf(here, team.length),
        ].join('\n'),
      ),
      trailing: const Icon(Icons.chevron_right),
    );
  }
}

class _PersonRow extends StatelessWidget {
  const _PersonRow({required this.person, required this.onTap});

  final Json person;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final state = person['state'] as String?;
    return ListTile(
      key: Key('team.person.${person['id']}'),
      onTap: onTap,
      leading: PersonAvatar(person['name'] as String? ?? '', size: 40),
      title: Text(
        person['name'] as String? ?? '',
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: const TextStyle(fontWeight: FontWeight.w700),
      ),
      subtitle: Text(
        _personLine(context, l, person),
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
      ),
      trailing: Text(
        _stateLabel(l, state),
        style: Theme.of(
          context,
        ).textTheme.labelLarge?.copyWith(color: _stateColor(context, state)),
      ),
    );
  }
}

class _Count extends StatelessWidget {
  const _Count(this.value);

  final int value;

  @override
  Widget build(BuildContext context) => Container(
    constraints: const BoxConstraints(minWidth: 26),
    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
    decoration: BoxDecoration(
      color: Theme.of(context).colorScheme.error,
      borderRadius: BorderRadius.circular(999),
    ),
    child: Text(
      '$value',
      textAlign: TextAlign.center,
      style: TextStyle(
        color: Theme.of(context).colorScheme.onError,
        fontSize: 13,
        height: 1.5,
        fontWeight: FontWeight.w700,
      ),
    ),
  );
}

class _Notice extends StatelessWidget {
  const _Notice({required this.icon, required this.text, this.onTap});

  final IconData icon;
  final String text;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final brand = BrandTheme.of(context);
    return Material(
      color: brand.warningContainer,
      borderRadius: BorderRadius.circular(Radii.m),
      child: InkWell(
        borderRadius: BorderRadius.circular(Radii.m),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(Gap.l),
          child: Row(
            children: [
              Icon(icon, color: brand.onWarningContainer),
              const SizedBox(width: Gap.m),
              Expanded(
                child: Text(
                  text,
                  style: TextStyle(
                    color: brand.onWarningContainer,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// "14 of 17 in", and a bar split the way the team is split.
class _TodayPanel extends StatelessWidget {
  const _TodayPanel({required this.counts});

  final Json counts;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final text = Theme.of(context).textTheme;
    final scheme = Theme.of(context).colorScheme;
    final brand = BrandTheme.of(context);
    final present = _n(counts['present']);
    final parts = <(String, int, Color)>[
      (l.teamWorking, present, scheme.onSurface),
      (l.teamStateNoShow, _n(counts['noShow']), scheme.error),
      (l.teamStateNotYet, _n(counts['notYet']), brand.warning),
      (l.teamStateOut, _n(counts['out']), scheme.outline),
      (
        l.teamStateAway,
        _n(counts['leave']) + _n(counts['off']),
        scheme.surfaceContainerHighest,
      ),
    ].where((p) => p.$2 > 0).toList();
    final muted = scheme.onSurfaceVariant;
    return Column(
      key: const Key('team.today'),
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(l.teamNow, style: text.bodyMedium?.copyWith(color: muted)),
        Row(
          crossAxisAlignment: CrossAxisAlignment.baseline,
          textBaseline: TextBaseline.alphabetic,
          children: [
            Text('$present', style: text.displayLarge),
            const SizedBox(width: Gap.s),
            Expanded(
              child: Text(
                l.teamOfTotal(_n(counts['total'])),
                style: text.titleLarge?.copyWith(color: muted),
              ),
            ),
            if (_n(counts['late']) > 0)
              Text(
                l.teamLateCount(_n(counts['late'])),
                style: text.titleSmall?.copyWith(color: brand.warning),
              ),
          ],
        ),
        const SizedBox(height: Gap.s),
        if (parts.isNotEmpty)
          ClipRRect(
            borderRadius: BorderRadius.circular(6),
            child: SizedBox(
              height: 14,
              child: Row(
                children: [
                  for (final (index, part) in parts.indexed) ...[
                    if (index > 0) const SizedBox(width: 2),
                    Expanded(
                      flex: part.$2,
                      child: ColoredBox(
                        color: part.$3,
                        child: const SizedBox.expand(),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
        const SizedBox(height: Gap.m),
        Wrap(
          spacing: Gap.l,
          runSpacing: Gap.xs,
          children: [
            for (final part in parts)
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(width: 10, height: 10, color: part.$3),
                  const SizedBox(width: 6),
                  Text('${part.$1} ${part.$2}', style: text.bodySmall),
                ],
              ),
          ],
        ),
      ],
    );
  }
}

/// Records a clock-in or clock-out for someone on the team.
class _PunchSheet extends StatefulWidget {
  const _PunchSheet({
    required this.person,
    required this.branches,
    required this.clockIn,
    required this.today,
  });

  final Json person;
  final List<Json> branches;
  final bool clockIn;
  final String today;

  @override
  State<_PunchSheet> createState() => _PunchSheetState();
}

class _PunchSheetState extends State<_PunchSheet> {
  late bool _clockIn = widget.clockIn;
  late String? _branch =
      widget.branches.any((b) => b['id'] == widget.person['branchId'])
      ? widget.person['branchId'] as String?
      : widget.branches.firstOrNull?['id'] as String?;
  TimeOfDay? _time;
  final _reason = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final l = AppLocalizations.of(context);
    final time = _time;
    if (time != null && _reason.text.trim().length < 3) {
      setState(() => _error = l.teamPunchReasonNeeded);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    String two(int v) => v.toString().padLeft(2, '0');
    try {
      await AppScope.of(context).api.client.post('/api/mobile/manager/today', {
        'employeeId': widget.person['id'],
        'branchId': _branch,
        'type': _clockIn ? 'CLOCK_IN' : 'CLOCK_OUT',
        if (time != null)
          'at': '${widget.today}T${two(time.hour)}:${two(time.minute)}',
        if (_reason.text.trim().isNotEmpty) 'reason': _reason.text.trim(),
      });
      if (mounted) Navigator.pop(context, true);
    } on Object catch (error) {
      if (mounted) setState(() => _error = teamError(l, error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return SafeArea(
      child: SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(
          Gap.xl,
          0,
          Gap.xl,
          MediaQuery.viewInsetsOf(context).bottom + Gap.xl,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              l.teamPunchFor(widget.person['name'] as String? ?? ''),
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const SizedBox(height: Gap.l),
            SegmentedButton<bool>(
              showSelectedIcon: false,
              segments: [
                ButtonSegment(value: true, label: Text(l.clockIn)),
                ButtonSegment(value: false, label: Text(l.clockOut)),
              ],
              selected: {_clockIn},
              onSelectionChanged: (v) => setState(() => _clockIn = v.first),
            ),
            const SizedBox(height: Gap.m),
            DropdownButtonFormField<String>(
              initialValue: _branch,
              isExpanded: true,
              decoration: InputDecoration(labelText: l.fieldBranch),
              items: [
                for (final b in widget.branches)
                  DropdownMenuItem(
                    value: b['id'] as String,
                    child: Text(b['name'] as String? ?? ''),
                  ),
              ],
              onChanged: (v) => setState(() => _branch = v),
            ),
            const SizedBox(height: Gap.m),
            OutlinedButton.icon(
              onPressed: () async {
                final picked = await showTimePicker(
                  context: context,
                  initialTime: _time ?? TimeOfDay.now(),
                );
                if (picked != null) setState(() => _time = picked);
              },
              icon: const Icon(Icons.schedule),
              label: Text(
                _time == null
                    ? l.teamPunchNow
                    : l.teamPunchAt(_time!.format(context)),
              ),
            ),
            const SizedBox(height: Gap.m),
            TextField(
              controller: _reason,
              maxLength: 300,
              decoration: InputDecoration(labelText: l.teamPunchReason),
            ),
            if (_error != null) ...[
              ErrorBanner(message: _error!),
              const SizedBox(height: Gap.m),
            ],
            BigButton(
              key: const Key('team.punch.save'),
              label: l.teamPunchSave,
              icon: Icons.check,
              busy: _busy,
              onPressed: _branch == null ? null : _save,
            ),
          ],
        ),
      ),
    );
  }
}

/// Readable text for the manager endpoints' own error codes.
String teamError(AppLocalizations l, Object error) =>
    switch (errorCode(error)) {
      'ALREADY_CLOCKED_IN' => l.teamErrAlreadyIn,
      'CLOCK_IN_REQUIRED' => l.teamErrNotIn,
      'LATER_PUNCH_EXISTS' => l.teamErrLater,
      'TIME_IN_FUTURE' => l.teamErrFuture,
      'TIME_TOO_OLD' => l.teamErrTooOld,
      'REASON_REQUIRED' => l.teamPunchReasonNeeded,
      'DAY_OFF' => l.teamErrDayOff,
      'OVERLAP' => l.teamErrOverlap,
      'ON_LEAVE' => l.teamErrOnLeave,
      'ALREADY_WORKED' => l.teamErrWorked,
      'PAST_DAY' => l.teamErrPast,
      'NO_BRANCH' => l.teamErrNoBranch,
      'OWN_SCHEDULE' || 'OWN_REQUEST' || 'SELF' => l.teamErrOwn,
      'OUT_OF_SCOPE' || 'FORBIDDEN' => l.teamErrScope,
      'INVALID_DATE' => l.penaltyErrDate,
      'TITLE_REQUIRED' => l.penaltyErrTitle,
      _ => errorMessage(l, error),
    };

// ------------------------------------------------------------------ The week

/// The team's shifts, one day at a time.
class TeamWeekScreen extends StatefulWidget {
  const TeamWeekScreen({super.key});

  @override
  State<TeamWeekScreen> createState() => _TeamWeekScreenState();
}

class _TeamWeekScreenState extends State<TeamWeekScreen> {
  /// People drawn so far; a large company's list grows on request.
  int _visible = 50;

  late DateTime _start = _weekStart(DateTime.now());
  late int _day = DateTime.now().difference(_start).inDays.clamp(0, 6);
  Future<Json>? _future;
  bool _busy = false;

  /// Weeks run Saturday to Friday, as in Egypt.
  static DateTime _weekStart(DateTime d) =>
      DateTime(d.year, d.month, d.day - (d.weekday + 1) % 7);

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= savedFirst(() => _load(), () => _future, (fresh) {
      if (mounted) setState(() => _future = fresh);
    });
  }

  Future<Json> _load() => AppScope.of(
    context,
  ).api.client.get('/api/mobile/manager/week?start=${_ymd(_start)}');

  void _move(int weeks) => setState(() {
    _start = DateTime(_start.year, _start.month, _start.day + 7 * weeks);
    _future = _load();
  });

  Future<void> _post(Json body, {String Function(Json)? done}) async {
    final l = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _busy = true);
    try {
      final result = await AppScope.of(
        context,
      ).api.client.post('/api/mobile/manager/week', body);
      if (done != null) {
        messenger.showSnackBar(SnackBar(content: Text(done(result))));
      }
      if (mounted) setState(() => _future = _load());
    } on Object catch (error) {
      messenger.showSnackBar(SnackBar(content: Text(teamError(l, error))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _pick(Json person, Json day, List<Json> policies) async {
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    final picked = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (context) => SafeArea(
        child: ConstrainedBox(
          constraints: BoxConstraints(
            maxHeight: MediaQuery.sizeOf(context).height * 0.7,
          ),
          child: ListView(
            shrinkWrap: true,
            padding: const EdgeInsets.only(bottom: Gap.l),
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(Gap.xl, 0, Gap.xl, Gap.s),
                child: Text(
                  '${person['name']}${l.comma}${formatDate(locale, DateTime.parse(day['date'] as String))}',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
              ),
              for (final p in policies)
                ListTile(
                  leading: Icon(
                    day['policyId'] == p['id']
                        ? Icons.radio_button_checked
                        : Icons.radio_button_off,
                    color: Theme.of(context).colorScheme.primary,
                  ),
                  title: Text(p['name'] as String? ?? ''),
                  subtitle: Text(
                    '${_hm(locale, p['startTime'])} – ${_hm(locale, p['endTime'])}',
                  ),
                  onTap: () => Navigator.pop(context, p['id'] as String),
                ),
              if (day['kind'] == 'SHIFT')
                ListTile(
                  leading: Icon(
                    Icons.close,
                    color: Theme.of(context).colorScheme.error,
                  ),
                  title: Text(l.teamWeekClear),
                  onTap: () => Navigator.pop(context, ''),
                ),
            ],
          ),
        ),
      ),
    );
    if (picked == null || picked == day['policyId']) return;
    await _post({
      'action': 'set',
      'employeeId': person['id'],
      'date': day['date'],
      'policyId': picked.isEmpty ? null : picked,
    });
  }

  static String _hm(String locale, Object? hm) {
    final parts = '$hm'.split(':').map(int.tryParse).toList();
    if (parts.length < 2 || parts[0] == null || parts[1] == null) return '—';
    return formatTime(locale, DateTime(2000, 1, 1, parts[0]!, parts[1]!));
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    final end = DateTime(_start.year, _start.month, _start.day + 6);
    return Scaffold(
      appBar: AppBar(
        title: Text(l.teamWeekTitle),
        actions: [
          IconButton(
            key: const Key('team.week.copy'),
            tooltip: l.teamWeekCopy,
            icon: const Icon(Icons.copy_all_outlined),
            onPressed: _busy
                ? null
                : () async {
                    final ok = await showDialog<bool>(
                      context: context,
                      builder: (context) => AlertDialog(
                        title: Text(l.teamWeekCopy),
                        content: Text(l.teamWeekCopyBody),
                        actions: [
                          TextButton(
                            onPressed: () => Navigator.pop(context, false),
                            child: Text(l.cancel),
                          ),
                          FilledButton(
                            onPressed: () => Navigator.pop(context, true),
                            child: Text(l.teamWeekCopyYes),
                          ),
                        ],
                      ),
                    );
                    if (ok == true) {
                      await _post(
                        {'action': 'copy', 'start': _ymd(_start)},
                        done: (r) => l.teamWeekCopied(
                          _n(r['created']),
                          _n(r['skipped']),
                        ),
                      );
                    }
                  },
          ),
        ],
      ),
      body: Column(
        children: [
          DecoratedBox(
            decoration: BoxDecoration(
              border: Border(
                bottom: BorderSide(color: BrandTheme.of(context).rule),
              ),
            ),
            child: Column(
              children: [
                Row(
                  children: [
                    IconButton(
                      tooltip: l.teamWeekPrevious,
                      icon: const Icon(Icons.chevron_left),
                      onPressed: () => _move(-1),
                    ),
                    Expanded(
                      child: Text(
                        '${DateFormat.MMMd(locale).format(_start)} – ${DateFormat.MMMd(locale).format(end)}',
                        textAlign: TextAlign.center,
                        style: const TextStyle(fontWeight: FontWeight.w700),
                      ),
                    ),
                    IconButton(
                      tooltip: l.teamWeekNext,
                      icon: const Icon(Icons.chevron_right),
                      onPressed: () => _move(1),
                    ),
                  ],
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(Gap.s, 0, Gap.s, Gap.m),
                  child: Row(
                    children: [
                      for (var i = 0; i < 7; i++)
                        Expanded(child: _dayButton(context, locale, i)),
                    ],
                  ),
                ),
              ],
            ),
          ),
          if (_busy) const LinearProgressIndicator(minHeight: 2),
          Expanded(
            child: FutureBuilder<Json>(
              future: _future,
              builder: (context, snapshot) => AsyncBody<Json>(
                snapshot: snapshot,
                onRetry: () => _move(0),
                errorText: (e) => teamError(l, e),
                builder: (data) => _list(context, l, locale, data),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _dayButton(BuildContext context, String locale, int i) {
    final date = DateTime(_start.year, _start.month, _start.day + i);
    final scheme = Theme.of(context).colorScheme;
    final selected = i == _day;
    final today = _ymd(date) == _ymd(DateTime.now());
    return Semantics(
      selected: selected,
      button: true,
      child: InkWell(
        key: Key('team.day.$i'),
        borderRadius: BorderRadius.circular(Radii.m),
        onTap: () => setState(() => _day = i),
        child: Container(
          margin: const EdgeInsets.symmetric(horizontal: 2),
          padding: const EdgeInsets.symmetric(vertical: 6),
          decoration: BoxDecoration(
            color: selected ? scheme.primary : Colors.transparent,
            borderRadius: BorderRadius.circular(Radii.m),
            border: today && !selected
                ? Border.all(color: BrandTheme.of(context).now)
                : null,
          ),
          child: Column(
            children: [
              FittedBox(
                child: Text(
                  DateFormat.E(locale).format(date),
                  style: TextStyle(
                    fontSize: 12,
                    height: 1.4,
                    color: selected
                        ? scheme.onPrimary
                        : scheme.onSurfaceVariant,
                  ),
                ),
              ),
              Text(
                '${date.day}',
                style: TextStyle(
                  fontSize: 18,
                  height: 1.4,
                  fontWeight: FontWeight.w700,
                  color: selected ? scheme.onPrimary : scheme.onSurface,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _list(
    BuildContext context,
    AppLocalizations l,
    String locale,
    Json data,
  ) {
    final scheme = Theme.of(context).colorScheme;
    final people = _rows(data['employees']);
    final policies = _rows(data['policies']);
    final day = _rows(data['days'])[_day];
    final editable = day['editable'] == true;
    final planned = people
        .where((p) => _rows(p['days'])[_day]['kind'] == 'SHIFT')
        .length;
    return ListView(
      padding: pagePadding(context),
      children: [
        Text(
          l.teamWeekPlanned(planned, people.length),
          style: Theme.of(context).textTheme.titleMedium,
        ),
        if (day['holiday'] == true)
          Text(l.teamWeekHoliday, style: TextStyle(color: scheme.primary)),
        if (!editable)
          Text(
            l.teamWeekPast,
            style: TextStyle(color: scheme.onSurfaceVariant),
          ),
        const SizedBox(height: Gap.m),
        if (people.isEmpty)
          EmptyState(message: l.fileNoData)
        else
          SurfaceCard(
            padding: EdgeInsets.zero,
            child: Column(
              children: [
                for (final (index, person)
                    in people.take(_visible).indexed) ...[
                  if (index > 0) const Divider(height: 1),
                  Builder(
                    builder: (context) {
                      final cell = _rows(person['days'])[_day];
                      final kind = cell['kind'];
                      final canEdit =
                          editable &&
                          !_busy &&
                          person['self'] != true &&
                          (kind == 'NONE' || kind == 'SHIFT');
                      return ListTile(
                        key: Key('team.week.${person['id']}'),
                        onTap: canEdit
                            ? () => _pick(person, cell, policies)
                            : null,
                        leading: PersonAvatar(
                          person['name'] as String? ?? '',
                          size: 40,
                        ),
                        title: Text(
                          person['name'] as String? ?? '',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontWeight: FontWeight.w700),
                        ),
                        subtitle: Text(switch (kind) {
                          'SHIFT' =>
                            '${formatTime(locale, _at(cell['start']))} – ${formatTime(locale, _at(cell['end']))}',
                          'LEAVE' => l.teamStateLeave,
                          'DAY_OFF' => l.teamWeekDayOff,
                          _ => l.teamWeekNone,
                        }),
                        trailing: canEdit
                            ? Icon(
                                kind == 'SHIFT'
                                    ? Icons.edit_outlined
                                    : Icons.add_circle_outline,
                                color: scheme.primary,
                              )
                            : null,
                      );
                    },
                  ),
                ],
              ],
            ),
          ),
        if (people.length > _visible)
          TextButton(
            onPressed: () => setState(() => _visible += 100),
            child: Text(l.showMorePeople(people.length - _visible)),
          ),
      ],
    );
  }
}

// ----------------------------------------------------------------- Penalties

/// "إنذار ← ربع يوم ← يوم": one step of the policy, short.
String penaltyStep(AppLocalizations l, Object? days) {
  final d = days is num ? days.toDouble() : 0.0;
  if (d == 0) return l.stepWarning;
  if (d == 0.25) return l.stepQuarter;
  if (d == 0.5) return l.stepHalf;
  return d == d.roundToDouble() ? l.stepDays(d.toInt()) : '$d';
}

String penaltyDays(AppLocalizations l, Object? days) {
  final d = days is num ? days.toDouble() : 0.0;
  if (d == 0) return l.penaltyWarningOnly;
  return l.penaltyDeduct(penaltyStep(l, days));
}

/// Cases on my team, and recording a new one.
class TeamPenaltiesScreen extends StatefulWidget {
  const TeamPenaltiesScreen({super.key});

  @override
  State<TeamPenaltiesScreen> createState() => _TeamPenaltiesScreenState();
}

class _TeamPenaltiesScreenState extends State<TeamPenaltiesScreen> {
  Future<Json>? _future;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= savedFirst(() => _load(), () => _future, (fresh) {
      if (mounted) setState(() => _future = fresh);
    });
  }

  Future<Json> _load() =>
      AppScope.of(context).api.client.get('/api/mobile/manager/penalties');

  Future<void> _reload() async {
    final next = _load();
    setState(() => _future = next);
    await next;
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(l.teamPenaltiesTitle)),
      floatingActionButton: FloatingActionButton.extended(
        key: const Key('penalty.new'),
        icon: const Icon(Icons.add),
        label: Text(l.penaltyNew),
        onPressed: () async {
          final done = await _open<bool>(context, const PenaltyFormScreen());
          if (done == true && mounted) await _reload();
        },
      ),
      body: FutureBuilder<Json>(
        future: _future,
        builder: (context, snapshot) => RefreshIndicator(
          onRefresh: _reload,
          child: AsyncBody<Json>(
            snapshot: snapshot,
            onRetry: _reload,
            errorText: (e) => teamError(l, e),
            builder: (data) {
              final cases = _rows(data['cases']);
              return ListView(
                padding: pagePadding(context, bottom: 96),
                children: [
                  if (cases.isEmpty) EmptyState(message: l.penaltyNone),
                  for (final c in cases)
                    PenaltyCaseCard(data: c, title: c['employee'] as String?),
                ],
              );
            },
          ),
        ),
      ),
    );
  }
}

class PenaltyCaseCard extends StatelessWidget {
  const PenaltyCaseCard({
    super.key,
    required this.data,
    this.title,
    this.action,
  });

  final Json data;
  final String? title;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    final theme = Theme.of(context);
    final (label, color) = switch (data['status']) {
      'APPROVED' => (l.penaltyApproved, theme.colorScheme.error),
      'REJECTED' => (l.penaltyDropped, theme.colorScheme.onSurfaceVariant),
      _ => (l.penaltyPending, pendingColor(context)),
    };
    return SurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  title ?? data['title'] as String? ?? '',
                  style: theme.textTheme.titleMedium,
                ),
              ),
              Text(
                label,
                style: theme.textTheme.labelLarge?.copyWith(color: color),
              ),
            ],
          ),
          if (title != null) Text(data['title'] as String? ?? ''),
          const SizedBox(height: Gap.xs),
          Text(
            [
              formatDate(locale, DateTime.tryParse('${data['date']}')),
              l.penaltyNth(_n(data['occurrence'])),
              penaltyDays(l, data['days']),
            ].join(l.comma),
            style: theme.textTheme.bodySmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
          if ((data['details'] as String?)?.isNotEmpty == true) ...[
            const SizedBox(height: Gap.s),
            Text(data['details'] as String),
          ],
          if ((data['statement'] as String?)?.isNotEmpty == true) ...[
            const SizedBox(height: Gap.s),
            Text(l.penaltyStatementLabel, style: theme.textTheme.labelLarge),
            Text(data['statement'] as String),
          ],
          if ((data['decisionNotes'] as String?)?.isNotEmpty == true) ...[
            const SizedBox(height: Gap.s),
            Text(data['decisionNotes'] as String),
          ],
          if (action != null) ...[const SizedBox(height: Gap.m), action!],
        ],
      ),
    );
  }
}

/// Records a violation. The company's policy sets the penalty.
class PenaltyFormScreen extends StatefulWidget {
  const PenaltyFormScreen({super.key, this.employeeId});

  final String? employeeId;

  @override
  State<PenaltyFormScreen> createState() => _PenaltyFormScreenState();
}

class _PenaltyFormScreenState extends State<PenaltyFormScreen> {
  Future<(List<TeamMember>, List<Json>)>? _future;
  late String? _employee = widget.employeeId;
  String? _item;
  DateTime _date = DateTime.now();
  final _details = TextEditingController();
  ({int occurrence, Object? days})? _preview;
  bool _busy = false;
  String? _error;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= _load();
  }

  @override
  void dispose() {
    _details.dispose();
    super.dispose();
  }

  Future<(List<TeamMember>, List<Json>)> _load() async {
    final api = AppScope.of(context).api;
    final people = await api.team('');
    final data = await api.client.get('/api/mobile/manager/penalties');
    return (people, _rows(data['policy']));
  }

  Future<void> _refreshPreview() async {
    final employee = _employee;
    final item = _item;
    setState(() => _preview = null);
    if (employee == null || item == null) return;
    try {
      final r = await AppScope.of(context).api.client.get(
        '/api/mobile/manager/penalties?employee=$employee&item=$item&date=${_ymd(_date)}',
      );
      if (mounted && employee == _employee && item == _item) {
        setState(
          () => _preview = (occurrence: _n(r['occurrence']), days: r['days']),
        );
      }
    } on Object {
      // The preview is a courtesy; saving reports the real problem.
    }
  }

  Future<void> _save() async {
    final l = AppLocalizations.of(context);
    if (_employee == null || _item == null) {
      setState(() => _error = l.penaltyErrTitle);
      return;
    }
    final messenger = ScaffoldMessenger.of(context);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await AppScope.of(
        context,
      ).api.client.post('/api/mobile/manager/penalties', {
        'employeeId': _employee,
        'policyItemId': _item,
        'date': _ymd(_date),
        if (_details.text.trim().isNotEmpty) 'details': _details.text.trim(),
      });
      messenger.showSnackBar(SnackBar(content: Text(l.penaltySent)));
      if (mounted) Navigator.pop(context, true);
    } on Object catch (error) {
      if (mounted) setState(() => _error = teamError(l, error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    final arabic = Localizations.localeOf(context).languageCode == 'ar';
    return Scaffold(
      appBar: AppBar(title: Text(l.penaltyNew)),
      body: FutureBuilder<(List<TeamMember>, List<Json>)>(
        future: _future,
        builder: (context, snapshot) =>
            AsyncBody<(List<TeamMember>, List<Json>)>(
              snapshot: snapshot,
              onRetry: () => setState(() => _future = _load()),
              errorText: (e) => teamError(l, e),
              builder: (data) {
                final (people, policy) = data;
                if (policy.isEmpty) {
                  return ListView(
                    padding: pagePadding(context),
                    children: [EmptyState(message: l.penaltyNoPolicy)],
                  );
                }
                return ListView(
                  padding: pagePadding(context),
                  children: [
                    DropdownButtonFormField<String>(
                      key: const Key('penalty.employee'),
                      initialValue: people.any((p) => p.person.id == _employee)
                          ? _employee
                          : null,
                      isExpanded: true,
                      decoration: InputDecoration(labelText: l.penaltyEmployee),
                      items: [
                        for (final p in people)
                          DropdownMenuItem(
                            value: p.person.id,
                            child: Text(
                              p.person.display(arabic),
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                      ],
                      onChanged: (v) {
                        _employee = v;
                        _refreshPreview();
                      },
                    ),
                    const SizedBox(height: Gap.l),
                    DropdownButtonFormField<String>(
                      key: const Key('penalty.item'),
                      initialValue: _item,
                      isExpanded: true,
                      decoration: InputDecoration(
                        labelText: l.penaltyViolation,
                      ),
                      items: [
                        for (final p in policy)
                          DropdownMenuItem(
                            value: p['id'] as String,
                            child: Text(
                              p['title'] as String? ?? '',
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                      ],
                      onChanged: (v) {
                        _item = v;
                        _refreshPreview();
                      },
                    ),
                    const SizedBox(height: Gap.l),
                    OutlinedButton.icon(
                      onPressed: () async {
                        final now = DateTime.now();
                        final picked = await showDatePicker(
                          context: context,
                          initialDate: _date,
                          firstDate: DateTime(
                            now.year,
                            now.month,
                            now.day - 30,
                          ),
                          lastDate: now,
                        );
                        if (picked != null) {
                          _date = picked;
                          await _refreshPreview();
                        }
                      },
                      icon: const Icon(Icons.event_outlined),
                      label: Text(l.penaltyOn(formatDate(locale, _date))),
                    ),
                    const SizedBox(height: Gap.l),
                    TextField(
                      controller: _details,
                      maxLines: 3,
                      maxLength: 1000,
                      decoration: InputDecoration(labelText: l.penaltyDetails),
                    ),
                    if (_preview != null)
                      _Notice(
                        icon: Icons.gavel_outlined,
                        text: l.penaltyPreview(
                          _preview!.occurrence,
                          penaltyDays(l, _preview!.days),
                        ),
                      ),
                    const SizedBox(height: Gap.m),
                    Text(
                      l.penaltyHow,
                      style: TextStyle(
                        color: Theme.of(context).colorScheme.onSurfaceVariant,
                      ),
                    ),
                    const SizedBox(height: Gap.l),
                    if (_error != null) ...[
                      ErrorBanner(message: _error!),
                      const SizedBox(height: Gap.m),
                    ],
                    BigButton(
                      key: const Key('penalty.save'),
                      label: l.penaltySend,
                      icon: Icons.send,
                      busy: _busy,
                      onPressed: _save,
                    ),
                  ],
                );
              },
            ),
      ),
    );
  }
}

// ------------------------------------------------------ Every employee: rules

/// The company's penalty policy, public holidays, and my own cases.
class CompanyRulesScreen extends StatefulWidget {
  const CompanyRulesScreen({super.key});

  @override
  State<CompanyRulesScreen> createState() => _CompanyRulesScreenState();
}

class _CompanyRulesScreenState extends State<CompanyRulesScreen> {
  Future<Json>? _future;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= savedFirst(() => _load(), () => _future, (fresh) {
      if (mounted) setState(() => _future = fresh);
    });
  }

  Future<Json> _load() async {
    final client = AppScope.of(context).api.client;
    final results = await Future.wait([
      client.get('/api/mobile/me/penalties'),
      client.get('/api/mobile/me/investigations'),
    ]);
    return {...results[0], 'investigations': results[1]['items']};
  }

  Future<void> _reload() async {
    final next = _load();
    setState(() => _future = next);
    await next;
  }

  Future<void> _statement(Json c) async {
    final l = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    final controller = TextEditingController(
      text: c['statement'] as String? ?? '',
    );
    final text = await showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(l.penaltyYourSide),
        content: TextField(
          key: const Key('penalty.statement'),
          controller: controller,
          autofocus: true,
          maxLines: 5,
          maxLength: 2000,
          decoration: InputDecoration(hintText: l.penaltyYourSideHint),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: Text(l.cancel),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, controller.text),
            child: Text(l.send),
          ),
        ],
      ),
    );
    if (text == null || text.trim().length < 3 || !mounted) return;
    try {
      await AppScope.of(context).api.client.post('/api/mobile/me/penalties', {
        'id': c['id'],
        'statement': text.trim(),
      });
      messenger.showSnackBar(SnackBar(content: Text(l.penaltyYourSideSent)));
      if (mounted) await _reload();
    } on Object catch (error) {
      messenger.showSnackBar(SnackBar(content: Text(errorMessage(l, error))));
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    final arabic = Localizations.localeOf(context).languageCode == 'ar';
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(l.rulesTitle)),
      body: FutureBuilder<Json>(
        future: _future,
        builder: (context, snapshot) => RefreshIndicator(
          onRefresh: _reload,
          child: AsyncBody<Json>(
            snapshot: snapshot,
            onRetry: _reload,
            errorText: (e) => errorMessage(l, e),
            builder: (data) {
              final cases = _rows(data['cases']);
              final policy = _rows(data['policy']);
              final holidays = _rows(data['holidays']);
              final file = data['file'] as Json?;
              return ListView(
                padding: pagePadding(context),
                children: [
                  for (final i in _rows(data['investigations']))
                    MyInvestigationCard(data: i, onAnswered: _reload),
                  if (cases.isNotEmpty) ...[
                    SectionHeader(l.rulesMyCases),
                    for (final c in cases)
                      PenaltyCaseCard(
                        data: c,
                        action: c['status'] == 'PENDING'
                            ? FilledButton(
                                key: Key('penalty.answer.${c['id']}'),
                                onPressed: () => _statement(c),
                                child: Text(
                                  c['statement'] == null
                                      ? l.penaltyYourSide
                                      : l.penaltyYourSideEdit,
                                ),
                              )
                            : null,
                      ),
                  ],
                  SectionHeader(l.rulesPolicy),
                  if (file != null)
                    SurfaceCard(
                      onTap: () => showDocument(
                        context,
                        file['id'] as String,
                        file['mimeType'] as String? ?? '',
                      ),
                      child: Row(
                        children: [
                          Icon(
                            Icons.description_outlined,
                            color: theme.colorScheme.primary,
                          ),
                          const SizedBox(width: Gap.m),
                          Expanded(
                            child: Text(
                              l.rulesSignedFile,
                              style: theme.textTheme.titleSmall,
                            ),
                          ),
                          const Icon(Icons.chevron_right),
                        ],
                      ),
                    ),
                  if (policy.isEmpty && file == null)
                    EmptyState(message: l.rulesNoPolicy, compact: true),
                  if (policy.isNotEmpty)
                    SurfaceCard(
                      padding: const EdgeInsets.symmetric(vertical: Gap.s),
                      child: Column(
                        children: [
                          for (final (index, p) in policy.indexed) ...[
                            if (index > 0) const Divider(height: 1),
                            ListTile(
                              title: Text(
                                p['title'] as String? ?? '',
                                style: const TextStyle(
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                              subtitle: Text(
                                (p['steps'] as List? ?? const [])
                                    .map((s) => penaltyStep(l, s))
                                    .join(arabic ? ' ← ' : ' → '),
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                  if (holidays.isNotEmpty) ...[
                    SectionHeader(l.rulesHolidays),
                    SurfaceCard(
                      padding: const EdgeInsets.symmetric(vertical: Gap.s),
                      child: Column(
                        children: [
                          for (final h in holidays)
                            ListTile(
                              minTileHeight: 48,
                              title: Text(
                                (arabic ? h['nameAr'] as String? : null) ??
                                    h['name'] as String? ??
                                    '',
                              ),
                              trailing: Text(
                                [
                                  formatDate(
                                    locale,
                                    DateTime.tryParse('${h['date']}'),
                                  ),
                                  if (h['estimated'] == true) l.rulesEstimated,
                                ].join(l.comma),
                              ),
                            ),
                        ],
                      ),
                    ),
                  ],
                ],
              );
            },
          ),
        ),
      ),
    );
  }
}

// ------------------------------------------------------- Investigations

String _outcomeText(AppLocalizations l, Json data) => data['status'] == 'OPEN'
    ? l.investigationOpen
    : switch (data['outcome']) {
        'PENALTY' => l.investigationPenalty,
        'TERMINATION_REFERRAL' => l.investigationCourt,
        _ => l.investigationNoAction,
      };

/// My team's investigations. Statements stay with HR.
class TeamInvestigationsScreen extends StatefulWidget {
  const TeamInvestigationsScreen({super.key});

  @override
  State<TeamInvestigationsScreen> createState() =>
      _TeamInvestigationsScreenState();
}

class _TeamInvestigationsScreenState extends State<TeamInvestigationsScreen> {
  Future<Json>? _future;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= savedFirst(() => _load(), () => _future, (fresh) {
      if (mounted) setState(() => _future = fresh);
    });
  }

  Future<Json> _load() =>
      AppScope.of(context).api.client.get('/api/mobile/manager/investigations');

  Future<void> _reload() async {
    final next = _load();
    setState(() => _future = next);
    await next;
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(l.investigationsTitle)),
      floatingActionButton: FloatingActionButton.extended(
        key: const Key('investigation.new'),
        icon: const Icon(Icons.add),
        label: Text(l.investigationRefer),
        onPressed: () async {
          final done = await _open<bool>(
            context,
            const InvestigationFormScreen(),
          );
          if (done == true && mounted) await _reload();
        },
      ),
      body: FutureBuilder<Json>(
        future: _future,
        builder: (context, snapshot) => RefreshIndicator(
          onRefresh: _reload,
          child: AsyncBody<Json>(
            snapshot: snapshot,
            onRetry: _reload,
            errorText: (e) => teamError(l, e),
            builder: (data) {
              final items = _rows(data['items']);
              return ListView(
                padding: pagePadding(context, bottom: 96),
                children: [
                  if (items.isEmpty) EmptyState(message: l.investigationsNone),
                  for (final i in items)
                    SurfaceCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Expanded(
                                child: Text(
                                  i['employee'] as String? ?? '',
                                  style: theme.textTheme.titleMedium,
                                ),
                              ),
                              Text(
                                _outcomeText(l, i),
                                style: theme.textTheme.labelLarge?.copyWith(
                                  color: i['status'] == 'OPEN'
                                      ? pendingColor(context)
                                      : theme.colorScheme.onSurfaceVariant,
                                ),
                              ),
                            ],
                          ),
                          Text(i['title'] as String? ?? ''),
                          const SizedBox(height: Gap.xs),
                          Text(
                            '${l.investigationNumber(_n(i['number']))}${l.comma}${formatDate(locale, DateTime.tryParse('${i['date']}'))}',
                            style: theme.textTheme.bodySmall?.copyWith(
                              color: theme.colorScheme.onSurfaceVariant,
                            ),
                          ),
                          if (i['status'] == 'OPEN' &&
                              i['suspendedUntil'] != null)
                            Text(
                              l.investigationSuspended(
                                formatDate(
                                  locale,
                                  DateTime.tryParse('${i['suspendedUntil']}'),
                                ),
                              ),
                              style: theme.textTheme.bodySmall,
                            ),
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

/// Refers someone on my team; HR takes it from there.
class InvestigationFormScreen extends StatefulWidget {
  const InvestigationFormScreen({super.key, this.employeeId});

  final String? employeeId;

  @override
  State<InvestigationFormScreen> createState() =>
      _InvestigationFormScreenState();
}

class _InvestigationFormScreenState extends State<InvestigationFormScreen> {
  Future<List<TeamMember>>? _people;
  late String? _employee = widget.employeeId;
  DateTime _date = DateTime.now();
  final _title = TextEditingController();
  final _details = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _people ??= AppScope.of(context).api.team('');
  }

  @override
  void dispose() {
    _title.dispose();
    _details.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final l = AppLocalizations.of(context);
    if (_employee == null || _title.text.trim().length < 3) {
      setState(() => _error = l.investigationErrTitle);
      return;
    }
    final messenger = ScaffoldMessenger.of(context);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await AppScope.of(
        context,
      ).api.client.post('/api/mobile/manager/investigations', {
        'employeeId': _employee,
        'title': _title.text.trim(),
        'date': _ymd(_date),
        if (_details.text.trim().isNotEmpty) 'details': _details.text.trim(),
      });
      messenger.showSnackBar(SnackBar(content: Text(l.investigationSent)));
      if (mounted) Navigator.pop(context, true);
    } on Object catch (error) {
      if (mounted) setState(() => _error = teamError(l, error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    final arabic = Localizations.localeOf(context).languageCode == 'ar';
    return Scaffold(
      appBar: AppBar(title: Text(l.investigationRefer)),
      body: FutureBuilder<List<TeamMember>>(
        future: _people,
        builder: (context, snapshot) => AsyncBody<List<TeamMember>>(
          snapshot: snapshot,
          onRetry: () =>
              setState(() => _people = AppScope.of(context).api.team('')),
          errorText: (e) => teamError(l, e),
          builder: (people) => ListView(
            padding: pagePadding(context),
            children: [
              DropdownButtonFormField<String>(
                key: const Key('investigation.employee'),
                initialValue: people.any((p) => p.person.id == _employee)
                    ? _employee
                    : null,
                isExpanded: true,
                decoration: InputDecoration(labelText: l.penaltyEmployee),
                items: [
                  for (final p in people)
                    DropdownMenuItem(
                      value: p.person.id,
                      child: Text(
                        p.person.display(arabic),
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                ],
                onChanged: (v) => _employee = v,
              ),
              const SizedBox(height: Gap.l),
              TextField(
                key: const Key('investigation.title'),
                controller: _title,
                maxLength: 160,
                decoration: InputDecoration(
                  labelText: l.investigationSubject,
                  hintText: l.investigationSubjectHint,
                ),
              ),
              const SizedBox(height: Gap.s),
              OutlinedButton.icon(
                onPressed: () async {
                  final now = DateTime.now();
                  final picked = await showDatePicker(
                    context: context,
                    initialDate: _date,
                    firstDate: DateTime(now.year - 1, now.month, now.day),
                    lastDate: now,
                  );
                  if (picked != null && mounted) setState(() => _date = picked);
                },
                icon: const Icon(Icons.event_outlined),
                label: Text(l.investigationOn(formatDate(locale, _date))),
              ),
              const SizedBox(height: Gap.l),
              TextField(
                controller: _details,
                maxLines: 4,
                maxLength: 4000,
                decoration: InputDecoration(labelText: l.penaltyDetails),
              ),
              Text(
                l.investigationHow,
                style: TextStyle(
                  color: Theme.of(context).colorScheme.onSurfaceVariant,
                ),
              ),
              const SizedBox(height: Gap.l),
              if (_error != null) ...[
                ErrorBanner(message: _error!),
                const SizedBox(height: Gap.m),
              ],
              BigButton(
                key: const Key('investigation.save'),
                label: l.investigationSend,
                icon: Icons.send,
                busy: _busy,
                onPressed: _save,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// An investigation about me: the questions, my answers, and a place to write.
class MyInvestigationCard extends StatefulWidget {
  const MyInvestigationCard({
    super.key,
    required this.data,
    required this.onAnswered,
  });

  final Json data;
  final Future<void> Function() onAnswered;

  @override
  State<MyInvestigationCard> createState() => _MyInvestigationCardState();
}

class _MyInvestigationCardState extends State<MyInvestigationCard> {
  final _answer = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _answer.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final l = AppLocalizations.of(context);
    if (_answer.text.trim().length < 2) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await AppScope.of(context).api.client.post(
        '/api/mobile/me/investigations',
        {'id': widget.data['id'], 'text': _answer.text.trim()},
      );
      _answer.clear();
      if (mounted) await widget.onAnswered();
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
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final data = widget.data;
    final open = data['status'] == 'OPEN';
    return SurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            open
                ? l.investigationNumber(_n(data['number']))
                : '${l.investigationNumber(_n(data['number']))}${l.comma}${l.investigationClosed}',
            style: theme.textTheme.labelLarge?.copyWith(
              color: open ? pendingColor(context) : scheme.onSurfaceVariant,
            ),
          ),
          Text(
            data['title'] as String? ?? '',
            style: theme.textTheme.titleMedium,
          ),
          if (open && data['suspendedUntil'] != null)
            Text(
              l.investigationSuspended(
                formatDate(
                  locale,
                  DateTime.tryParse('${data['suspendedUntil']}'),
                ),
              ),
            ),
          const SizedBox(height: Gap.m),
          for (final e in _rows(data['entries']))
            Align(
              alignment: e['kind'] == 'ANSWER'
                  ? AlignmentDirectional.centerEnd
                  : AlignmentDirectional.centerStart,
              child: Container(
                margin: const EdgeInsets.only(bottom: Gap.s),
                padding: const EdgeInsets.all(Gap.m),
                constraints: const BoxConstraints(maxWidth: 300),
                decoration: BoxDecoration(
                  color: e['kind'] == 'ANSWER'
                      ? scheme.primaryContainer
                      : scheme.surfaceContainerHigh,
                  borderRadius: BorderRadius.circular(Radii.m),
                ),
                child: Text(e['text'] as String? ?? ''),
              ),
            ),
          if (open) ...[
            TextField(
              key: Key('investigation.answer.${data['id']}'),
              controller: _answer,
              minLines: 2,
              maxLines: 6,
              maxLength: 4000,
              decoration: InputDecoration(labelText: l.investigationAnswer),
            ),
            if (_error != null) ...[
              ErrorBanner(message: _error!),
              const SizedBox(height: Gap.s),
            ],
            FilledButton(
              onPressed: _busy ? null : _send,
              child: Text(l.investigationAnswerSend),
            ),
          ],
        ],
      ),
    );
  }
}

// ------------------------------------------------------------- Overtime log

/// Recorded overtime for the team, whether or not the company pays it.
class TeamOvertimeScreen extends StatefulWidget {
  const TeamOvertimeScreen({super.key});

  @override
  State<TeamOvertimeScreen> createState() => _TeamOvertimeScreenState();
}

class _TeamOvertimeScreenState extends State<TeamOvertimeScreen> {
  /// Null until the server says which payroll month is running.
  DateTime? _month;
  DateTime? _current;
  Future<Json>? _future;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= savedFirst(() => _load(), () => _future, (fresh) {
      if (mounted) setState(() => _future = fresh);
    });
  }

  Future<Json> _load() async {
    final month = _month;
    final data = await AppScope.of(context).api.client.get(
      '/api/mobile/manager/overtime',
      query: month == null ? null : {'month': _ymd(month).substring(0, 7)},
    );
    if (mounted && _month == null) {
      setState(() {
        _month = DateTime.tryParse('${data['month']}-01');
        _current = DateTime.tryParse('${data['current']}-01');
      });
    }
    return data;
  }

  Future<void> _reload() async {
    final next = _load();
    setState(() => _future = next);
    await next;
  }

  void _move(int by) {
    final month = _month;
    if (month == null) return;
    _month = DateTime(month.year, month.month + by);
    setState(() => _future = _load());
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    final theme = Theme.of(context);
    final month = _month;
    return Scaffold(
      appBar: AppBar(title: Text(l.overtimeLogTitle)),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: Gap.m),
            child: Row(
              children: [
                IconButton(
                  onPressed: () => _move(-1),
                  icon: const Icon(Icons.chevron_left),
                  tooltip: l.prevMonth,
                ),
                Expanded(
                  child: Text(
                    month == null ? '' : DateFormat.yMMMM(locale).format(month),
                    textAlign: TextAlign.center,
                    style: theme.textTheme.titleMedium,
                  ),
                ),
                IconButton(
                  onPressed: month == null || !month.isBefore(_current ?? month)
                      ? null
                      : () => _move(1),
                  icon: const Icon(Icons.chevron_right),
                  tooltip: l.nextMonth,
                ),
              ],
            ),
          ),
          Expanded(
            child: FutureBuilder<Json>(
              future: _future,
              builder: (context, snapshot) => RefreshIndicator(
                onRefresh: _reload,
                child: AsyncBody<Json>(
                  snapshot: snapshot,
                  onRetry: _reload,
                  errorText: (e) => teamError(l, e),
                  builder: (data) {
                    final people = _rows(data['people']);
                    return ListView(
                      padding: pagePadding(context),
                      children: [
                        SurfaceCard(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              if (_at(data['period']?['from']) case final from?)
                                if (_at(data['period']?['to']) case final to?)
                                  Text(
                                    l.periodRange(
                                      periodDay(context, from),
                                      periodDay(context, to),
                                    ),
                                    style: theme.textTheme.bodySmall,
                                  ),
                              Text(
                                minutesText(l, _n(data['totalMinutes'])),
                                style: theme.textTheme.headlineSmall,
                              ),
                              Text(
                                data['paid'] == false
                                    ? l.overtimeLogUnpaid
                                    : l.overtimeLogPaid,
                              ),
                            ],
                          ),
                        ),
                        if (people.isEmpty)
                          EmptyState(message: l.overtimeLogNone),
                        for (final p in people)
                          SurfaceCard(
                            padding: EdgeInsets.zero,
                            child: ExpansionTile(
                              shape: const Border(),
                              title: Text(
                                p['name'] as String? ?? '',
                                style: const TextStyle(
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                              subtitle: Text(minutesText(l, _n(p['minutes']))),
                              children: [
                                for (final d in _rows(p['days']))
                                  ListTile(
                                    dense: true,
                                    title: Text(
                                      formatDate(
                                        locale,
                                        DateTime.tryParse('${d['date']}'),
                                      ),
                                    ),
                                    trailing: Text(
                                      minutesText(l, _n(d['minutes'])),
                                    ),
                                  ),
                              ],
                            ),
                          ),
                      ],
                    );
                  },
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
