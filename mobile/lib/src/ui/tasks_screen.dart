import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import '../api/api_client.dart';
import 'app_scope.dart';
import 'document_picker.dart';
import 'fx.dart';
import 'messages.dart';
import 'theme.dart';
import 'widgets.dart';

String taskStatusLabel(AppLocalizations l, String? code) => switch (code) {
  'IN_PROGRESS' => l.taskStatus_IN_PROGRESS,
  'SUBMITTED' => l.taskStatus_SUBMITTED,
  'CHANGES_REQUESTED' => l.taskStatus_CHANGES_REQUESTED,
  'COMPLETED' => l.taskStatus_COMPLETED,
  'NOT_COMPLETED' => l.taskStatus_NOT_COMPLETED,
  'CANCELLED' => l.taskStatus_CANCELLED,
  _ => l.taskStatus_ASSIGNED,
};

String taskPriorityLabel(AppLocalizations l, String? code) => switch (code) {
  'LOW' => l.taskPriority_LOW,
  'HIGH' => l.taskPriority_HIGH,
  'URGENT' => l.taskPriority_URGENT,
  _ => l.taskPriority_MEDIUM,
};

String taskEventLabel(AppLocalizations l, String? code) => switch (code) {
  'CREATED' => l.taskEvent_CREATED,
  'STARTED' => l.taskEvent_STARTED,
  'SUBMITTED' => l.taskEvent_SUBMITTED,
  'APPROVED' => l.taskEvent_APPROVED,
  'CHANGES_REQUESTED' => l.taskEvent_CHANGES_REQUESTED,
  'CANCELLED' => l.taskEvent_CANCELLED,
  'REMINDED' => l.taskEvent_REMINDED,
  'CHECKLIST' => l.taskEvent_CHECKLIST,
  _ => l.taskEvent_COMMENTED,
};

String taskErrorText(AppLocalizations l, Object error) {
  if (error is ApiException) {
    switch (error.code) {
      case 'COMMENT_REQUIRED':
        return l.taskErrCommentRequired;
      case 'CHECKLIST_INCOMPLETE':
        return l.taskErrChecklist;
      case 'PHOTO_REQUIRED':
        return l.taskErrPhoto;
      case 'TOO_MANY_FILES':
        return l.taskErrTooManyFiles;
      case 'INVALID_TRANSITION':
      case 'CONFLICT':
        return l.taskErrChanged;
      case 'NOT_FOUND':
        return l.taskErrNotFound;
    }
  }
  return errorMessage(l, error);
}

Color _statusColor(BuildContext context, String? status) => switch (status) {
  'COMPLETED' => approvedColor(context),
  'SUBMITTED' || 'CHANGES_REQUESTED' => pendingColor(context),
  'NOT_COMPLETED' => Theme.of(context).colorScheme.error,
  'CANCELLED' => Theme.of(context).colorScheme.outline,
  _ => Theme.of(context).colorScheme.primary,
};

DateTime? _date(Object? value) =>
    value is String ? DateTime.tryParse(value)?.toLocal() : null;

/// The employee's tasks: open first, then the recently closed ones.
class MyTasksScreen extends StatefulWidget {
  const MyTasksScreen({super.key});

  @override
  State<MyTasksScreen> createState() => _MyTasksScreenState();
}

