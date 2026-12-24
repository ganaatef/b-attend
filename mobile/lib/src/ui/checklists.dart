import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import 'app_scope.dart';
import 'fx.dart';
import 'messages.dart';
import 'task_form.dart';
import 'tasks_screen.dart';
import 'theme.dart';
import 'widgets.dart';

typedef _Json = Map<String, dynamic>;

List<_Json> _maps(Object? value) =>
    (value as List? ?? []).whereType<_Json>().toList();

class _Bar extends StatelessWidget {
  const _Bar({required this.done, required this.total});
  final int done;
  final int total;

  @override
  Widget build(BuildContext context) => ClipRRect(
    borderRadius: BorderRadius.circular(4),
    child: TweenAnimationBuilder<double>(
      tween: Tween(end: total == 0 ? 0 : done / total),
      duration: const Duration(milliseconds: 250),
      builder: (context, value, _) => LinearProgressIndicator(
        value: value,
        minHeight: 6,
        color: done == total
            ? approvedColor(context)
            : Theme.of(context).colorScheme.primary,
        backgroundColor: BrandTheme.of(context).rule,
      ),
    ),
  );
}

/// The employee's checklist for today, ticked in place. A tick shows at once
/// and goes back if the server refuses it.
class ChecklistCard extends StatefulWidget {
  const ChecklistCard({super.key, required this.list});

  final Map<String, dynamic> list;

  @override
  State<ChecklistCard> createState() => _ChecklistCardState();
}

class _ChecklistCardState extends State<ChecklistCard> {
  late Map<String, bool> _done = _read();
  final Set<String> _sending = {};

  Map<String, bool> _read() => {
    for (final item in _maps(widget.list['items']))
      item['id'] as String: item['done'] == true,
  };

  @override
  void didUpdateWidget(ChecklistCard old) {
    super.didUpdateWidget(old);
    if (!identical(old.list, widget.list)) {
      final waiting = {for (final id in _sending) id: ?_done[id]};
      _done = {..._read(), ...waiting};
    }
  }

  Future<void> _tick(String id, bool done) async {
    final l = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    setState(() {
      _done[id] = done;
      _sending.add(id);
    });
    try {
      await AppScope.of(context).api.client.post(
        '/api/mobile/tasks/${widget.list['id']}',
        {'action': 'check', 'itemId': id, 'done': done},
      );
    } on Object catch (error) {
      if (mounted) setState(() => _done[id] = !done);
      messenger.showSnackBar(SnackBar(content: Text(taskErrorText(l, error))));
    } finally {
      if (mounted) setState(() => _sending.remove(id));
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final items = _maps(widget.list['items']);
    final done = items.where((i) => _done[i['id']] == true).length;
    final all = done == items.length;
    return SurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  widget.list['title'] as String? ?? '',
                  style: theme.textTheme.titleMedium,
                ),
              ),
              Text('$done/${items.length}', style: theme.textTheme.titleMedium),
            ],
          ),
          const SizedBox(height: Gap.s),
          _Bar(done: done, total: items.length),
          const SizedBox(height: Gap.s),
          for (final item in items)
            CheckboxListTile(
              key: Key('list.item.${item['id']}'),
              contentPadding: EdgeInsets.zero,
              visualDensity: VisualDensity.compact,
              controlAffinity: ListTileControlAffinity.leading,
              value: _done[item['id']] ?? false,
              onChanged: _sending.contains(item['id'])
                  ? null
                  : (on) => _tick(item['id'] as String, on ?? false),
              title: Text(
                item['label'] as String? ?? '',
                style: theme.textTheme.bodyLarge?.copyWith(
                  color: _done[item['id']] == true
                      ? theme.colorScheme.onSurfaceVariant
                      : null,
                ),
              ),
            ),
          if (all)
            Text(
              l.checklistAllDone,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: approvedColor(context),
                fontWeight: FontWeight.w600,
              ),
            ),
        ],
      ),
    );
  }
}

/// Managers: the checklists of their people (or of one), with today's progress.
class TeamChecklistsScreen extends StatefulWidget {
  const TeamChecklistsScreen({super.key, this.employeeId, this.employeeName});

  final String? employeeId;
  final String? employeeName;

  @override
  State<TeamChecklistsScreen> createState() => _TeamChecklistsScreenState();
}

