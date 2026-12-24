import 'dart:convert';

import 'package:intl/intl.dart' show DateFormat;
import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import 'app_scope.dart';
import 'document_picker.dart';
import 'fx.dart';
import 'messages.dart';
import 'tasks_screen.dart';
import 'theme.dart';
import 'widgets.dart';

typedef _Json = Map<String, dynamic>;

List<_Json> _maps(Object? value) =>
    (value as List? ?? []).whereType<_Json>().toList();

const taskWeekdays = [
  'SATURDAY',
  'SUNDAY',
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
];

/// "الأحد" for SUNDAY.
String weekdayName(String locale, String code) {
  // 3 January 2026 was a Saturday.
  final index = taskWeekdays.indexOf(code);
  if (index < 0) return code;
  return DateFormat.EEEE(locale).format(DateTime(2026, 1, 3 + index));
}

/// "17:00" in the phone's language.
String hmLabel(String locale, Object? hm) {
  final parts = '$hm'.split(':').map(int.tryParse).toList();
  if (parts.length < 2 || parts.contains(null)) return '$hm';
  return formatTime(locale, DateTime(2026, 1, 3, parts[0]!, parts[1]!));
}

String _ymd(DateTime d) => DateFormat('yyyy-MM-dd', 'en').format(d);

/// Asks for a name and creates a project; the new project's id and name.
Future<({String id, String name})?> newTaskProject(BuildContext context) =>
    showDialog<({String id, String name})>(
      context: context,
      builder: (_) => const _ProjectDialog(),
    );

class _ProjectDialog extends StatefulWidget {
  const _ProjectDialog();

  @override
  State<_ProjectDialog> createState() => _ProjectDialogState();
}

class _ProjectDialogState extends State<_ProjectDialog> {
  final _name = TextEditingController();
  DateTime? _due;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final l = AppLocalizations.of(context);
    final navigator = Navigator.of(context);
    final name = _name.text.trim();
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final result = await AppScope.of(context).api.client.post(
        '/api/mobile/manager/tasks/projects',
        {'name': name, 'dueOn': _due == null ? null : _ymd(_due!)},
      );
      navigator.pop((id: result['id'] as String, name: name));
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
    final locale = Localizations.localeOf(context).toLanguageTag();
    return AlertDialog(
      title: Text(l.projectNew),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          TextField(
            key: const Key('project.name'),
            controller: _name,
            maxLength: 120,
            decoration: InputDecoration(
              labelText: l.projectName,
              errorText: _error,
              counterText: '',
            ),
          ),
          const SizedBox(height: Gap.s),
          TextButton.icon(
            icon: const Icon(Icons.event_outlined),
            label: Text(
              _due == null
                  ? l.projectNoDue
                  : l.projectDue(formatDate(locale, _due)),
            ),
            onPressed: () async {
              final now = DateTime.now();
              final picked = await showDatePicker(
                context: context,
                initialDate: _due ?? now,
                firstDate: now,
                lastDate: DateTime(now.year + 2),
              );
              if (picked != null && mounted) setState(() => _due = picked);
            },
          ),
        ],
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: Text(l.cancel),
        ),
        FilledButton(
          key: const Key('project.save'),
          onPressed: _busy ? null : _save,
          child: Text(l.save),
        ),
      ],
    );
  }
}

/// Give a task to one or more people, or change one ([task]).
class TaskFormScreen extends StatefulWidget {
  const TaskFormScreen({super.key, this.task, this.employeeId, this.projectId});

  /// The task being changed; null for a new one.
  final Map<String, dynamic>? task;

  /// Already chosen for a new task.
  final String? employeeId;
  final String? projectId;

  @override
  State<TaskFormScreen> createState() => _TaskFormScreenState();
}

class _TaskFormScreenState extends State<TaskFormScreen> {
  Future<_Json>? _options;
  final _title = TextEditingController();
  final _details = TextEditingController();
  final _template = TextEditingController();
  final List<TextEditingController> _steps = [];
  final Set<String> _people = {};
  final List<PickedDocument> _files = [];
  String _priority = 'MEDIUM';
  DateTime? _day;
  TimeOfDay _time = const TimeOfDay(hour: 17, minute: 0);
  bool _photo = false;
  String? _project;
  String? _after;
  String? _repeat;
  final Set<String> _days = {};
  int _monthDay = 1;
  DateTime? _until;

  /// Projects made from this form, before the options are loaded again.
  final List<({String id, String name})> _newProjects = [];
  bool _busy = false;
  String? _error;