class _MyTasksScreenState extends State<MyTasksScreen> {
  Future<Map<String, dynamic>>? _future;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= AppScope.of(context).api.client.get('/api/mobile/tasks');
  }

  Future<void> _reload() async {
    final next = AppScope.of(context).api.client.get('/api/mobile/tasks');
    setState(() => _future = next);
    await next;
  }

  Future<void> _open(String id) async {
    await Navigator.of(context).push(
      MaterialPageRoute<void>(builder: (_) => TaskDetailScreen(taskId: id)),
    );
    if (mounted) await _reload();
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    return Scaffold(
      appBar: AppBar(title: Text(l.myTasksTitle)),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.hasError) {
            return Center(child: Text(taskErrorText(l, snapshot.error!)));
          }
          final data = snapshot.data;
          if (data == null) {
            return const Center(child: CircularProgressIndicator());
          }
          List<Map<String, dynamic>> rows(String key) =>
              (data[key] as List? ?? [])
                  .whereType<Map<String, dynamic>>()
                  .toList();
          final open = rows('open');
          final closed = rows('closed');
          Widget card(Map<String, dynamic> task) {
            final overdue = task['overdue'] == true;
            final due = _date(task['dueAt']);
            return Padding(
              padding: const EdgeInsets.only(bottom: Gap.s),
              child: SurfaceCard(
                child: InkWell(
                  key: Key('task.${task['id']}'),
                  borderRadius: BorderRadius.circular(16),
                  onTap: () => _open(task['id'] as String),
                  child: Padding(
                    padding: const EdgeInsets.all(Gap.m),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Wrap(
                          spacing: Gap.xs,
                          runSpacing: Gap.xs,
                          children: [
                            Pill(
                              label: taskStatusLabel(
                                l,
                                task['status'] as String?,
                              ),
                              color: _statusColor(
                                context,
                                task['status'] as String?,
                              ),
                            ),
                            Pill(
                              label: taskPriorityLabel(
                                l,
                                task['priority'] as String?,
                              ),
                            ),
                            if (overdue)
                              Pill(
                                label: l.taskOverdue,
                                color: Theme.of(context).colorScheme.error,
                              ),
                            if ((task['checklistTotal'] as num? ?? 0) > 0)
                              Pill(
                                icon: Icons.checklist,
                                label:
                                    '${task['checklistDone']}/${task['checklistTotal']}',
                              ),
                          ],
                        ),
                        const SizedBox(height: Gap.s),
                        Text(
                          task['title'] as String? ?? '',
                          style: Theme.of(context).textTheme.titleMedium
                              ?.copyWith(fontWeight: FontWeight.w700),
                        ),
                        const SizedBox(height: Gap.xs),
                        Text(
                          due == null
                              ? l.taskNoDue
                              : l.taskDueOn(formatDateTime(locale, due)),
                          style: Theme.of(context).textTheme.bodySmall
                              ?.copyWith(
                                color: overdue
                                    ? Theme.of(context).colorScheme.error
                                    : null,
                              ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            );
          }

          return RefreshIndicator(
            onRefresh: _reload,
            child: ListView(
              padding: pagePadding(context),
              children: [
                if (open.isEmpty)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: Gap.xl),
                    child: EmptyState(
                      icon: Icons.task_alt,
                      message: l.myTasksEmpty,
                    ),
                  ),
                for (final task in open) card(task),
                if (closed.isNotEmpty) ...[
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: Gap.s),
                    child: Text(
                      l.myTasksClosed,
                      style: Theme.of(context).textTheme.titleSmall,
                    ),
                  ),
                  for (final task in closed)
                    Opacity(opacity: .75, child: card(task)),
                ],
              ],
            ),
          );
        },
      ),
    );
  }
}

/// One task: details, start / submit, comments and history.
class TaskDetailScreen extends StatefulWidget {
  const TaskDetailScreen({super.key, required this.taskId});

  final String taskId;

  @override
  State<TaskDetailScreen> createState() => _TaskDetailScreenState();
}

class _TaskDetailScreenState extends State<TaskDetailScreen> {
  Future<Map<String, dynamic>>? _future;
  final _note = TextEditingController();
  final _comment = TextEditingController();
  final List<PickedDocument> _proofs = [];
  String _outcome = 'DONE';
  static const _maxProofs = 5;
  bool _busy = false;
  String? _error;