class _TeamChecklistsScreenState extends State<TeamChecklistsScreen> {
  Future<_Json>? _future;

  Future<_Json> _load() => AppScope.of(context).api.client.get(
    '/api/mobile/manager/checklists'
    '${widget.employeeId == null ? '' : '?employeeId=${widget.employeeId}'}',
  );

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= _load();
  }

  Future<void> _reload() async {
    final next = _load();
    setState(() => _future = next);
    await next;
  }

  Future<void> _go(Widget page) async {
    await Navigator.of(
      context,
    ).push(MaterialPageRoute<void>(builder: (_) => page));
    if (mounted) await _reload();
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final muted = theme.textTheme.bodyMedium?.copyWith(
      color: theme.colorScheme.onSurfaceVariant,
    );
    return Scaffold(
      appBar: AppBar(title: Text(widget.employeeName ?? l.checklistsTitle)),
      floatingActionButton: FloatingActionButton.extended(
        key: const Key('checklists.add'),
        onPressed: () =>
            _go(ChecklistFormScreen(employeeId: widget.employeeId)),
        icon: const Icon(Icons.add),
        label: Text(l.checklistNew),
      ),
      body: FutureBuilder<_Json>(
        future: _future,
        builder: (context, snapshot) => AsyncBody<_Json>(
          snapshot: snapshot,
          onRetry: _reload,
          errorText: (e) => taskErrorText(l, e),
          builder: (data) {
            final items = _maps(data['items']);
            return RefreshIndicator(
              onRefresh: _reload,
              child: ListView(
                padding: pagePadding(
                  context,
                  top: Gap.m,
                ).add(const EdgeInsets.only(bottom: 88)),
                children: [
                  if (items.isEmpty) EmptyState(message: l.checklistsEmpty),
                  for (final c in items)
                    SurfaceCard(
                      key: Key('checklist.${c['id']}'),
                      onTap: () =>
                          _go(ChecklistDetailScreen(id: c['id'] as String)),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Row(
                            children: [
                              Expanded(
                                child: Text(
                                  '${(c['employee'] as _Json)['name']}',
                                  style: theme.textTheme.titleMedium,
                                ),
                              ),
                              Text(
                                _state(l, c),
                                style: theme.textTheme.titleSmall?.copyWith(
                                  color: _todayOf(c)?['state'] == 'DONE'
                                      ? approvedColor(context)
                                      : null,
                                ),
                              ),
                            ],
                          ),
                          Text('${c['title']}', style: muted),
                          if (_todayOf(c) case final today?) ...[
                            const SizedBox(height: Gap.s),
                            _Bar(
                              done: today['done'] as int,
                              total: today['total'] as int,
                            ),
                          ],
                        ],
                      ),
                    ),
                ],
              ),
            );
          },
        ),
      ),
    );
  }

  static _Json? _todayOf(_Json c) =>
      c['active'] == true ? c['today'] as _Json? : null;

  static String _state(AppLocalizations l, _Json c) {
    if (c['active'] != true) return l.checklistStopped;
    final today = _todayOf(c);
    if (today == null) return l.checklistNoToday;
    return today['state'] == 'DONE'
        ? l.checklistDone
        : '${today['done']}/${today['total']}';
  }
}

/// Managers: one checklist, today and the last two weeks.
class ChecklistDetailScreen extends StatefulWidget {
  const ChecklistDetailScreen({super.key, required this.id});

  final String id;

  @override
  State<ChecklistDetailScreen> createState() => _ChecklistDetailScreenState();
}

class _ChecklistDetailScreenState extends State<ChecklistDetailScreen> {
  Future<_Json>? _future;
  bool _busy = false;

