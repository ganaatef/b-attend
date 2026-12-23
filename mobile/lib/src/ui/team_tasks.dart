import 'package:material_ui/material_ui.dart';

import '../api/saved_answers.dart';
import '../../l10n/app_localizations.dart';
import 'app_scope.dart';
import 'fx.dart';
import 'messages.dart';
import 'task_form.dart';
import 'tasks_screen.dart';
import 'theme.dart';
import 'widgets.dart';

List<Map<String, dynamic>> _maps(Object? value) =>
    (value as List? ?? []).whereType<Map<String, dynamic>>().toList();

/// Managers: the team's tasks, with reports waiting for a decision first, and
/// the way to give a new one.
class TeamTasksScreen extends StatefulWidget {
  const TeamTasksScreen({super.key, this.start = 0});

  /// The tab to open on.
  final int start;

  @override
  State<TeamTasksScreen> createState() => _TeamTasksScreenState();
}

class _TeamTasksScreenState extends State<TeamTasksScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabs = TabController(
    length: 4,
    vsync: this,
    initialIndex: widget.start,
  );

  /// Bumped after a new task so every list reloads.
  int _version = 0;

  @override
  void dispose() {
    _tabs.dispose();
    super.dispose();
  }

  Future<void> _new() async {
    final sent = await Navigator.of(context).push<bool>(
      MaterialPageRoute<bool>(builder: (_) => const TaskFormScreen()),
    );
    if (sent != true || !mounted) return;
    setState(() => _version++);
    _tabs.animateTo(1);
  }

  void _go(Widget screen) => Navigator.of(
    context,
  ).push(MaterialPageRoute<void>(builder: (_) => screen));

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(
        title: Text(l.teamTasksTitle),
        actions: [
          PopupMenuButton<Widget>(
            key: const Key('teamTasks.menu'),
            onSelected: _go,
            itemBuilder: (_) => [
              PopupMenuItem(
                value: const TaskProjectsScreen(),
                child: Text(l.teamTasksProjects),
              ),
              PopupMenuItem(
                value: const RecurringTasksScreen(),
                child: Text(l.teamTasksRecurring),
              ),
            ],
          ),
        ],
        bottom: TabBar(
          controller: _tabs,
          tabs: [
            Tab(text: l.teamTasksReview),
            Tab(text: l.teamTasksOpen),
            Tab(text: l.teamTasksOverdue),
            Tab(text: l.teamTasksDone),
          ],
        ),
      ),
      floatingActionButton: FloatingActionButton.extended(
        key: const Key('teamTasks.new'),
        onPressed: _new,
        icon: const Icon(Icons.add),
        label: Text(l.taskNew),
      ),
      body: TabBarView(
        controller: _tabs,
        children: [
          for (final view in const ['review', 'open', 'overdue', 'done'])
            TeamTaskList(
              key: ValueKey('$view$_version'),
              query: 'view=$view',
              emptyText: view == 'review' ? l.teamTasksEmptyReview : null,
              onNew: view == 'open' ? _new : null,
            ),
        ],
      ),
    );
  }
}

/// Team tasks for one filter: a tab, a project or a person.
class TeamTaskList extends StatefulWidget {
  const TeamTaskList({
    super.key,
    required this.query,
    this.emptyText,
    this.onNew,
  });

  final String query;
  final String? emptyText;
  final VoidCallback? onNew;

  @override
  State<TeamTaskList> createState() => _TeamTaskListState();
}

class _TeamTaskListState extends State<TeamTaskList> {
  Future<Map<String, dynamic>>? _future;

  Future<Map<String, dynamic>> _load() => AppScope.of(
    context,
  ).api.client.get('/api/mobile/manager/tasks?${widget.query}');

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= savedFirst(() => _load(), () => _future, (fresh) {
      if (mounted) setState(() => _future = fresh);
    });
  }

  Future<void> _reload() async {
    final next = _load();
    setState(() => _future = next);
    await next;
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return FutureBuilder<Map<String, dynamic>>(
      future: _future,
      builder: (context, snapshot) => RefreshIndicator(
        onRefresh: _reload,
        child: AsyncBody<Map<String, dynamic>>(
          snapshot: snapshot,
          onRetry: _reload,
          errorText: (e) => taskErrorText(l, e),
          builder: (data) {
            final tasks = _maps(data['tasks']);
            return ListView(
              // Room for the button that floats over the end of the list.
              padding: pagePadding(context, top: Gap.s, bottom: 96),
              children: [
                if (tasks.isEmpty)
                  EmptyState(
                    message: widget.emptyText ?? l.teamTasksEmpty,
                    action: widget.onNew == null
                        ? null
                        : FilledButton(
                            onPressed: widget.onNew,
                            child: Text(l.taskGive),
                          ),
                  ),
                for (final task in tasks)
                  TaskRow(
                    key: Key('teamTask.${task['id']}'),
                    task: task,
                    showAssignee: true,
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
                  ),
              ],
            );
          },
        ),
      ),
    );
  }
}

