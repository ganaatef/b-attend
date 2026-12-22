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
  _ => l.taskEvent_COMMENTED,
};

String taskErrorText(AppLocalizations l, Object error) {
  if (error is ApiException) {
    switch (error.code) {
      case 'COMMENT_REQUIRED':
        return l.taskErrCommentRequired;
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
  PickedDocument? _proof;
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
      _proof = null;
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
    final proof = _proof;
    await _run(
      (client) => proof == null
          ? client.post(_path, {'action': 'submit', 'comment': note})
          : client.postMultipart(
              _path,
              {'action': 'submit', 'comment': note},
              fileField: 'document',
              fileBytes: proof.bytes,
              fileName: proof.name,
            ),
    );
  }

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
          final brief = task['attachment'];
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
                        if (brief is Map)
                          TextButton.icon(
                            onPressed: () => showDocument(
                              context,
                              brief['id'] as String,
                              brief['mimeType'] as String? ?? '',
                            ),
                            icon: const Icon(Icons.attach_file),
                            label: Text(l.docView),
                          ),
                      ],
                    ),
                  ),
                ),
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
                  DocumentPickerCard(
                    title: l.taskProof,
                    required: false,
                    value: _proof,
                    onChanged: (value) => setState(() => _proof = value),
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
                                ].join(' · '),
                                style: const TextStyle(
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                              if ((event['comment'] as String?)?.isNotEmpty ==
                                  true)
                                Text(event['comment'] as String),
                              if (event['attachment'] is Map)
                                TextButton.icon(
                                  onPressed: () => showDocument(
                                    context,
                                    (event['attachment'] as Map)['id']
                                        as String,
                                    (event['attachment'] as Map)['mimeType']
                                            as String? ??
                                        '',
                                  ),
                                  icon: const Icon(Icons.attach_file),
                                  label: Text(l.docView),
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