  String get _path => '/api/mobile/manager/checklists/${widget.id}';

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= AppScope.of(context).api.client.get(_path);
  }

  Future<void> _reload() async {
    final next = AppScope.of(context).api.client.get(_path);
    setState(() => _future = next);
    await next;
  }

  Future<void> _setActive(bool active) async {
    final l = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    final client = AppScope.of(context).api.client;
    if (!active) {
      final sure = await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
          title: Text(l.checklistStop),
          content: Text(l.checklistStopAsk),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context),
              child: Text(l.cancel),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(context, true),
              child: Text(l.checklistStop),
            ),
          ],
        ),
      );
      if (sure != true || !mounted) return;
    }
    setState(() => _busy = true);
    try {
      await client.post(_path, {'action': active ? 'resume' : 'stop'});
      if (mounted) await _reload();
    } on Object catch (error) {
      messenger.showSnackBar(SnackBar(content: Text(taskErrorText(l, error))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    final muted = theme.textTheme.bodyMedium?.copyWith(
      color: theme.colorScheme.onSurfaceVariant,
    );
    return Scaffold(
      appBar: AppBar(title: Text(l.checklistsOne)),
      body: FutureBuilder<_Json>(
        future: _future,
        builder: (context, snapshot) => AsyncBody<_Json>(
          snapshot: snapshot,
          onRetry: _reload,
          errorText: (e) => taskErrorText(l, e),
          builder: (data) {
            final c = data['item'] as _Json;
            final active = c['active'] == true;
            final today = active ? c['today'] as _Json? : null;
            final history = _maps(c['history']);
            return ListView(
              padding: pagePadding(context, top: Gap.m),
              children: [
                Text(
                  '${(c['employee'] as _Json)['name']}',
                  style: theme.textTheme.headlineSmall,
                ),
                Text(
                  '${c['title']} · '
                  '${l.checklistDue(hmLabel(locale, c['dueTime']))}',
                  style: muted,
                ),
                const SizedBox(height: Gap.m),
                if (active && c['lastError'] != null) ...[
                  ErrorBanner(message: l.checklistNeedsManager),
                  const SizedBox(height: Gap.m),
                ],
                SurfaceCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              l.checklistToday,
                              style: theme.textTheme.titleMedium,
                            ),
                          ),
                          if (today != null)
                            Text(
                              '${today['done']}/${today['total']}',
                              style: theme.textTheme.titleMedium,
                            ),
                        ],
                      ),
                      const SizedBox(height: Gap.s),
                      if (today == null)
                        Text(
                          active ? l.checklistNoToday : l.checklistStopped,
                          style: muted,
                        )
                      else ...[
                        _Bar(
                          done: today['done'] as int,
                          total: today['total'] as int,
                        ),
                        const SizedBox(height: Gap.m),
                        for (final item in _maps(today['items']))
                          Padding(
                            padding: const EdgeInsets.only(bottom: Gap.s),
                            child: Row(
                              children: [
                                Icon(
                                  item['done'] == true
                                      ? Icons.check_circle
                                      : Icons.circle_outlined,
                                  size: 20,
                                  color: item['done'] == true
                                      ? approvedColor(context)
                                      : theme.colorScheme.onSurfaceVariant,
                                ),
                                const SizedBox(width: Gap.s),
                                Expanded(child: Text('${item['label']}')),
                                if (taskDate(item['doneAt']) case final at?)
                                  Text(formatTime(locale, at), style: muted),
                              ],
                            ),
                          ),
                      ],
                    ],
                  ),
                ),
                SectionHeader(l.checklistHistory),
                if (history.isEmpty) Text(l.checklistNoHistory, style: muted),
                for (final day in history)
                  Padding(
                    padding: const EdgeInsets.only(bottom: Gap.m),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Text(
                                formatDate(
                                  locale,
                                  DateTime.parse(day['ymd'] as String),
                                ),
                                style: theme.textTheme.titleSmall,
                              ),
                            ),
                            Text(
                              '${day['done']}/${day['total']}',
                              style: theme.textTheme.titleSmall?.copyWith(
                                color: day['state'] == 'DONE'
                                    ? approvedColor(context)
                                    : theme.colorScheme.error,
                              ),
                            ),
                          ],
                        ),
                        if ((day['done'] as int) < (day['total'] as int))
                          Text(
                            l.checklistMissed(
                              [
                                for (final item in _maps(day['items']))
                                  if (item['done'] != true) '${item['label']}',
                              ].join(l.comma),
                            ),
                            style: muted,
                          ),
                      ],
                    ),
                  ),
                const SizedBox(height: Gap.xl),
                BigButton(
                  key: const Key('checklist.edit'),
                  label: l.checklistEdit,
                  onPressed: () async {
                    final saved = await Navigator.of(context).push<bool>(
                      MaterialPageRoute<bool>(
                        builder: (_) => ChecklistFormScreen(checklist: c),
                      ),
                    );
                    if (saved == true && mounted) await _reload();
                  },
                ),
                const SizedBox(height: Gap.s),
                TextButton(
                  key: const Key('checklist.active'),
                  onPressed: _busy ? null : () => _setActive(!active),
                  child: Text(active ? l.checklistStop : l.checklistResume),
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}