/// One person's or one project's tasks, open and closed, with a button that
/// gives a new one already filled in for them.
class TeamTasksOfScreen extends StatefulWidget {
  const TeamTasksOfScreen({
    super.key,
    required this.title,
    this.employeeId,
    this.projectId,
    this.canAdd = true,
  });

  final String title;
  final String? employeeId;
  final String? projectId;
  final bool canAdd;

  @override
  State<TeamTasksOfScreen> createState() => _TeamTasksOfScreenState();
}

class _TeamTasksOfScreenState extends State<TeamTasksOfScreen> {
  int _version = 0;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(widget.title)),
      floatingActionButton: widget.canAdd
          ? FloatingActionButton.extended(
              onPressed: () async {
                final sent = await Navigator.of(context).push<bool>(
                  MaterialPageRoute<bool>(
                    builder: (_) => TaskFormScreen(
                      employeeId: widget.employeeId,
                      projectId: widget.projectId,
                    ),
                  ),
                );
                if (sent == true && mounted) setState(() => _version++);
              },
              icon: const Icon(Icons.add),
              label: Text(l.taskNew),
            )
          : null,
      body: TeamTaskList(
        key: ValueKey(_version),
        query: Uri(
          queryParameters: {
            'view': 'all',
            'employeeId': ?widget.employeeId,
            'projectId': ?widget.projectId,
          },
        ).query,
      ),
    );
  }
}

/// Task projects with their progress.
class TaskProjectsScreen extends StatefulWidget {
  const TaskProjectsScreen({super.key});

  @override
  State<TaskProjectsScreen> createState() => _TaskProjectsScreenState();
}

class _TaskProjectsScreenState extends State<TaskProjectsScreen> {
  static const _path = '/api/mobile/manager/tasks/projects';
  Future<Map<String, dynamic>>? _future;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= savedFirst(
      () => AppScope.of(context).api.client.get(_path),
      () => _future,
      (fresh) {
        if (mounted) setState(() => _future = fresh);
      },
    );
  }

  Future<void> _reload() async {
    final next = AppScope.of(context).api.client.get(_path);
    setState(() => _future = next);
    await next;
  }

  Future<void> _setClosed(Map<String, dynamic> project, bool closed) async {
    final l = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    try {
      await AppScope.of(
        context,
      ).api.client.post(_path, {'id': project['id'], 'closed': closed});
      if (mounted) await _reload();
    } on Object catch (error) {
      messenger.showSnackBar(SnackBar(content: Text(taskErrorText(l, error))));
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final locale = Localizations.localeOf(context).toLanguageTag();
    Future<void> create() async {
      if (await newTaskProject(context) != null && mounted) await _reload();
    }

    return Scaffold(
      appBar: AppBar(title: Text(l.teamTasksProjects)),
      floatingActionButton: FloatingActionButton.extended(
        key: const Key('projects.new'),
        onPressed: create,
        icon: const Icon(Icons.add),
        label: Text(l.projectNew),
      ),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _future,
        builder: (context, snapshot) => AsyncBody<Map<String, dynamic>>(
          snapshot: snapshot,
          onRetry: _reload,
          errorText: (e) => taskErrorText(l, e),
          builder: (data) {
            final projects = _maps(data['projects']);
            return ListView(
              padding: pagePadding(context, top: Gap.s, bottom: 96),
              children: [
                if (projects.isEmpty) EmptyState(message: l.projectsEmpty),
                for (final p in projects)
                  SurfaceCard(
                    onTap: () async {
                      await Navigator.of(context).push(
                        MaterialPageRoute<void>(
                          builder: (_) => TeamTasksOfScreen(
                            title: p['name'] as String,
                            projectId: p['id'] as String,
                            canAdd: p['closed'] != true,
                          ),
                        ),
                      );
                      if (mounted) await _reload();
                    },
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Text(
                                p['name'] as String,
                                style: theme.textTheme.titleMedium,
                              ),
                              Text(
                                p['closed'] == true
                                    ? l.projectClosed
                                    : p['dueOn'] == null
                                    ? l.projectNoDue
                                    : l.projectDue(
                                        formatDate(
                                          locale,
                                          DateTime.parse(p['dueOn'] as String),
                                        ),
                                      ),
                                style: theme.textTheme.bodyMedium?.copyWith(
                                  color: scheme.onSurfaceVariant,
                                ),
                              ),
                              const SizedBox(height: Gap.s),
                              LinearProgressIndicator(
                                value: (p['total'] as num) == 0
                                    ? 0
                                    : (p['done'] as num) / (p['total'] as num),
                                minHeight: 6,
                                backgroundColor: scheme.surfaceContainerHighest,
                              ),
                              const SizedBox(height: Gap.xs),
                              Wrap(
                                spacing: Gap.s,
                                children: [
                                  Text(
                                    l.projectProgress(
                                      (p['done'] as num).toInt(),
                                      (p['total'] as num).toInt(),
                                    ),
                                    style: theme.textTheme.bodySmall,
                                  ),
                                  if ((p['overdue'] as num) > 0)
                                    Text(
                                      l.projectOverdue(
                                        (p['overdue'] as num).toInt(),
                                      ),
                                      style: theme.textTheme.bodySmall
                                          ?.copyWith(color: scheme.error),
                                    ),
                                ],
                              ),
                            ],
                          ),
                        ),
                        if (p['mine'] == true || data['canManage'] == true)
                          PopupMenuButton<bool>(
                            onSelected: (closed) => _setClosed(p, closed),
                            itemBuilder: (_) => [
                              PopupMenuItem(
                                value: p['closed'] != true,
                                child: Text(
                                  p['closed'] == true
                                      ? l.projectReopen
                                      : l.projectClose,
                                ),
                              ),
                            ],
                          ),
                      ],
                    ),
                  ),
              ],
            );
          },
        ),
      ),
    );
  }
}