  _Json? get _task => widget.task;
  bool get _editing => widget.task != null;

  @override
  void initState() {
    super.initState();
    final task = _task;
    if (task != null) {
      _title.text = task['title'] as String? ?? '';
      _details.text = task['description'] as String? ?? '';
      _priority = task['priority'] as String? ?? 'MEDIUM';
      final person = task['assigneeEmployeeId'];
      if (person is String) _people.add(person);
      final project = task['project'];
      if (project is _Json) _project = project['id'] as String?;
      final day = task['dueYmd'];
      if (day is String) _day = DateTime.parse(day);
      final time = task['dueTime'];
      if (time is String) {
        final parts = time.split(':').map(int.parse).toList();
        _time = TimeOfDay(hour: parts[0], minute: parts[1]);
      }
    } else {
      if (widget.employeeId != null) _people.add(widget.employeeId!);
      _project = widget.projectId;
      final now = DateTime.now();
      // Today at five, or tomorrow when that has passed.
      _day = DateTime(now.year, now.month, now.day + (now.hour >= 16 ? 1 : 0));
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _options ??= _load();
  }

  Future<_Json> _load() async {
    final options = await AppScope.of(
      context,
    ).api.client.get('/api/mobile/manager/tasks/options');
    // Opened from someone's name, but they cannot receive tasks yet.
    final able = {
      for (final p in _maps(options['people']))
        if (p['hasLogin'] == true) p['id'],
    };
    if (mounted && !_editing && _people.any((id) => !able.contains(id))) {
      setState(() {
        _people.removeWhere((id) => !able.contains(id));
        _error = AppLocalizations.of(context).taskErrNoLogin;
      });
    }
    return options;
  }

  @override
  void dispose() {
    for (final c in [_title, _details, _template, ..._steps]) {
      c.dispose();
    }
    super.dispose();
  }

  void _useTemplate(_Json template) => setState(() {
    _title.text = template['title'] as String? ?? '';
    _details.text = template['description'] as String? ?? '';
    _priority = template['priority'] as String? ?? 'MEDIUM';
    _photo = template['requiresPhoto'] == true;
    for (final step in _steps) {
      step.dispose();
    }
    _steps
      ..clear()
      ..addAll([
        for (final label in template['checklist'] as List? ?? [])
          TextEditingController(text: '$label'),
      ]);
  });

  Future<void> _save() async {
    final l = AppLocalizations.of(context);
    final navigator = Navigator.of(context);
    final messenger = ScaffoldMessenger.of(context);
    final client = AppScope.of(context).api.client;
    final problem = _title.text.trim().isEmpty
        ? l.taskErrTitle
        : _people.isEmpty
        ? l.taskErrWho
        : _repeat == 'WEEKLY' && _days.isEmpty
        ? l.taskErrWeekdays
        : null;
    if (problem != null) {
      setState(() => _error = problem);
      return;
    }
    final day = _day;
    final time =
        '${_time.hour.toString().padLeft(2, '0')}:${_time.minute.toString().padLeft(2, '0')}';
    final common = <String, dynamic>{
      'title': _title.text.trim(),
      'description': _details.text.trim(),
      'priority': _priority,
      'dueYmd': day == null ? null : _ymd(day),
      'dueTime': time,
      'projectId': _repeat == null ? _project : null,
    };
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      if (_editing) {
        await client.post('/api/mobile/manager/tasks/${_task!['id']}', {
          ...common,
          'action': 'edit',
          'assigneeEmployeeId': _people.first,
        });
        messenger.showSnackBar(SnackBar(content: Text(l.taskSaved)));
      } else {
        final body = <String, dynamic>{
          ...common,
          'assigneeEmployeeIds': _people.toList(),
          'checklist': [
            for (final step in _steps)
              if (step.text.trim().isNotEmpty) step.text.trim(),
          ],
          'requiresPhoto': _photo,
          'dependsOnId': _repeat == null ? _after : null,
          'templateName': _template.text.trim(),
          if (_repeat != null)
            'repeat': {
              'frequency': _repeat,
              'weekdays': _days.toList(),
              'monthDay': _monthDay,
              'endYmd': _until == null ? null : _ymd(_until!),
            },
        };
        const path = '/api/mobile/manager/tasks';
        final result = _files.isEmpty || _repeat != null
            ? await client.post(path, body)
            : await client.postMultipartFiles(
                path,
                {'payload': jsonEncode(body)},
                fileField: 'documents',
                files: _files,
              );
        messenger.showSnackBar(
          SnackBar(
            content: Text(
              result['templateSaved'] == false
                  ? l.taskTemplateNotSaved
                  : l.taskSent,
            ),
          ),
        );
      }
      navigator.pop(true);
    } on Object catch (error) {
      if (mounted) setState(() => _error = taskErrorText(l, error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _pickPeople(List<_Json> people) async {
    final picked = await Navigator.of(context).push<Set<String>>(
      MaterialPageRoute<Set<String>>(
        fullscreenDialog: true,
        builder: (_) =>
            PeoplePicker(people: people, picked: _people, single: _editing),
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

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return FutureBuilder<_Json>(
      future: _options,
      builder: (context, snapshot) => Scaffold(
        appBar: AppBar(title: Text(_editing ? l.taskEdit : l.taskNew)),
        body: AsyncBody<_Json>(
          snapshot: snapshot,
          onRetry: () => setState(() => _options = _load()),
          errorText: (e) => taskErrorText(l, e),
          builder: (options) => _form(context, l, options),
        ),
        // Always in reach: the form is longer than the screen.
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
                        key: const Key('taskForm.save'),
                        label: _editing ? l.save : l.taskSend(_people.length),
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

  Widget _label(String text) => Padding(
    padding: const EdgeInsets.only(top: Gap.xl, bottom: Gap.s),
    child: Text(text, style: Theme.of(context).textTheme.titleMedium),
  );

  Widget _choice(String label, bool selected, VoidCallback onTap, {Key? key}) =>
      ChoiceChip(
        key: key,
        label: Text(label),
        selected: selected,
        onSelected: (_) => onTap(),
      );

  Widget _form(BuildContext context, AppLocalizations l, _Json options) {
    final theme = Theme.of(context);
    final muted = theme.textTheme.bodySmall?.copyWith(
      color: theme.colorScheme.onSurfaceVariant,
    );
    final locale = Localizations.localeOf(context).toLanguageTag();
    final people = _maps(options['people']);
    final templates = _maps(options['templates']);
    final openTasks = _maps(options['openTasks']);
    final current = _task?['project'];
    final projects = <String, String>{
      if (current is _Json) current['id'] as String: current['name'] as String,
      for (final p in _maps(options['projects']))
        p['id'] as String: p['name'] as String,
      for (final p in _newProjects) p.id: p.name,
    };
    final names = [
      for (final p in people)
        if (_people.contains(p['id'])) p['name'] as String,
    ];
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final tomorrow = DateTime(now.year, now.month, now.day + 1);
    final other = _day != null && _day != today && _day != tomorrow;

    return ListView(
      padding: pagePadding(context, top: Gap.s),
      children: [
        if (!_editing && templates.isNotEmpty) ...[
          DropdownButtonFormField<String>(
            key: const Key('taskForm.template'),
            isExpanded: true,
            decoration: InputDecoration(labelText: l.taskFromTemplate),
            items: [
              for (final t in templates)
                DropdownMenuItem(
                  value: t['id'] as String,
                  child: Text(
                    t['name'] as String,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
            ],
            onChanged: (id) =>
                _useTemplate(templates.firstWhere((t) => t['id'] == id)),
          ),
          const SizedBox(height: Gap.m),
        ],
        TextField(
          key: const Key('taskForm.title'),
          controller: _title,
          maxLength: 160,
          textInputAction: TextInputAction.next,
          style: theme.textTheme.titleMedium,
          decoration: InputDecoration(
            labelText: l.taskTitleField,
            hintText: l.taskTitleHint,
            counterText: '',
          ),
        ),
        _label(l.taskWho),
        OutlinedButton(
          key: const Key('taskForm.people'),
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
            child: Text(l.taskWhoEach, style: muted),
          ),
        _label(l.taskDue),
        Wrap(
          spacing: Gap.s,
          runSpacing: Gap.s,
          children: [
            _choice(
              l.taskDueToday,
              _day == today,
              () => setState(() => _day = today),
            ),
            _choice(
              l.taskDueTomorrow,
              _day == tomorrow,
              () => setState(() => _day = tomorrow),
            ),
            _choice(
              other ? formatDate(locale, _day) : l.taskDueOther,
              other,
              () async {
                final picked = await showDatePicker(
                  context: context,
                  initialDate: _day == null || _day!.isBefore(today)
                      ? today
                      : _day!,
                  firstDate: today,
                  lastDate: DateTime(now.year + 2),
                );
                if (picked != null && mounted) setState(() => _day = picked);
              },
              key: const Key('taskForm.date'),
            ),
            if (_repeat == null)
              _choice(
                l.taskNoDue,
                _day == null,
                () => setState(() => _day = null),
              ),
          ],
        ),
        if (_day != null || _repeat != null)
          Align(
            alignment: AlignmentDirectional.centerStart,
            child: TextButton.icon(
              key: const Key('taskForm.time'),
              icon: const Icon(Icons.schedule),
              label: Text(
                l.taskDueTime(
                  formatTime(
                    locale,
                    DateTime(2026, 1, 1, _time.hour, _time.minute),
                  ),
                ),
              ),
              onPressed: () async {
                final picked = await showTimePicker(
                  context: context,
                  initialTime: _time,
                );
                if (picked != null && mounted) setState(() => _time = picked);
              },
            ),
          ),
        _label(l.taskPriority),
        Wrap(
          spacing: Gap.s,
          runSpacing: Gap.s,
          children: [
            for (final p in const ['LOW', 'MEDIUM', 'HIGH', 'URGENT'])
              _choice(
                taskPriorityLabel(l, p),
                _priority == p,
                () => setState(() => _priority = p),
              ),
          ],
        ),
        const SizedBox(height: Gap.xl),
        TextField(
          key: const Key('taskForm.details'),
          controller: _details,
          minLines: 3,
          maxLines: 8,
          maxLength: 4000,
          decoration: InputDecoration(
            labelText: l.taskDetails,
            alignLabelWithHint: true,
            counterText: '',
          ),
        ),
        if (!_editing) ..._newOnly(context, l, locale, openTasks, projects),
        if (_editing) ...[
          const SizedBox(height: Gap.l),
          _projectField(l, projects),
        ],
      ],
    );
  }

  Widget _projectField(AppLocalizations l, Map<String, String> projects) => Row(
    children: [
      Expanded(
        child: DropdownButtonFormField<String?>(
          key: ValueKey('taskForm.project.$_project'),
          initialValue: projects.containsKey(_project) ? _project : null,
          isExpanded: true,
          decoration: InputDecoration(labelText: l.taskProject),
          items: [
            DropdownMenuItem(child: Text(l.taskProjectNone)),
            for (final p in projects.entries)
              DropdownMenuItem(
                value: p.key,
                child: Text(p.value, overflow: TextOverflow.ellipsis),
              ),
          ],
          onChanged: (v) => _project = v,
        ),
      ),
      IconButton(
        key: const Key('taskForm.newProject'),
        tooltip: l.projectNew,
        icon: const Icon(Icons.add),
        onPressed: () async {
          final made = await newTaskProject(context);
          if (made == null || !mounted) return;
          setState(() {
            _newProjects.add(made);
            _project = made.id;
          });
        },
      ),
    ],
  );

  List<Widget> _newOnly(
    BuildContext context,
    AppLocalizations l,
    String locale,
    List<_Json> openTasks,
    Map<String, String> projects,
  ) {
    final muted = Theme.of(context).textTheme.bodySmall?.copyWith(
      color: Theme.of(context).colorScheme.onSurfaceVariant,
    );
    return [
      _label(l.taskSteps),
      for (final (index, step) in _steps.indexed)
        Padding(
          padding: const EdgeInsets.only(bottom: Gap.s),
          child: Row(
            children: [
              Expanded(
                child: TextField(
                  key: ObjectKey(step),
                  controller: step,
                  maxLength: 200,
                  decoration: InputDecoration(
                    labelText: l.taskStepField(index + 1),
                    counterText: '',
                  ),
                ),
              ),
              IconButton(
                tooltip: MaterialLocalizations.of(context).deleteButtonTooltip,
                icon: const Icon(Icons.close),
                onPressed: () =>
                    setState(() => _steps.removeAt(index).dispose()),
              ),
            ],
          ),
        ),
      if (_steps.length < 30)
        Align(
          alignment: AlignmentDirectional.centerStart,
          child: TextButton.icon(
            key: const Key('taskForm.addStep'),
            icon: const Icon(Icons.add),
            label: Text(l.taskStepAdd),
            onPressed: () =>
                setState(() => _steps.add(TextEditingController())),
          ),
        ),
      SwitchListTile(
        key: const Key('taskForm.photo'),
        contentPadding: EdgeInsets.zero,
        value: _photo,
        onChanged: (v) => setState(() => _photo = v),
        title: Text(l.taskNeedsPhoto),
        subtitle: Text(l.taskNeedsPhotoHint),
      ),
      if (_repeat == null) ...[
        const SizedBox(height: Gap.s),
        for (final (index, file) in _files.indexed)
          ListTile(
            contentPadding: EdgeInsets.zero,
            leading: const Icon(Icons.attach_file),
            title: Text(file.name, overflow: TextOverflow.ellipsis),
            trailing: IconButton(
              tooltip: l.taskRemoveFile,
              icon: const Icon(Icons.close),
              onPressed: () => setState(() => _files.removeAt(index)),
            ),
          ),
        if (_files.length < 5)
          DocumentPickerCard(
            key: ValueKey('taskForm.files.${_files.length}'),
            title: l.taskAttach,
            required: false,
            value: null,
            onChanged: (file) {
              if (file != null) setState(() => _files.add(file));
            },
            onError: (message) => setState(() => _error = message),
          ),
      ],
      const SizedBox(height: Gap.l),
      ExpansionTile(
        key: const Key('taskForm.more'),
        initiallyExpanded: widget.projectId != null,
        tilePadding: EdgeInsets.zero,
        childrenPadding: const EdgeInsets.only(bottom: Gap.l),
        shape: Border(top: BorderSide(color: BrandTheme.of(context).rule)),
        collapsedShape: Border(
          top: BorderSide(color: BrandTheme.of(context).rule),
        ),
        expandedCrossAxisAlignment: CrossAxisAlignment.stretch,
        title: Text(l.taskMore, style: Theme.of(context).textTheme.titleMedium),
        children: [
          Text(l.taskRepeat, style: Theme.of(context).textTheme.titleSmall),
          const SizedBox(height: Gap.s),
          Wrap(
            spacing: Gap.s,
            runSpacing: Gap.s,
            children: [
              for (final (value, label) in [
                (null, l.taskRepeatNone),
                ('DAILY', l.taskRepeatDaily),
                ('WEEKLY', l.taskRepeatWeekly),
                ('MONTHLY', l.taskRepeatMonthly),
              ])
                _choice(label, _repeat == value, () {
                  setState(() => _repeat = value);
                }, key: Key('taskForm.repeat.$value')),
            ],
          ),
          if (_repeat == 'WEEKLY') ...[
            const SizedBox(height: Gap.m),
            Wrap(
              spacing: Gap.s,
              runSpacing: Gap.s,
              children: [
                for (final day in taskWeekdays)
                  FilterChip(
                    label: Text(weekdayName(locale, day)),
                    selected: _days.contains(day),
                    onSelected: (on) =>
                        setState(() => on ? _days.add(day) : _days.remove(day)),
                  ),
              ],
            ),
          ],
          if (_repeat == 'MONTHLY') ...[
            const SizedBox(height: Gap.m),
            DropdownButtonFormField<int>(
              initialValue: _monthDay,
              items: [
                for (var d = 1; d <= 28; d++)
                  DropdownMenuItem(
                    value: d,
                    child: Text(l.taskRepeatMonthDay(d)),
                  ),
              ],
              onChanged: (v) => _monthDay = v ?? 1,
            ),
          ],
          if (_repeat != null) ...[
            Row(
              children: [
                TextButton.icon(
                  icon: const Icon(Icons.event_outlined),
                  label: Text(
                    _until == null
                        ? l.taskRepeatForever
                        : l.taskRepeatUntil(formatDate(locale, _until)),
                  ),
                  onPressed: () async {
                    final now = DateTime.now();
                    final picked = await showDatePicker(
                      context: context,
                      initialDate: _until ?? now,
                      firstDate: now,
                      lastDate: DateTime(now.year + 3),
                    );
                    if (picked != null && mounted) {
                      setState(() => _until = picked);
                    }
                  },
                ),
                if (_until != null)
                  IconButton(
                    tooltip: l.taskRepeatForever,
                    icon: const Icon(Icons.close),
                    onPressed: () => setState(() => _until = null),
                  ),
              ],
            ),
            Text(l.taskRepeatNoFiles, style: muted),
          ] else ...[
            const SizedBox(height: Gap.l),
            _projectField(l, projects),
            if (openTasks.isNotEmpty) ...[
              const SizedBox(height: Gap.m),
              DropdownButtonFormField<String?>(
                key: const Key('taskForm.after'),
                initialValue: _after,
                isExpanded: true,
                decoration: InputDecoration(labelText: l.taskAfter),
                items: [
                  DropdownMenuItem(child: Text(l.taskAfterNone)),
                  for (final t in openTasks)
                    DropdownMenuItem(
                      value: t['id'] as String,
                      child: Text(
                        '${t['title']} (${t['assignee']})',
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                ],
                onChanged: (v) => _after = v,
              ),
            ],
          ],
          const SizedBox(height: Gap.m),
          TextField(
            controller: _template,
            maxLength: 80,
            decoration: InputDecoration(
              labelText: l.taskSaveTemplate,
              counterText: '',
            ),
          ),
        ],
      ),
    ];
  }
}

/// The manager's people, searchable. Returns the chosen ids.
class PeoplePicker extends StatefulWidget {
  const PeoplePicker({
    super.key,
    required this.people,
    required this.picked,
    this.single = false,
  });

  final List<Map<String, dynamic>> people;
  final Set<String> picked;

  /// Changing one task: choosing someone else moves it and closes the page.
  final bool single;

  @override
  State<PeoplePicker> createState() => _PeoplePickerState();
}

class _PeoplePickerState extends State<PeoplePicker> {
  late final Set<String> _picked = {...widget.picked};
  String _search = '';

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    // Nobody can approve their own task, so managers don't give themselves one.
    final people = widget.people.where((p) => p['me'] != true).toList();
    final needle = _search.trim().toLowerCase();
    final shown = needle.isEmpty
        ? people
        : people
              .where(
                (p) => [p['name'], p['nameEn'], p['code'], p['jobTitle']]
                    .whereType<String>()
                    .any((v) => v.toLowerCase().contains(needle)),
              )
              .toList();
    final able = [
      for (final p in shown)
        if (p['hasLogin'] == true) p['id'] as String,
    ];
    final all = able.isNotEmpty && able.every(_picked.contains);
    return Scaffold(
      appBar: AppBar(
        title: Text(l.taskWhoPick),
        actions: [
          if (!widget.single && able.isNotEmpty)
            TextButton(
              key: const Key('people.all'),
              onPressed: () => setState(
                () => all ? _picked.removeAll(able) : _picked.addAll(able),
              ),
              child: Text(all ? l.taskWhoNone : l.taskWhoAll),
            ),
        ],
      ),
      body: Column(
        children: [
          if (people.length > 8)
            Padding(
              padding: const EdgeInsets.fromLTRB(Gap.page, 0, Gap.page, Gap.s),
              child: TextField(
                key: const Key('people.search'),
                onChanged: (v) => setState(() => _search = v),
                decoration: InputDecoration(
                  hintText: l.taskWhoSearch,
                  prefixIcon: const Icon(Icons.search),
                ),
              ),
            ),
          Expanded(
            child: ListView(
              padding: pagePadding(context, top: Gap.s),
              children: [
                if (people.isEmpty) EmptyState(message: l.taskWhoEmpty),
                for (final p in shown)
                  SurfaceCard(
                    padding: EdgeInsets.zero,
                    child: CheckboxListTile(
                      key: Key('people.${p['id']}'),
                      value: _picked.contains(p['id']),
                      enabled: p['hasLogin'] == true,
                      onChanged: (on) {
                        final id = p['id'] as String;
                        if (widget.single) return Navigator.pop(context, {id});
                        setState(
                          () =>
                              on == true ? _picked.add(id) : _picked.remove(id),
                        );
                      },
                      title: Text(p['name'] as String),
                      subtitle: Text(
                        p['hasLogin'] == true
                            ? [
                                p['jobTitle'],
                                p['branch'],
                              ].whereType<String>().join(l.comma)
                            : l.taskWhoNoLogin,
                      ),
                    ),
                  ),
                if (people.any((p) => p['hasLogin'] != true))
                  Padding(
                    padding: const EdgeInsets.only(top: Gap.m),
                    child: Text(
                      l.taskWhoNoLoginHint,
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: Theme.of(context).colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
      bottomNavigationBar: widget.single || people.isEmpty
          ? null
          : SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(
                  Gap.page,
                  Gap.s,
                  Gap.page,
                  Gap.m,
                ),
                child: BigButton(
                  key: const Key('people.done'),
                  label: l.taskWhoDone(_picked.length),
                  onPressed: () => Navigator.pop(context, _picked),
                ),
              ),
            ),
    );
  }
}