/// A new checklist for one or more people, or changes to one ([checklist]).
class ChecklistFormScreen extends StatefulWidget {
  const ChecklistFormScreen({super.key, this.employeeId, this.checklist});

  final String? employeeId;
  final Map<String, dynamic>? checklist;

  @override
  State<ChecklistFormScreen> createState() => _ChecklistFormScreenState();
}

class _ChecklistFormScreenState extends State<ChecklistFormScreen> {
  late final _title = TextEditingController(
    text: widget.checklist?['title'] as String?,
  );
  late final List<TextEditingController> _items = [
    for (final label in widget.checklist?['items'] as List? ?? ['', '', ''])
      TextEditingController(text: '$label'),
  ];
  late final Set<String> _people = {?widget.employeeId};

  /// All seven: every working day.
  late final Set<String> _days = {
    ...(widget.checklist?['weekdays'] as List? ?? []).cast<String>(),
  };
  late TimeOfDay _due = _parse(widget.checklist?['dueTime']);
  Future<_Json>? _options;
  bool _busy = false;
  String? _error;

  bool get _editing => widget.checklist != null;

  static TimeOfDay _parse(Object? hm) {
    final parts = '$hm'.split(':').map(int.tryParse).toList();
    return parts.length == 2 && !parts.contains(null)
        ? TimeOfDay(hour: parts[0]!, minute: parts[1]!)
        : const TimeOfDay(hour: 23, minute: 59);
  }

  @override
  void initState() {
    super.initState();
    if (_days.isEmpty) _days.addAll(taskWeekdays);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _options ??= _editing
        ? Future.value(const {})
        : AppScope.of(
            context,
          ).api.client.get('/api/mobile/manager/tasks/options');
  }