/// Tasks that come round by themselves: see, pause and resume them.
class RecurringTasksScreen extends StatefulWidget {
  const RecurringTasksScreen({super.key});

  @override
  State<RecurringTasksScreen> createState() => _RecurringTasksScreenState();
}

class _RecurringTasksScreenState extends State<RecurringTasksScreen> {
  static const _path = '/api/mobile/manager/tasks/recurring';
  Future<Map<String, dynamic>>? _future;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= savedFirst(
      () => AppScope.of(context).api.client.get(_path),
      () => _future,
      (fresh) {
        if (mounted) setState(() => _future = fresh);
      },
    );
  }

  Future<void> _reload() async {
    final next = AppScope.of(context).api.client.get(_path);
    setState(() => _future = next);
    await next;
  }

  Future<void> _setActive(Object? id, bool active) async {
    final l = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    try {
      await AppScope.of(
        context,
      ).api.client.post(_path, {'id': id, 'active': active});
      if (mounted) await _reload();
    } on Object catch (error) {
      messenger.showSnackBar(SnackBar(content: Text(taskErrorText(l, error))));
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final muted = theme.textTheme.bodyMedium?.copyWith(
      color: theme.colorScheme.onSurfaceVariant,
    );
    final locale = Localizations.localeOf(context).toLanguageTag();
    String when(Map<String, dynamic> r) => switch (r['frequency']) {
      'WEEKLY' =>
        (r['weekdays'] as List)
            .map((d) => weekdayName(locale, '$d'))
            .join(l.comma),
      'MONTHLY' => l.taskRepeatMonthDay((r['monthDay'] as num? ?? 1).toInt()),
      _ => l.taskRepeatDaily,
    };
    return Scaffold(
      appBar: AppBar(title: Text(l.teamTasksRecurring)),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _future,
        builder: (context, snapshot) => AsyncBody<Map<String, dynamic>>(
          snapshot: snapshot,
          onRetry: _reload,
          errorText: (e) => taskErrorText(l, e),
          builder: (data) {
            final items = _maps(data['items']);
            return ListView(
              padding: pagePadding(context, top: Gap.s),
              children: [
                if (items.isEmpty) EmptyState(message: l.recurringEmpty),
                for (final r in items)
                  SurfaceCard(
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                r['title'] as String,
                                style: theme.textTheme.titleMedium,
                              ),
                              Text(when(r), style: theme.textTheme.bodyMedium),
                              Text(
                                l.recurringAt(hmLabel(locale, r['dueTime'])),
                                style: muted,
                              ),
                              Text(
                                (r['people'] as List).join(l.comma),
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                                style: muted,
                              ),
                            ],
                          ),
                        ),
                        Column(
                          children: [
                            Switch(
                              key: Key('recurring.${r['id']}'),
                              value: r['active'] == true,
                              onChanged: (v) => _setActive(r['id'], v),
                            ),
                            if (r['active'] != true)
                              Text(l.recurringPaused, style: muted),
                          ],
                        ),
                      ],
                    ),
                  ),
              ],
            );
          },
        ),
      ),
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

  Future<void> _reload() async {
    final next = AppScope.of(context).api.client.get(_path);
    setState(() => _future = next);
    await next;
  }

  Future<void> _edit(Map<String, dynamic> task) async {
    final saved = await Navigator.of(context).push<bool>(
      MaterialPageRoute<bool>(builder: (_) => TaskFormScreen(task: task)),
    );
    if (saved == true && mounted) await _reload();
  }

  Future<void> _addComment() async {
    final l = AppLocalizations.of(context);
    final comment = _comment.text.trim();
    if (comment.isEmpty) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await AppScope.of(
        context,
      ).api.client.post(_path, {'action': 'comment', 'comment': comment});
      _comment.clear();
      if (mounted) await _reload();
    } on Object catch (error) {
      if (mounted) setState(() => _error = taskErrorText(l, error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _cancel() async {
    final l = AppLocalizations.of(context);
    final reason = TextEditingController();
    final sure = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(l.taskCancel),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(l.taskCancelAsk),
            const SizedBox(height: Gap.l),
            TextField(
              controller: reason,
              maxLength: 500,
              decoration: InputDecoration(labelText: l.taskCancelReason),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: Text(l.taskKeep),
          ),
          FilledButton(
            key: const Key('teamTask.cancelConfirm'),
            onPressed: () => Navigator.pop(context, true),
            child: Text(l.taskCancel),
          ),
        ],
      ),
    );
    if (sure != true || !mounted) return;
    _comment.text = reason.text;
    await _decide('cancel');
  }

  String get _path => '/api/mobile/manager/tasks/${widget.taskId}';

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= savedFirst(
      () => AppScope.of(context).api.client.get(_path),
      () => _future,
      (fresh) {
        if (mounted) setState(() => _future = fresh);
      },
    );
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
    final scheme = theme.colorScheme;
    final muted = theme.textTheme.bodyMedium?.copyWith(
      color: scheme.onSurfaceVariant,
    );
    return FutureBuilder<Map<String, dynamic>>(
      future: _future,
      builder: (context, snapshot) {
        final value = snapshot.data?['task'];
        final task = value is Map<String, dynamic> ? value : null;
        final actions = (task?['actions'] as List? ?? []).cast<Object?>();
        final review = actions.contains('approve');
        return Scaffold(
          appBar: AppBar(
            title: Text(l.taskDetailTitle),
            actions: [
              if (task?['canEdit'] == true)
                IconButton(
                  key: const Key('teamTask.edit'),
                  tooltip: l.taskEdit,
                  icon: const Icon(Icons.edit_outlined),
                  onPressed: () => _edit(task!),
                ),
              if (actions.contains('cancel'))
                IconButton(
                  key: const Key('teamTask.cancel'),
                  tooltip: l.taskCancel,
                  icon: const Icon(Icons.delete_outline),
                  onPressed: _busy ? null : _cancel,
                ),
              const SizedBox(width: Gap.s),
            ],
          ),
          body: AsyncBody<Map<String, dynamic>>(
            snapshot: snapshot,
            onRetry: _reload,
            errorText: (e) => taskErrorText(l, e),
            builder: (_) {
              if (task == null) return const SizedBox.shrink();
              final checklist = _maps(task['checklist']);
              final events = _maps(task['events']);
              final notDone = task['lastOutcome'] == 'NOT_DONE';
              final assignee = task['assignee'] as Map? ?? const {};
              final due = taskDate(task['dueAt']);
              final status = task['status'] as String?;
              final overdue = task['overdue'] == true;
              return RefreshIndicator(
                onRefresh: _reload,
                child: ListView(
                  padding: pagePadding(context, top: Gap.s),
                  children: [
                    Text(
                      task['title'] as String? ?? '',
                      style: theme.textTheme.headlineSmall,
                    ),
                    const SizedBox(height: Gap.xs),
                    Wrap(
                      spacing: Gap.m,
                      children: [
                        Pill(
                          label: taskStatusLabel(l, status),
                          color: taskStatusColor(context, status),
                        ),
                        Pill(
                          label: taskPriorityLabel(
                            l,
                            task['priority'] as String?,
                          ),
                        ),
                        if (overdue)
                          Pill(label: l.taskOverdue, color: scheme.error),
                      ],
                    ),
                    const SizedBox(height: Gap.m),
                    Text(
                      '${assignee['name'] ?? ''}',
                      style: theme.textTheme.titleMedium,
                    ),
                    if ('${assignee['place'] ?? ''}'.isNotEmpty)
                      Text(
                        '${assignee['place']}'.replaceAll(' · ', l.comma),
                        style: muted,
                      ),
                    Text(
                      due == null
                          ? l.taskNoDue
                          : l.taskDueOn(formatDateTime(locale, due)),
                      style: overdue
                          ? muted?.copyWith(color: scheme.error)
                          : muted,
                    ),
                    if (task['project'] is Map)
                      Text(
                        '${l.taskProject}: ${(task['project'] as Map)['name']}',
                        style: muted,
                      ),
                    if (task['waitingFor'] is String)
                      Text(
                        l.taskWaitsFor(task['waitingFor'] as String),
                        style: muted,
                      ),
                    if ((task['description'] as String?)?.isNotEmpty ==
                        true) ...[
                      const SizedBox(height: Gap.m),
                      Text(
                        task['description'] as String,
                        style: theme.textTheme.bodyLarge,
                      ),
                    ],
                    TaskFileButtons(files: _maps(task['files'])),
                    if (checklist.isNotEmpty) ...[
                      const SizedBox(height: Gap.xl),
                      SectionHeader(l.taskSteps),
                      for (final item in checklist)
                        SurfaceCard(
                          padding: const EdgeInsets.symmetric(vertical: Gap.m),
                          child: Row(
                            children: [
                              Icon(
                                item['done'] == true
                                    ? Icons.check_box
                                    : Icons.check_box_outline_blank,
                                color: item['done'] == true
                                    ? approvedColor(context)
                                    : scheme.outline,
                              ),
                              const SizedBox(width: Gap.m),
                              Expanded(
                                child: Text(item['label'] as String? ?? ''),
                              ),
                            ],
                          ),
                        ),
                    ],
                    const SizedBox(height: Gap.xl),
                    SectionHeader(l.taskHistory),
                    for (final event in events)
                      SurfaceCard(
                        padding: const EdgeInsets.symmetric(vertical: Gap.m),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              taskEventLabel(l, event['type'] as String?),
                              style: theme.textTheme.titleSmall,
                            ),
                            if (event['outcome'] == 'DONE')
                              Text(
                                l.taskOutcomeDone,
                                style: TextStyle(color: approvedColor(context)),
                              ),
                            if (event['outcome'] == 'NOT_DONE')
                              Text(
                                l.taskOutcomeNotDone,
                                style: TextStyle(color: scheme.error),
                              ),
                            if ((event['comment'] as String?)?.isNotEmpty ==
                                true)
                              Text(
                                event['comment'] as String,
                                style: theme.textTheme.bodyLarge,
                              ),
                            TaskFileButtons(files: _maps(event['files'])),
                            Text(
                              [
                                event['mine'] == true
                                    ? l.taskYou
                                    : (event['actor'] as String? ??
                                          l.taskSystem),
                                formatDateTime(locale, taskDate(event['at'])),
                              ].join(l.comma),
                              style: theme.textTheme.bodySmall?.copyWith(
                                color: scheme.onSurfaceVariant,
                              ),
                            ),
                          ],
                        ),
                      ),
                    const SizedBox(height: Gap.l),
                    if (review && notDone)
                      Padding(
                        padding: const EdgeInsets.only(bottom: Gap.m),
                        child: Text(
                          l.teamTaskNotDoneHint,
                          style: TextStyle(color: scheme.error),
                        ),
                      ),
                    TextField(
                      key: const Key('teamTask.comment'),
                      controller: _comment,
                      minLines: 1,
                      maxLines: 4,
                      maxLength: 2000,
                      decoration: InputDecoration(
                        labelText: review ? l.teamTaskComment : l.taskComment,
                        counterText: '',
                      ),
                    ),
                    if (_error != null) ...[
                      const SizedBox(height: Gap.m),
                      ErrorBanner(message: _error!),
                    ],
                    const SizedBox(height: Gap.m),
                    if (review) ...[
                      BigButton(
                        key: const Key('teamTask.approve'),
                        busy: _busy,
                        onPressed: () => _decide('approve'),
                        label: notDone
                            ? l.teamTaskCloseNotDone
                            : l.teamTaskApprove,
                      ),
                      const SizedBox(height: Gap.s),
                      OutlinedButton(
                        key: const Key('teamTask.changes'),
                        onPressed: _busy
                            ? null
                            : () => _decide('request_changes'),
                        child: Text(l.teamTaskRequestChanges),
                      ),
                    ],
                    TextButton(
                      key: const Key('teamTask.addComment'),
                      onPressed: _busy ? null : _addComment,
                      child: Text(l.taskPostComment),
                    ),
                  ],
                ),
              );
            },
          ),
        );
      },
    );
  }
}