  String get _path => '/api/mobile/tasks/${widget.taskId}';

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= AppScope.of(context).api.client.get(_path);
  }

  @override
  void dispose() {
    _note.dispose();
    _comment.dispose();
    super.dispose();
  }

  Future<void> _reload() async {
    final next = AppScope.of(context).api.client.get(_path);
    setState(() => _future = next);
    await next;
  }

  Future<void> _run(Future<void> Function(ApiClient client) call) async {
    final l = AppLocalizations.of(context);
    final client = AppScope.of(context).api.client;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await call(client);
      _note.clear();
      _comment.clear();
      _proofs.clear();
      _outcome = 'DONE';
      if (mounted) await _reload();
    } on Object catch (error) {
      if (mounted) setState(() => _error = taskErrorText(l, error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _start() =>
      _run((client) => client.post(_path, {'action': 'start'}));

  Future<void> _submit() async {
    final l = AppLocalizations.of(context);
    final note = _note.text.trim();
    if (note.isEmpty) {
      setState(() => _error = l.taskErrCommentRequired);
      return;
    }
    final proofs = List<PickedDocument>.of(_proofs);
    final fields = {'action': 'submit', 'comment': note, 'outcome': _outcome};
    await _run(
      (client) => proofs.isEmpty
          ? client.post(_path, fields)
          : client.postMultipartFiles(
              _path,
              fields,
              fileField: 'documents',
              files: proofs,
            ),
    );
  }

  Future<void> _check(String itemId, bool done) => _run(
    (client) =>
        client.post(_path, {'action': 'check', 'itemId': itemId, 'done': done}),
  );

  Future<void> _postComment() async {
    final text = _comment.text.trim();
    if (text.isEmpty) return;
    await _run(
      (client) => client.post(_path, {'action': 'comment', 'comment': text}),
    );
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(l.taskDetailTitle)),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.hasError) {
            return Center(child: Text(taskErrorText(l, snapshot.error!)));
          }
          final task = snapshot.data?['task'];
          if (task is! Map<String, dynamic>) {
            return const Center(child: CircularProgressIndicator());
          }
          final actions = (task['actions'] as List? ?? []).cast<Object?>();
          final events = (task['events'] as List? ?? [])
              .whereType<Map<String, dynamic>>()
              .toList();
          final due = _date(task['dueAt']);
          final overdue = task['overdue'] == true;
          final briefFiles = (task['files'] as List? ?? [])
              .whereType<Map<String, dynamic>>()
              .toList();
          final checklist = (task['checklist'] as List? ?? [])
              .whereType<Map<String, dynamic>>()
              .toList();
          final canChecklist = task['canChecklist'] == true;
          final openSteps = checklist.where((i) => i['done'] != true).length;
          final closed =
              task['status'] == 'COMPLETED' || task['status'] == 'CANCELLED';

          return RefreshIndicator(
            onRefresh: _reload,
            child: ListView(
              padding: pagePadding(context),
              children: [
                SurfaceCard(
                  child: Padding(
                    padding: const EdgeInsets.all(Gap.m),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Wrap(
                          spacing: Gap.xs,
                          runSpacing: Gap.xs,
                          children: [
                            Pill(
                              label: taskStatusLabel(
                                l,
                                task['status'] as String?,
                              ),
                              color: _statusColor(
                                context,
                                task['status'] as String?,
                              ),
                            ),
                            Pill(
                              label: taskPriorityLabel(
                                l,
                                task['priority'] as String?,
                              ),
                            ),
                            if (overdue)
                              Pill(
                                label: l.taskOverdue,
                                color: theme.colorScheme.error,
                              ),
                          ],
                        ),
                        const SizedBox(height: Gap.s),
                        Text(
                          task['title'] as String? ?? '',
                          style: theme.textTheme.titleLarge?.copyWith(
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        const SizedBox(height: Gap.xs),
                        Text(
                          due == null
                              ? l.taskNoDue
                              : l.taskDueOn(formatDateTime(locale, due)),
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: overdue ? theme.colorScheme.error : null,
                          ),
                        ),
                        if (task['assignedBy'] is String)
                          Text(
                            l.taskAssignedBy(task['assignedBy'] as String),
                            style: theme.textTheme.bodySmall,
                          ),
                        if ((task['description'] as String?)?.isNotEmpty ==
                            true) ...[
                          const SizedBox(height: Gap.m),
                          Text(task['description'] as String),
                        ],
                        TaskFileButtons(files: briefFiles),
                      ],
                    ),
                  ),
                ),
                if (checklist.isNotEmpty) ...[
                  const SizedBox(height: Gap.m),
                  SurfaceCard(
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: Gap.s),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Padding(
                            padding: const EdgeInsets.symmetric(
                              horizontal: Gap.m,
                            ),
                            child: Text(
                              l.taskChecklistProgress(
                                checklist.length - openSteps,
                                checklist.length,
                              ),
                              style: theme.textTheme.titleSmall,
                            ),
                          ),
                          for (final item in checklist)
                            CheckboxListTile(
                              key: Key('task.check.${item['id']}'),
                              dense: true,
                              controlAffinity: ListTileControlAffinity.leading,
                              value: item['done'] == true,
                              onChanged: canChecklist && !_busy
                                  ? (value) => _check(
                                      item['id'] as String,
                                      value ?? false,
                                    )
                                  : null,
                              title: Text(item['label'] as String? ?? ''),
                            ),
                        ],
                      ),
                    ),
                  ),
                ],
                const SizedBox(height: Gap.m),
                if (actions.contains('start'))
                  FilledButton.icon(
                    key: const Key('task.start'),
                    onPressed: _busy ? null : _start,
                    icon: const Icon(Icons.play_arrow),
                    label: Text(l.taskStart),
                  ),
                if (actions.contains('submit')) ...[
                  const SizedBox(height: Gap.m),
                  Text(l.taskReportTitle, style: theme.textTheme.titleSmall),
                  const SizedBox(height: Gap.s),
                  SegmentedButton<String>(
                    key: const Key('task.outcome'),
                    segments: [
                      ButtonSegment(
                        value: 'DONE',
                        icon: const Icon(Icons.check_circle_outline),
                        label: Text(l.taskOutcomeDone),
                      ),
                      ButtonSegment(
                        value: 'NOT_DONE',
                        icon: const Icon(Icons.cancel_outlined),
                        label: Text(l.taskOutcomeNotDone),
                      ),
                    ],
                    selected: {_outcome},
                    onSelectionChanged: (value) =>
                        setState(() => _outcome = value.first),
                  ),
                  if (_outcome == 'DONE' && openSteps > 0)
                    Padding(
                      padding: const EdgeInsets.only(top: Gap.xs),
                      child: Text(
                        l.taskOpenStepsHint(openSteps),
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: pendingColor(context),
                        ),
                      ),
                    ),
                  const SizedBox(height: Gap.s),
                  TextField(
                    key: const Key('task.note'),
                    controller: _note,
                    maxLines: 3,
                    maxLength: 2000,
                    decoration: InputDecoration(
                      labelText: l.taskCompletionNote,
                      hintText: l.taskCompletionHint,
                    ),
                  ),
                  for (final (index, proof) in _proofs.indexed)
                    ListTile(
                      dense: true,
                      leading: const Icon(Icons.image_outlined),
                      title: Text(proof.name, overflow: TextOverflow.ellipsis),
                      trailing: IconButton(
                        tooltip: l.taskRemoveFile,
                        icon: const Icon(Icons.close),
                        onPressed: () =>
                            setState(() => _proofs.removeAt(index)),
                      ),
                    ),
                  if (_proofs.length < _maxProofs)
                    DocumentPickerCard(
                      key: ValueKey('proof-${_proofs.length}'),
                      title: task['requiresPhoto'] == true
                          ? l.taskProofRequired
                          : l.taskProof,
                      required: false,
                      value: null,
                      onChanged: (value) {
                        if (value != null) setState(() => _proofs.add(value));
                      },
                      onError: (message) => setState(() => _error = message),
                    ),
                  const SizedBox(height: Gap.s),
                  FilledButton.icon(
                    key: const Key('task.submit'),
                    onPressed: _busy ? null : _submit,
                    icon: const Icon(Icons.send),
                    label: Text(l.taskSubmit),
                  ),
                ],
                if (task['status'] == 'SUBMITTED')
                  Padding(
                    padding: const EdgeInsets.only(top: Gap.s),
                    child: Text(l.taskWaitingReview),
                  ),
                if (_error != null)
                  Padding(
                    padding: const EdgeInsets.only(top: Gap.s),
                    child: Text(
                      _error!,
                      style: TextStyle(color: theme.colorScheme.error),
                    ),
                  ),
                if (!closed) ...[
                  const SizedBox(height: Gap.l),
                  TextField(
                    key: const Key('task.comment'),
                    controller: _comment,
                    maxLines: 2,
                    maxLength: 2000,
                    decoration: InputDecoration(
                      labelText: l.taskComment,
                      suffixIcon: IconButton(
                        tooltip: l.taskPostComment,
                        onPressed: _busy ? null : _postComment,
                        icon: const Icon(Icons.send_outlined),
                      ),
                    ),
                  ),
                ],
                const SizedBox(height: Gap.l),
                Text(l.taskHistory, style: theme.textTheme.titleSmall),
                const SizedBox(height: Gap.s),
                for (final event in events)
                  Padding(
                    padding: const EdgeInsets.only(bottom: Gap.s),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Padding(
                          padding: const EdgeInsetsDirectional.only(
                            top: 6,
                            end: Gap.s,
                          ),
                          child: Icon(
                            Icons.circle,
                            size: 8,
                            color: theme.colorScheme.primary,
                          ),
                        ),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                [
                                  event['mine'] == true
                                      ? l.taskYou
                                      : (event['actor'] as String? ??
                                            l.taskSystem),
                                  taskEventLabel(l, event['type'] as String?),
                                  if (event['outcome'] == 'DONE')
                                    l.taskOutcomeDone,
                                  if (event['outcome'] == 'NOT_DONE')
                                    l.taskOutcomeNotDone,
                                ].join(' · '),
                                style: const TextStyle(
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                              if ((event['comment'] as String?)?.isNotEmpty ==
                                  true)
                                Text(event['comment'] as String),
                              TaskFileButtons(
                                files: (event['files'] as List? ?? [])
                                    .whereType<Map<String, dynamic>>()
                                    .toList(),
                              ),
                              Text(
                                formatDateTime(locale, _date(event['at'])),
                                style: theme.textTheme.bodySmall,
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
              ],
            ),
          );
        },
      ),
    );
  }
}