  @override
  void dispose() {
    for (final c in [_title, ..._items]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _pickPeople(List<_Json> people) async {
    final picked = await Navigator.of(context).push<Set<String>>(
      MaterialPageRoute<Set<String>>(
        fullscreenDialog: true,
        builder: (_) => PeoplePicker(people: people, picked: _people),
      ),
    );
    if (picked == null || !mounted) return;
    setState(() {
      _people
        ..clear()
        ..addAll(picked);
      _error = null;
    });
  }

  Future<void> _save() async {
    final l = AppLocalizations.of(context);
    final navigator = Navigator.of(context);
    final messenger = ScaffoldMessenger.of(context);
    final items = [
      for (final item in _items)
        if (item.text.trim().isNotEmpty) item.text.trim(),
    ];
    final problem = !_editing && _people.isEmpty
        ? l.taskErrWho
        : _title.text.trim().isEmpty
        ? l.checklistErrName
        : items.isEmpty
        ? l.checklistErrItems
        : _days.isEmpty
        ? l.taskErrWeekdays
        : null;
    if (problem != null) {
      setState(() => _error = problem);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    String two(int n) => n.toString().padLeft(2, '0');
    try {
      await AppScope.of(context).api.client.post(
        _editing
            ? '/api/mobile/manager/checklists/${widget.checklist!['id']}'
            : '/api/mobile/manager/checklists',
        {
          if (_editing) 'action': 'edit',
          'title': _title.text.trim(),
          'items': items,
          'weekdays': _days.length == 7 ? <String>[] : _days.toList(),
          'dueTime': '${two(_due.hour)}:${two(_due.minute)}',
          if (!_editing) 'assigneeEmployeeIds': _people.toList(),
        },
      );
      messenger.showSnackBar(SnackBar(content: Text(l.checklistSaved)));
      navigator.pop(true);
    } on Object catch (error) {
      if (mounted) {
        setState(() {
          _busy = false;
          _error = taskErrorText(l, error);
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return FutureBuilder<_Json>(
      future: _options,
      builder: (context, snapshot) => Scaffold(
        appBar: AppBar(
          title: Text(_editing ? l.checklistEdit : l.checklistNew),
        ),
        body: AsyncBody<_Json>(
          snapshot: snapshot,
          onRetry: () => setState(() {
            _options = null;
            didChangeDependencies();
          }),
          errorText: (e) => taskErrorText(l, e),
          builder: (options) => _form(l, _maps(options['people'])),
        ),
        bottomNavigationBar: !snapshot.hasData
            ? null
            : SafeArea(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(
                    Gap.page,
                    Gap.s,
                    Gap.page,
                    Gap.m,
                  ),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      if (_error != null) ...[
                        ErrorBanner(message: _error!),
                        const SizedBox(height: Gap.s),
                      ],
                      BigButton(
                        key: const Key('checklist.save'),
                        label: l.save,
                        busy: _busy,
                        onPressed: _save,
                      ),
                    ],
                  ),
                ),
              ),
      ),
    );
  }

  Widget _form(AppLocalizations l, List<_Json> people) {
    final theme = Theme.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    final muted = theme.textTheme.bodySmall?.copyWith(
      color: theme.colorScheme.onSurfaceVariant,
    );
    final names = [
      for (final p in people)
        if (_people.contains(p['id'])) p['name'] as String,
    ];
    Widget label(String text) => Padding(
      padding: const EdgeInsets.only(top: Gap.xl, bottom: Gap.s),
      child: Text(text, style: theme.textTheme.titleMedium),
    );
    return ListView(
      padding: pagePadding(context, top: Gap.s),
      children: [
        TextField(
          key: const Key('checklist.title'),
          controller: _title,
          maxLength: 160,
          decoration: InputDecoration(
            labelText: l.checklistName,
            hintText: l.checklistNameHint,
            counterText: '',
          ),
        ),
        if (!_editing) ...[
          label(l.taskWho),
          OutlinedButton(
            key: const Key('checklist.people'),
            style: OutlinedButton.styleFrom(
              alignment: AlignmentDirectional.centerStart,
            ),
            onPressed: () => _pickPeople(people),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    names.isEmpty
                        ? l.taskWhoPick
                        : names.length <= 3
                        ? names.join(l.comma)
                        : l.taskWhoCount(names.length),
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
                const Icon(Icons.chevron_right, size: 20),
              ],
            ),
          ),
          if (names.length > 1)
            Padding(
              padding: const EdgeInsets.only(top: Gap.xs),
              child: Text(l.checklistEach, style: muted),
            ),
        ],
        label(l.checklistItems),
        for (final (index, item) in _items.indexed)
          Padding(
            padding: const EdgeInsets.only(bottom: Gap.s),
            child: Row(
              children: [
                Expanded(
                  child: TextField(
                    key: ObjectKey(item),
                    controller: item,
                    maxLength: 200,
                    textInputAction: TextInputAction.next,
                    decoration: InputDecoration(
                      labelText: l.checklistItem(index + 1),
                      counterText: '',
                    ),
                  ),
                ),
                IconButton(
                  tooltip: MaterialLocalizations.of(
                    context,
                  ).deleteButtonTooltip,
                  icon: const Icon(Icons.close),
                  onPressed: () =>
                      setState(() => _items.removeAt(index).dispose()),
                ),
              ],
            ),
          ),
        if (_items.length < 30)
          Align(
            alignment: AlignmentDirectional.centerStart,
            child: TextButton.icon(
              key: const Key('checklist.addItem'),
              icon: const Icon(Icons.add),
              label: Text(l.checklistAddItem),
              onPressed: () =>
                  setState(() => _items.add(TextEditingController())),
            ),
          ),
        label(l.checklistDays),
        Wrap(
          spacing: Gap.s,
          runSpacing: Gap.s,
          children: [
            for (final day in taskWeekdays)
              FilterChip(
                showCheckmark: false,
                label: Text(weekdayName(locale, day)),
                selected: _days.contains(day),
                onSelected: (on) =>
                    setState(() => on ? _days.add(day) : _days.remove(day)),
              ),
          ],
        ),
        const SizedBox(height: Gap.xs),
        Text(l.checklistDaysHint, style: muted),
        const SizedBox(height: Gap.m),
        Align(
          alignment: AlignmentDirectional.centerStart,
          child: TextButton.icon(
            key: const Key('checklist.due'),
            icon: const Icon(Icons.schedule),
            label: Text(
              l.checklistDue(
                formatTime(
                  locale,
                  DateTime(2026, 1, 1, _due.hour, _due.minute),
                ),
              ),
            ),
            onPressed: () async {
              final picked = await showTimePicker(
                context: context,
                initialTime: _due,
              );
              if (picked != null && mounted) setState(() => _due = picked);
            },
          ),
        ),
      ],
    );
  }
}
