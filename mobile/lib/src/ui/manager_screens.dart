import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../api/saved_answers.dart';
import '../../l10n/app_localizations.dart';
import '../api/staff_extras.dart';
import 'app_scope.dart';
import 'document_picker.dart';
import 'my_documents_screen.dart';
import 'team_screens.dart';
import 'fx.dart';
import 'messages.dart';
import 'theme.dart';
import 'widgets.dart';

/// Requests waiting for the manager, and what was decided lately.
class TeamInboxScreen extends StatefulWidget {
  const TeamInboxScreen({super.key});

  @override
  State<TeamInboxScreen> createState() => _TeamInboxScreenState();
}

class _TeamInboxScreenState extends State<TeamInboxScreen> {
  Future<List<InboxItem>>? _future;
  String? _kind;

  /// Picked for one decision together; null while not picking.
  Set<String>? _picked;
  bool _busy = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= savedFirst(
      () => AppScope.of(context).api.managerInbox(),
      () => _future,
      (fresh) {
        if (mounted) setState(() => _future = fresh);
      },
    );
  }

  Future<void> _refresh() async {
    final next = AppScope.of(context).api.managerInbox();
    setState(() => _future = next);
    await next;
  }

  Future<void> _decide(InboxItem item, bool approve) async {
    if (await decideInboxItem(context, item, approve) && mounted) {
      await _refresh();
    }
  }

  Future<void> _decideMany(List<InboxItem> items, bool approve) async {
    final l = AppLocalizations.of(context);
    final api = AppScope.of(context).api;
    final messenger = ScaffoldMessenger.of(context);
    String? notes;
    if (!approve) {
      notes = await _ask(context, l.teamRejectReason);
      if (notes == null || notes.trim().length < 3) return;
    } else {
      final sure = await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
          title: Text(l.inboxApproveMany(items.length)),
          content: Text(
            items.any((item) => item.workedDays.isNotEmpty)
                ? '${l.inboxApproveManyBody}\n\n${l.leaveWorkedMany}'
                : l.inboxApproveManyBody,
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: Text(l.cancel),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(context, true),
              child: Text(l.teamApprove),
            ),
          ],
        ),
      );
      if (sure != true) return;
    }
    setState(() => _busy = true);
    var saved = 0;
    for (final item in items) {
      try {
        await api.managerDecide(
          kind: item.kind,
          id: item.id,
          approve: approve,
          notes: notes,
          minutes: approve && item.kind == 'OVERTIME' ? item.minutes : null,
          workedConfirmed: approve && item.workedDays.isNotEmpty,
        );
        saved++;
      } on Object {
        // Counted below; the item stays in the list with its own reason.
      }
    }
    messenger.showSnackBar(
      SnackBar(
        content: Text(
          saved == items.length
              ? l.teamDone
              : l.inboxSomeFailed(saved, items.length - saved),
        ),
      ),
    );
    if (!mounted) return;
    setState(() {
      _busy = false;
      _picked = null;
    });
    await _refresh();
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return DefaultTabController(
      length: 2,
      child: Scaffold(
        appBar: AppBar(
          title: Text(l.teamInbox),
          actions: [
            TextButton(
              key: const Key('inbox.pick'),
              onPressed: () =>
                  setState(() => _picked = _picked == null ? {} : null),
              child: Text(_picked == null ? l.inboxPick : l.cancel),
            ),
          ],
          bottom: TabBar(
            tabs: [
              Tab(text: l.inboxWaiting),
              Tab(text: l.inboxHistory),
            ],
          ),
        ),
        body: TabBarView(
          children: [_waiting(context, l), const _InboxHistory()],
        ),
      ),
    );
  }

  Widget _waiting(
    BuildContext context,
    AppLocalizations l,
  ) => FutureBuilder<List<InboxItem>>(
    future: _future,
    builder: (context, snapshot) => RefreshIndicator(
      onRefresh: _refresh,
      child: AsyncBody<List<InboxItem>>(
        snapshot: snapshot,
        onRetry: _refresh,
        errorText: (e) => errorMessage(l, e),
        builder: (items) {
          final kinds = items.map((i) => i.kind).toSet();
          final kind = kinds.contains(_kind) ? _kind : null;
          final shown = items
              .where((i) => kind == null || i.kind == kind)
              .toList();
          final picked = shown
              .where((i) => _picked?.contains(i.id) ?? false)
              .toList();
          return Column(
            children: [
              Expanded(
                child: ListView(
                  padding: pagePadding(context),
                  children: [
                    if (items.isEmpty) EmptyState(message: l.teamNoRequests),
                    if (kinds.length > 1)
                      Padding(
                        padding: const EdgeInsets.only(bottom: Gap.m),
                        child: Wrap(
                          spacing: Gap.s,
                          runSpacing: Gap.s,
                          children: [
                            for (final k in [null, ...kinds])
                              ChoiceChip(
                                showCheckmark: false,
                                selected: kind == k,
                                label: Text(
                                  k == null
                                      ? '${l.teamAll} ${items.length}'
                                      : '${requestKindLabel(l, k)} ${items.where((i) => i.kind == k).length}',
                                ),
                                onSelected: (_) => setState(() => _kind = k),
                              ),
                          ],
                        ),
                      ),
                    for (final item in shown)
                      InboxItemCard(
                        key: Key('inbox.${item.id}'),
                        item: item,
                        picked: _picked?.contains(item.id),
                        onPick: () => setState(() {
                          final set = _picked!;
                          if (!set.remove(item.id)) set.add(item.id);
                        }),
                        onDecide: (approve) => _decide(item, approve),
                      ),
                  ],
                ),
              ),
              if (_picked != null)
                Material(
                  color: Theme.of(context).colorScheme.surfaceContainerLow,
                  elevation: 8,
                  child: SafeArea(
                    top: false,
                    child: Padding(
                      padding: const EdgeInsets.all(Gap.m),
                      child: Row(
                        children: [
                          Checkbox(
                            key: const Key('inbox.pickAll'),
                            semanticLabel: l.inboxPickAll,
                            value:
                                shown.isNotEmpty &&
                                picked.length == shown.length,
                            onChanged: (all) => setState(
                              () => _picked = all == true
                                  ? shown.map((i) => i.id).toSet()
                                  : {},
                            ),
                          ),
                          Text(l.inboxPicked(picked.length)),
                          const Spacer(),
                          TextButton(
                            onPressed: picked.isEmpty || _busy
                                ? null
                                : () => _decideMany(picked, false),
                            child: Text(l.teamReject),
                          ),
                          FilledButton(
                            key: const Key('inbox.approvePicked'),
                            onPressed: picked.isEmpty || _busy
                                ? null
                                : () => _decideMany(picked, true),
                            child: Text(l.teamApprove),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
            ],
          );
        },
      ),
    ),
  );
}

class _InboxHistory extends StatefulWidget {
  const _InboxHistory();

  @override
  State<_InboxHistory> createState() => _InboxHistoryState();
}

class _InboxHistoryState extends State<_InboxHistory> {
  Future<List<Map<String, dynamic>>>? _future;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= savedFirst(
      () => AppScope.of(context).api.managerHistory(),
      () => _future,
      (fresh) {
        if (mounted) setState(() => _future = fresh);
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    final arabic = Localizations.localeOf(context).languageCode == 'ar';
    final scheme = Theme.of(context).colorScheme;
    return FutureBuilder<List<Map<String, dynamic>>>(
      future: _future,
      builder: (context, snapshot) => AsyncBody<List<Map<String, dynamic>>>(
        snapshot: snapshot,
        onRetry: () =>
            setState(() => _future = AppScope.of(context).api.managerHistory()),
        errorText: (e) => errorMessage(l, e),
        builder: (items) => ListView(
          padding: pagePadding(context),
          children: [
            if (items.isEmpty)
              EmptyState(message: l.inboxNoHistory)
            else
              SurfaceCard(
                padding: EdgeInsets.zero,
                child: Column(
                  children: [
                    for (final (index, item) in items.indexed) ...[
                      if (index > 0) const Divider(height: 1),
                      Builder(
                        builder: (context) {
                          final who = SwapPerson.fromJson(
                            item['employee'] as Map<String, dynamic>,
                          ).display(arabic);
                          final ok = item['status'] == 'APPROVED';
                          return ListTile(
                            leading: PersonAvatar(who, size: 40),
                            title: Text(
                              who,
                              style: const TextStyle(
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            subtitle: Text(
                              [
                                requestKindLabel(l, item['kind'] as String),
                                formatDate(
                                  locale,
                                  DateTime.tryParse('${item['date']}'),
                                ),
                                if (item['minutes'] != null)
                                  minutesText(l, item['minutes'] as int),
                                if (item['decidedBy'] != null)
                                  l.inboxBy(item['decidedBy'] as String),
                              ].join(l.comma),
                            ),
                            trailing: Text(
                              ok ? l.inboxApproved : l.inboxRejected,
                              style: Theme.of(context).textTheme.labelLarge
                                  ?.copyWith(
                                    color: ok
                                        ? approvedColor(context)
                                        : scheme.error,
                                  ),
                            ),
                          );
                        },
                      ),
                    ],
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }
}

String requestKindLabel(AppLocalizations l, String kind) => switch (kind) {
  'OVERTIME' => l.kind_OVERTIME,
  'LEAVE' => l.kind_LEAVE,
  'ADVANCE' => l.kind_ADVANCE,
  'CLOCK_FIX' => l.kind_CLOCK_FIX,
  'MISSION' => l.kind_MISSION,
  'DEVICE' => l.kind_DEVICE,
  _ => l.kind_SWAP,
};

/// "3 س 59 د": hours and minutes, never a bare number of minutes.
String minutesText(AppLocalizations l, int minutes) => minutes < 60
    ? l.overtimeMinutes(minutes)
    : minutes % 60 == 0
    ? l.hoursOnly(minutes ~/ 60)
    : l.hoursAndMinutes(minutes ~/ 60, minutes % 60);

/// Approve or reject one request (asks for the reason / minutes first).
/// Returns true when the decision was saved.
Future<bool> decideInboxItem(
  BuildContext context,
  InboxItem item,
  bool approve,
) async {
  final l = AppLocalizations.of(context);
  final api = AppScope.of(context).api;
  final messenger = ScaffoldMessenger.of(context);
  String? notes;
  int? minutes;
  if (!approve) {
    notes = await _ask(context, l.teamRejectReason);
    if (notes == null || notes.trim().length < 3) return false;
  } else if (item.kind == 'OVERTIME') {
    minutes = await _askMinutes(context, item.minutes ?? 0);
    if (minutes == null) return false;
  } else if (item.workedDays.isNotEmpty) {
    final sure = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(l.leaveWorkedTitle),
        content: Text('${_workedDays(context, item)} ${l.leaveWorkedBody}'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: Text(l.cancel),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: Text(l.leaveWorkedConfirm),
          ),
        ],
      ),
    );
    if (sure != true) return false;
  }
  try {
    await api.managerDecide(
      kind: item.kind,
      id: item.id,
      approve: approve,
      notes: notes,
      minutes: minutes,
      workedConfirmed: approve && item.workedDays.isNotEmpty,
    );
    messenger.showSnackBar(SnackBar(content: Text(l.teamDone)));
    return true;
  } on Object catch (error) {
    messenger.showSnackBar(SnackBar(content: Text(errorMessage(l, error))));
    return false;
  }
}

String _workedDays(BuildContext context, InboxItem item) {
  final l = AppLocalizations.of(context);
  final locale = Localizations.localeOf(context).toLanguageTag();
  return l.leaveWorkedDays(
    item.workedDays.map((day) => formatDate(locale, day)).join(l.comma),
  );
}

/// One request waiting for the manager, with everything needed to decide it.
class InboxItemCard extends StatelessWidget {
  const InboxItemCard({
    super.key,
    required this.item,
    required this.onDecide,
    this.picked,
    this.onPick,
  });

  final InboxItem item;
  final ValueChanged<bool> onDecide;

  /// Null while requests are decided one at a time.
  final bool? picked;
  final VoidCallback? onPick;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    final arabic = Localizations.localeOf(context).languageCode == 'ar';
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final brand = BrandTheme.of(context);
    final name = item.employee.display(arabic);
    final dates = [
      formatDate(locale, item.date),
      if (item.endDate != null && item.endDate != item.date)
        formatDate(locale, item.endDate),
    ].join(' – ');
    // The one figure this decision is about.
    final headline = switch (item.kind) {
      'OVERTIME' => minutesText(l, item.minutes ?? 0),
      'LEAVE' => l.teamLeaveDays(item.days ?? 0),
      'ADVANCE' => formatMoney(l, item.amount ?? 0, item.currency),
      'SWAP' => l.teamSwapWith(item.colleague ?? ''),
      'MISSION' => item.location ?? l.kind_MISSION,
      'DEVICE' =>
        item.deviceNow == null
            ? item.device ?? l.kind_DEVICE
            : l.deviceInstead(item.device ?? '—', item.deviceNow!),
      _ => item.fixType == 'MANUAL_CLOCK_IN' ? l.clockIn : l.clockOut,
    };
    final kind = item.kind == 'LEAVE'
        ? (arabic ? item.leaveTypeAr : null) ?? item.leaveType ?? l.kind_LEAVE
        : requestKindLabel(l, item.kind);
    final out = item.kind == 'CLOCK_FIX' && item.fixType != 'MANUAL_CLOCK_IN'
        ? item.fixAt
        : item.clockOut;
    final inAt = item.kind == 'CLOCK_FIX' && item.fixType == 'MANUAL_CLOCK_IN'
        ? item.fixAt
        : item.clockIn;
    final showTimes = inAt != null || out != null;

    Widget time(String label, DateTime? value, {bool asked = false}) =>
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                label,
                style: theme.textTheme.bodySmall?.copyWith(
                  color: scheme.onSurfaceVariant,
                ),
              ),
              Text(
                formatTime(locale, value),
                style: theme.textTheme.titleMedium?.copyWith(
                  color: asked ? brand.warning : null,
                ),
              ),
              if (asked && value != null)
                Text(
                  formatDate(locale, value),
                  style: theme.textTheme.bodySmall,
                ),
            ],
          ),
        );

    return SurfaceCard(
      onTap: picked == null ? null : onPick,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              if (picked != null)
                Checkbox(
                  value: picked,
                  semanticLabel: name,
                  onChanged: (_) => onPick?.call(),
                )
              else
                PersonAvatar(name),
              const SizedBox(width: Gap.m),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(name, style: theme.textTheme.titleMedium),
                    Text(
                      [kind, if (item.date != null) dates].join(l.comma),
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: scheme.onSurfaceVariant,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: Gap.m),
          Text(
            headline,
            style: theme.textTheme.titleLarge?.copyWith(
              fontWeight: FontWeight.w700,
            ),
          ),
          if (showTimes) ...[
            const SizedBox(height: Gap.s),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                time(l.inboxIn, inAt, asked: item.fixType == 'MANUAL_CLOCK_IN'),
                time(
                  l.inboxOut,
                  out,
                  asked:
                      item.kind == 'CLOCK_FIX' &&
                      item.fixType != 'MANUAL_CLOCK_IN',
                ),
              ],
            ),
          ],
          if (item.reason?.isNotEmpty ?? false) ...[
            const SizedBox(height: Gap.s),
            Text(item.reason!),
          ],
          if (item.workedDays.isNotEmpty) ...[
            const SizedBox(height: Gap.s),
            Text(
              _workedDays(context, item),
              style: theme.textTheme.labelLarge?.copyWith(color: brand.warning),
            ),
          ],
          if (item.kind == 'OVERTIME' && item.steps == 2) ...[
            const SizedBox(height: Gap.s),
            Text(
              item.step >= 2
                  ? l.inboxStepTwo(item.firstApprover ?? '—')
                  : l.inboxStepOne,
              style: theme.textTheme.labelLarge?.copyWith(color: brand.warning),
            ),
          ],
          if (item.documentId != null)
            TextButton.icon(
              key: Key('team.doc.${item.id}'),
              style: TextButton.styleFrom(padding: EdgeInsets.zero),
              onPressed: () => showDocument(
                context,
                item.documentId!,
                item.documentMime ?? '',
              ),
              icon: const Icon(Icons.attach_file),
              label: Text(l.docView),
            ),
          if (picked == null) ...[
            const SizedBox(height: Gap.m),
            Row(
              children: [
                Expanded(
                  child: FilledButton.icon(
                    onPressed: () => onDecide(true),
                    icon: const Icon(Icons.check, size: 20),
                    label: Text(l.teamApprove),
                  ),
                ),
                const SizedBox(width: Gap.s),
                Expanded(
                  child: OutlinedButton.icon(
                    style: OutlinedButton.styleFrom(
                      foregroundColor: scheme.error,
                      side: BorderSide(
                        color: scheme.error.withValues(alpha: 0.35),
                      ),
                    ),
                    onPressed: () => onDecide(false),
                    icon: const Icon(Icons.close, size: 20),
                    label: Text(l.teamReject),
                  ),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

Future<String?> _ask(BuildContext context, String title) {
  final l = AppLocalizations.of(context);
  final controller = TextEditingController();
  return showDialog<String>(
    context: context,
    builder: (context) => AlertDialog(
      title: Text(title),
      content: TextField(
        controller: controller,
        maxLines: 3,
        autofocus: true,
        maxLength: 300,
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
}

/// Approver may lower the minutes, never raise them.
Future<int?> _askMinutes(BuildContext context, int max) {
  final l = AppLocalizations.of(context);
  var value = max;
  return showDialog<int>(
    context: context,
    builder: (context) => StatefulBuilder(
      builder: (context, setState) => AlertDialog(
        title: Text(l.teamMinutesToApprove),
        content: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            IconButton.outlined(
              onPressed: value > 15 ? () => setState(() => value -= 15) : null,
              icon: const Icon(Icons.remove),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: Gap.l),
              child: Text(
                l.overtimeMinutes(value),
                style: Theme.of(context).textTheme.titleLarge,
              ),
            ),
            IconButton.outlined(
              onPressed: value < max
                  ? () => setState(() => value = (value + 15).clamp(1, max))
                  : null,
              icon: const Icon(Icons.add),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: Text(l.cancel),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, value),
            child: Text(l.teamApprove),
          ),
        ],
      ),
    ),
  );
}

/// Employees in the manager's scope, searchable.
class TeamScreen extends StatefulWidget {
  const TeamScreen({super.key});

  @override
  State<TeamScreen> createState() => _TeamScreenState();
}

class _TeamScreenState extends State<TeamScreen> {
  Future<List<TeamMember>>? _future;
  String _query = '';

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= savedFirst(
      () => AppScope.of(context).api.team(''),
      () => _future,
      (fresh) {
        if (mounted) setState(() => _future = fresh);
      },
    );
  }

  void _search(String value) {
    _query = value;
    setState(() => _future = AppScope.of(context).api.team(_query));
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final arabic = Localizations.localeOf(context).languageCode == 'ar';
    return Scaffold(
      appBar: AppBar(title: Text(l.teamEmployees)),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.all(Gap.m),
            child: TextField(
              key: const Key('team.search'),
              decoration: InputDecoration(
                prefixIcon: const Icon(Icons.search),
                hintText: l.teamSearch,
              ),
              textInputAction: TextInputAction.search,
              onSubmitted: _search,
            ),
          ),
          Expanded(
            child: FutureBuilder<List<TeamMember>>(
              future: _future,
              builder: (context, snapshot) => AsyncBody<List<TeamMember>>(
                snapshot: snapshot,
                onRetry: () => _search(_query),
                errorText: (e) => errorMessage(l, e),
                builder: (people) => ListView(
                  padding: pagePadding(context, top: 0),
                  children: [
                    if (people.isEmpty) EmptyState(message: l.fileNoData),
                    for (final m in people)
                      SurfaceCard(
                        padding: EdgeInsets.zero,
                        onTap: () => Navigator.of(context).push(
                          MaterialPageRoute<void>(
                            builder: (_) => EmployeeFileScreen(id: m.person.id),
                          ),
                        ),
                        child: ListTile(
                          leading: CircleAvatar(
                            child: Text(_initials(m.person.display(arabic))),
                          ),
                          title: Text(
                            m.person.display(arabic),
                            style: const TextStyle(fontWeight: FontWeight.w700),
                          ),
                          subtitle: Text(
                            [
                              m.jobTitle,
                              m.code,
                              m.branch,
                            ].whereType<String>().join(l.comma),
                          ),
                          trailing: const Icon(Icons.chevron_right),
                        ),
                      ),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

String _initials(String name) {
  final parts = name
      .trim()
      .split(RegExp(r'\s+'))
      .where((p) => p.isNotEmpty)
      .toList();
  if (parts.isEmpty) return '?';
  return parts.take(2).map((p) => p.characters.first).join();
}

/// One employee: data, roles and permissions, company files, advances.
class EmployeeFileScreen extends StatefulWidget {
  const EmployeeFileScreen({super.key, required this.id});
  final String id;

  @override
  State<EmployeeFileScreen> createState() => _EmployeeFileScreenState();
}

class _EmployeeFileScreenState extends State<EmployeeFileScreen> {
  Future<EmployeeFile>? _future;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= savedFirst(
      () => AppScope.of(context).api.employeeFile(
        widget.id,
        lang: Localizations.localeOf(context).languageCode,
      ),
      () => _future,
      (fresh) {
        if (mounted) setState(() => _future = fresh);
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final arabic = Localizations.localeOf(context).languageCode == 'ar';
    return FutureBuilder<EmployeeFile>(
      future: _future,
      builder: (context, snapshot) {
        final file = snapshot.data;
        if (file == null) {
          return Scaffold(
            appBar: AppBar(),
            body: snapshot.hasError
                ? Center(child: Text(errorMessage(l, snapshot.error!)))
                : const Center(child: CircularProgressIndicator()),
          );
        }
        final b = file.basic;
        final name = arabic && (b['arabicName'] as String?)?.isNotEmpty == true
            ? b['arabicName'] as String
            : (b['name'] as String? ?? '');
        return DefaultTabController(
          length: 4,
          child: Scaffold(
            appBar: AppBar(
              toolbarHeight: 96,
              title: Row(
                children: [
                  CircleAvatar(radius: 28, child: Text(_initials(name))),
                  const SizedBox(width: Gap.m),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          name,
                          style: const TextStyle(fontWeight: FontWeight.w700),
                        ),
                        Wrap(
                          spacing: Gap.s,
                          children: [
                            if (b['code'] != null)
                              Text(
                                '${b['code']}',
                                style: const TextStyle(fontSize: 14),
                              ),
                            if (b['jobTitle'] != null)
                              Text(
                                b['jobTitle'] as String,
                                style: const TextStyle(fontSize: 14),
                              ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              bottom: TabBar(
                isScrollable: true,
                tabAlignment: TabAlignment.start,
                tabs: [
                  Tab(text: l.fileData),
                  Tab(text: l.fileRoles),
                  Tab(text: l.fileDocuments),
                  Tab(text: l.fileAdvances),
                ],
              ),
            ),
            body: TabBarView(
              children: [
                _DataTab(file: file),
                _RolesTab(file: file),
                _DocsTab(file: file),
                _AdvancesTab(file: file),
              ],
            ),
          ),
        );
      },
    );
  }
}

class _Section extends StatelessWidget {
  const _Section({
    required this.title,
    required this.rows,
    this.initiallyExpanded = false,
    this.note,
  });
  final String title;
  final List<(String, String?, bool)> rows;
  final bool initiallyExpanded;
  final String? note;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final shown = rows.where((r) => r.$2 != null && r.$2!.isNotEmpty).toList();
    return SurfaceCard(
      padding: EdgeInsets.zero,
      child: Theme(
        data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
        child: ExpansionTile(
          initiallyExpanded: initiallyExpanded,
          title: Text(
            title,
            style: Theme.of(
              context,
            ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700),
          ),
          children: [
            if (note != null)
              Padding(padding: const EdgeInsets.all(Gap.m), child: Text(note!)),
            if (shown.isEmpty && note == null)
              Padding(
                padding: const EdgeInsets.all(Gap.m),
                child: Text(l.fileNoData),
              ),
            for (final (label, value, copy) in shown)
              ListTile(
                title: Text(
                  label,
                  style: TextStyle(
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
                ),
                subtitle: Text(
                  value!,
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                trailing: copy
                    ? IconButton(
                        tooltip: l.copied,
                        icon: const Icon(Icons.copy_outlined),
                        onPressed: () {
                          Clipboard.setData(ClipboardData(text: value));
                          ScaffoldMessenger.of(
                            context,
                          ).showSnackBar(SnackBar(content: Text(l.copied)));
                        },
                      )
                    : null,
              ),
          ],
        ),
      ),
    );
  }
}

class _DataTab extends StatelessWidget {
  const _DataTab({required this.file});
  final EmployeeFile file;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    String? d(Object? v) =>
        v is String ? formatDate(locale, DateTime.tryParse(v)) : null;
    final b = file.basic;
    final p = file.personal;
    final c = file.contact;
    final e = file.employment;
    return ListView(
      padding: pagePadding(context),
      children: [
        _Section(
          title: l.fileBasic,
          initiallyExpanded: true,
          rows: [
            (l.fieldName, b['name'] as String?, false),
            (l.fieldCode, b['code'] as String?, true),
            (l.fieldJob, b['jobTitle'] as String?, false),
            (l.fieldBranch, b['branch'] as String?, false),
            (l.fieldDepartment, b['department'] as String?, false),
          ],
        ),
        _Section(
          title: l.filePersonal,
          note: p == null ? l.filePersonalHidden : null,
          rows: p == null
              ? const []
              : [
                  (l.fieldNationalId, p['nationalId'] as String?, true),
                  (l.fieldBirth, d(p['dateOfBirth']), false),
                  (l.fieldAge, p['age']?.toString(), false),
                  (l.fieldGender, p['gender'] as String?, false),
                ],
        ),
        _Section(
          title: l.fileContact,
          rows: [
            (l.fieldPhone, c['phone'] as String?, true),
            (l.fieldEmail, c['email'] as String?, true),
          ],
        ),
        _Section(
          title: l.fileEmployment,
          rows: [
            (l.fieldStart, d(e['startDate']), false),
            (l.fieldProbation, d(e['probationEndDate']), false),
            (
              l.fieldContract,
              (e['contractType'] ?? e['employmentType']) as String?,
              false,
            ),
            (l.fieldManager, e['manager'] as String?, false),
          ],
        ),
      ],
    );
  }
}

class _RolesTab extends StatelessWidget {
  const _RolesTab({required this.file});
  final EmployeeFile file;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final roles = file.roles;
    if (roles.isEmpty) return Center(child: Text(l.fileNoData));
    return ListView(
      padding: pagePadding(context),
      children: [
        for (final role in roles)
          SurfaceCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  role.name,
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: Gap.s),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [for (final p in role.permissions) Pill(label: p)],
                ),
              ],
            ),
          ),
      ],
    );
  }
}

class _DocsTab extends StatelessWidget {
  const _DocsTab({required this.file});
  final EmployeeFile file;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    final docs = file.documents;
    if (docs.isEmpty) {
      return Center(child: EmptyState(message: l.fileNoData));
    }
    return ListView(
      padding: pagePadding(context),
      children: [
        for (final doc in docs)
          SurfaceCard(
            child: ListTile(
              leading: const Icon(Icons.description_outlined),
              title: Text(
                (doc['customName'] as String?) ??
                    documentTypeLabel(l, doc['type'] as String?),
              ),
              subtitle: Text(
                [
                  doc['number'] as String?,
                  if (doc['expiryDate'] is String)
                    l.docExpires(
                      formatDate(
                        locale,
                        DateTime.tryParse(doc['expiryDate'] as String),
                      ),
                    ),
                ].whereType<String>().join(l.comma),
              ),
              trailing: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Text(
                    documentStatusLabel(l, doc['status'] as String?),
                    style: TextStyle(
                      color: documentStatusColor(
                        context,
                        doc['status'] as String?,
                      ),
                    ),
                  ),
                  if (doc['file'] is Map)
                    InkWell(
                      onTap: () => showDocument(
                        context,
                        (doc['file'] as Map)['id'] as String,
                        (doc['file'] as Map)['mimeType'] as String? ?? '',
                      ),
                      child: Text(
                        l.docView,
                        style: TextStyle(
                          color: Theme.of(context).colorScheme.primary,
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),
      ],
    );
  }
}

class _AdvancesTab extends StatelessWidget {
  const _AdvancesTab({required this.file});
  final EmployeeFile file;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final advances = file.advances;
    if (advances == null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(Gap.l),
          child: Text(l.fileAdvancesHidden, textAlign: TextAlign.center),
        ),
      );
    }
    List<Map<String, dynamic>> by(Set<String> statuses) =>
        advances.where((a) => statuses.contains(a['status'])).toList();
    Widget list(List<Map<String, dynamic>> rows) => rows.isEmpty
        ? Center(child: Text(l.fileNoData))
        : ListView(
            padding: pagePadding(context),
            children: [
              for (final a in rows)
                SurfaceCard(
                  child: ListTile(
                    title: Text(
                      formatMoney(
                        l,
                        (a['amount'] as num?)?.round() ?? 0,
                        a['currency'] as String? ?? 'EGP',
                      ),
                      style: const TextStyle(fontWeight: FontWeight.w700),
                    ),
                    subtitle: Text(
                      [
                        a['reason'] as String?,
                        a['deductMonth'] as String?,
                      ].whereType<String>().join(l.comma),
                    ),
                  ),
                ),
            ],
          );
    return DefaultTabController(
      length: 3,
      child: Column(
        children: [
          TabBar(
            tabs: [
              Tab(text: l.fileUnderReview),
              Tab(text: l.fileApproved),
              Tab(text: l.fileRejected),
            ],
          ),
          Expanded(
            child: TabBarView(
              children: [
                list(by({'PENDING'})),
                list(by({'APPROVED', 'DEDUCTED'})),
                list(by({'REJECTED', 'CANCELLED'})),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Keeps brand colours referenced for the accent on manager cards.
Color managerAccent(BuildContext context) => BrandTheme.of(context).warning;