/// Buttons that open a task's photos or files.
class TaskFileButtons extends StatelessWidget {
  const TaskFileButtons({super.key, required this.files});

  final List<Map<String, dynamic>> files;

  @override
  Widget build(BuildContext context) {
    if (files.isEmpty) return const SizedBox.shrink();
    final l = AppLocalizations.of(context);
    return Wrap(
      spacing: Gap.xs,
      children: [
        for (final (index, file) in files.indexed)
          TextButton.icon(
            onPressed: () => showDocument(
              context,
              file['id'] as String,
              file['mimeType'] as String? ?? '',
            ),
            icon: Icon(
              (file['mimeType'] as String? ?? '').startsWith('image/')
                  ? Icons.image_outlined
                  : Icons.attach_file,
            ),
            label: Text(
              files.length > 1 ? '${l.docView} ${index + 1}' : l.docView,
            ),
          ),
      ],
    );
  }
}

/// Managers: the team's tasks, with reports waiting for a decision first.
class TeamTasksScreen extends StatelessWidget {
  const TeamTasksScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return DefaultTabController(
      length: 3,
      child: Scaffold(
        appBar: AppBar(
          title: Text(l.teamTasksTitle),
          bottom: TabBar(
            tabs: [
              Tab(text: l.teamTasksReview),
              Tab(text: l.teamTasksOpen),
              Tab(text: l.teamTasksOverdue),
            ],
          ),
        ),
        body: const TabBarView(
          children: [
            _TeamTaskList(view: 'review'),
            _TeamTaskList(view: 'open'),
            _TeamTaskList(view: 'overdue'),
          ],
        ),
      ),
    );
  }
}

class _TeamTaskList extends StatefulWidget {
  const _TeamTaskList({required this.view});

  final String view;

  @override
  State<_TeamTaskList> createState() => _TeamTaskListState();
}

class _TeamTaskListState extends State<_TeamTaskList> {
  Future<Map<String, dynamic>>? _future;

  String get _path => '/api/mobile/manager/tasks?view=${widget.view}';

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

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    final theme = Theme.of(context);
    return FutureBuilder<Map<String, dynamic>>(
      future: _future,
      builder: (context, snapshot) {
        if (snapshot.hasError) {
          return Center(child: Text(taskErrorText(l, snapshot.error!)));
        }
        final data = snapshot.data;
        if (data == null) {
          return const Center(child: CircularProgressIndicator());
        }
        final tasks = (data['tasks'] as List? ?? [])
            .whereType<Map<String, dynamic>>()
            .toList();
        return RefreshIndicator(
          onRefresh: _reload,
          child: ListView(
            padding: pagePadding(context),
            children: [
              if (tasks.isEmpty)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: Gap.xl),
                  child: EmptyState(
                    icon: Icons.task_alt,
                    message: l.teamTasksEmpty,
                  ),
                ),
              for (final task in tasks)
                Padding(
                  padding: const EdgeInsets.only(bottom: Gap.s),
                  child: SurfaceCard(
                    child: InkWell(
                      key: Key('teamTask.${task['id']}'),
                      borderRadius: BorderRadius.circular(16),
                      onTap: () async {
                        await Navigator.of(context).push(
                          MaterialPageRoute<void>(
                            builder: (_) => TeamTaskDetailScreen(
                              taskId: task['id'] as String,
                            ),
                          ),
                        );
                        if (mounted) await _reload();
                      },
                      child: Padding(
                        padding: const EdgeInsets.all(Gap.m),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Wrap(
                              spacing: Gap.xs,
                              runSpacing: Gap.xs,
                              children: [
                                Pill(
                                  label: taskStatusLabel(
                                    l,
                                    task['status'] as String?,
                                  ),
                                  color: _statusColor(
                                    context,
                                    task['status'] as String?,
                                  ),
                                ),
                                if (task['status'] == 'SUBMITTED' &&
                                    task['lastOutcome'] != null)
                                  Pill(
                                    label: task['lastOutcome'] == 'DONE'
                                        ? l.taskOutcomeDone
                                        : l.taskOutcomeNotDone,
                                    color: task['lastOutcome'] == 'DONE'
                                        ? approvedColor(context)
                                        : theme.colorScheme.error,
                                  ),
                                if (task['overdue'] == true)
                                  Pill(
                                    label: l.taskOverdue,
                                    color: theme.colorScheme.error,
                                  ),
                              ],
                            ),
                            const SizedBox(height: Gap.s),
                            Text(
                              task['title'] as String? ?? '',
                              style: theme.textTheme.titleMedium?.copyWith(
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            Text(
                              [
                                (task['assignee'] as Map?)?['name'] ?? '',
                                (task['assignee'] as Map?)?['place'] ?? '',
                              ].where((p) => '$p'.isNotEmpty).join(' · '),
                              style: theme.textTheme.bodySmall,
                            ),
                            if (_date(task['dueAt']) != null)
                              Text(
                                l.taskDueOn(
                                  formatDateTime(locale, _date(task['dueAt'])),
                                ),
                                style: theme.textTheme.bodySmall,
                              ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
            ],
          ),
        );
      },
    );
  }
}

/// Managers: one team task — the report, its photos, and the decision.
class TeamTaskDetailScreen extends StatefulWidget {
  const TeamTaskDetailScreen({super.key, required this.taskId});

  final String taskId;

  @override
  State<TeamTaskDetailScreen> createState() => _TeamTaskDetailScreenState();
}

class _TeamTaskDetailScreenState extends State<TeamTaskDetailScreen> {
  Future<Map<String, dynamic>>? _future;
  final _comment = TextEditingController();
  bool _busy = false;
  String? _error;

  String get _path => '/api/mobile/manager/tasks/${widget.taskId}';

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= AppScope.of(context).api.client.get(_path);
  }

  @override
  void dispose() {
    _comment.dispose();
    super.dispose();
  }

  Future<void> _decide(String action) async {
    final l = AppLocalizations.of(context);
    final comment = _comment.text.trim();
    if (action == 'request_changes' && comment.isEmpty) {
      setState(() => _error = l.teamTaskCommentNeeded);
      return;
    }
    final client = AppScope.of(context).api.client;
    final navigator = Navigator.of(context);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await client.post(_path, {'action': action, 'comment': comment});
      navigator.pop();
    } on Object catch (error) {
      if (mounted) setState(() => _error = taskErrorText(l, error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(l.taskDetailTitle)),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.hasError) {
            return Center(child: Text(taskErrorText(l, snapshot.error!)));
          }
          final task = snapshot.data?['task'];
          if (task is! Map<String, dynamic>) {
            return const Center(child: CircularProgressIndicator());
          }
          final actions = (task['actions'] as List? ?? []).cast<Object?>();
          final checklist = (task['checklist'] as List? ?? [])
              .whereType<Map<String, dynamic>>()
              .toList();
          final events = (task['events'] as List? ?? [])
              .whereType<Map<String, dynamic>>()
              .toList();
          final notDone = task['lastOutcome'] == 'NOT_DONE';
          final assignee = task['assignee'] as Map? ?? const {};
          return ListView(
            padding: pagePadding(context),
            children: [
              SurfaceCard(
                child: Padding(
                  padding: const EdgeInsets.all(Gap.m),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Pill(
                        label: taskStatusLabel(l, task['status'] as String?),
                        color: _statusColor(context, task['status'] as String?),
                      ),
                      const SizedBox(height: Gap.s),
                      Text(
                        task['title'] as String? ?? '',
                        style: theme.textTheme.titleLarge?.copyWith(
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      Text(
                        [
                          '${assignee['name'] ?? ''}',
                          '${assignee['place'] ?? ''}',
                        ].where((p) => p.isNotEmpty).join(' · '),
                        style: theme.textTheme.bodySmall,
                      ),
                      if ((task['description'] as String?)?.isNotEmpty ==
                          true) ...[
                        const SizedBox(height: Gap.s),
                        Text(task['description'] as String),
                      ],
                      TaskFileButtons(
                        files: (task['files'] as List? ?? [])
                            .whereType<Map<String, dynamic>>()
                            .toList(),
                      ),
                    ],
                  ),
                ),
              ),
              if (checklist.isNotEmpty) ...[
                const SizedBox(height: Gap.s),
                for (final item in checklist)
                  ListTile(
                    dense: true,
                    leading: Icon(
                      item['done'] == true
                          ? Icons.check_box
                          : Icons.check_box_outline_blank,
                      color: item['done'] == true
                          ? approvedColor(context)
                          : null,
                    ),
                    title: Text(item['label'] as String? ?? ''),
                  ),
              ],
              const SizedBox(height: Gap.m),
              Text(l.taskHistory, style: theme.textTheme.titleSmall),
              for (final event in events)
                ListTile(
                  dense: true,
                  contentPadding: EdgeInsets.zero,
                  title: Text(
                    [
                      event['mine'] == true
                          ? l.taskYou
                          : (event['actor'] as String? ?? l.taskSystem),
                      taskEventLabel(l, event['type'] as String?),
                      if (event['outcome'] == 'DONE') l.taskOutcomeDone,
                      if (event['outcome'] == 'NOT_DONE') l.taskOutcomeNotDone,
                    ].join(' · '),
                    style: const TextStyle(fontWeight: FontWeight.w600),
                  ),
                  subtitle: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if ((event['comment'] as String?)?.isNotEmpty == true)
                        Text(event['comment'] as String),
                      TaskFileButtons(
                        files: (event['files'] as List? ?? [])
                            .whereType<Map<String, dynamic>>()
                            .toList(),
                      ),
                      Text(formatDateTime(locale, _date(event['at']))),
                    ],
                  ),
                ),
              if (actions.contains('approve')) ...[
                const SizedBox(height: Gap.m),
                if (notDone)
                  Text(
                    l.teamTaskNotDoneHint,
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: theme.colorScheme.error,
                    ),
                  ),
                TextField(
                  key: const Key('teamTask.comment'),
                  controller: _comment,
                  maxLines: 2,
                  maxLength: 2000,
                  decoration: InputDecoration(labelText: l.teamTaskComment),
                ),
                FilledButton.icon(
                  key: const Key('teamTask.approve'),
                  onPressed: _busy ? null : () => _decide('approve'),
                  icon: const Icon(Icons.check_circle_outline),
                  label: Text(
                    notDone ? l.teamTaskCloseNotDone : l.teamTaskApprove,
                  ),
                ),
                const SizedBox(height: Gap.s),
                OutlinedButton.icon(
                  key: const Key('teamTask.changes'),
                  onPressed: _busy ? null : () => _decide('request_changes'),
                  icon: const Icon(Icons.replay),
                  label: Text(l.teamTaskRequestChanges),
                ),
              ],
              if (_error != null)
                Padding(
                  padding: const EdgeInsets.only(top: Gap.s),
                  child: Text(
                    _error!,
                    style: TextStyle(color: theme.colorScheme.error),
                  ),
                ),
            ],
          );
        },
      ),
    );
  }
}
