import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import '../api/staff_extras.dart';
import 'app_scope.dart';
import 'document_picker.dart';
import 'my_documents_screen.dart';
import 'fx.dart';
import 'messages.dart';
import 'theme.dart';
import 'widgets.dart';

/// Requests waiting for the manager: overtime, leave, advances, shift swaps.
class TeamInboxScreen extends StatefulWidget {
  const TeamInboxScreen({super.key});

  @override
  State<TeamInboxScreen> createState() => _TeamInboxScreenState();
}

class _TeamInboxScreenState extends State<TeamInboxScreen> {
  Future<List<InboxItem>>? _future;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= AppScope.of(context).api.managerInbox();
  }

  Future<void> _refresh() async {
    final next = AppScope.of(context).api.managerInbox();
    setState(() => _future = next);
    await next;
  }

  Future<void> _decide(InboxItem item, bool approve) async {
    if (await decideInboxItem(context, item, approve)) await _refresh();
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(l.teamInbox)),
      body: FutureBuilder<List<InboxItem>>(
        future: _future,
        builder: (context, snapshot) => RefreshIndicator(
          onRefresh: _refresh,
          child: AsyncBody<List<InboxItem>>(
            snapshot: snapshot,
            onRetry: _refresh,
            errorText: (e) => errorMessage(l, e),
            builder: (items) => ListView(
              padding: pagePadding(context),
              children: [
                if (items.isEmpty)
                  EmptyState(
                    icon: Icons.inbox_outlined,
                    message: l.teamNoRequests,
                  ),
                for (final item in items)
                  InboxItemCard(
                    key: Key('inbox.${item.id}'),
                    item: item,
                    onDecide: (approve) => _decide(item, approve),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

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
  }
  try {
    await api.managerDecide(
      kind: item.kind,
      id: item.id,
      approve: approve,
      notes: notes,
      minutes: minutes,
    );
    messenger.showSnackBar(SnackBar(content: Text(l.teamDone)));
    return true;
  } on Object catch (error) {
    messenger.showSnackBar(SnackBar(content: Text(errorMessage(l, error))));
    return false;
  }
}

/// One request waiting for the manager, with approve / reject buttons.
class InboxItemCard extends StatelessWidget {
  const InboxItemCard({super.key, required this.item, required this.onDecide});

  final InboxItem item;
  final ValueChanged<bool> onDecide;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    final arabic = Localizations.localeOf(context).languageCode == 'ar';
    return SurfaceCard(
      accent: pendingColor(context),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  item.employee.display(arabic),
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
              StatusChip(
                label: _kind(l, item.kind),
                color: Theme.of(context).colorScheme.primary,
              ),
            ],
          ),
          const SizedBox(height: 4),
          Text(_detail(context, l, locale, item)),
          if (item.kind == 'OVERTIME' && item.step >= 2)
            Text(l.teamStepHr, style: TextStyle(color: pendingColor(context))),
          if (item.reason != null)
            Text(
              item.reason!,
              style: TextStyle(
                color: Theme.of(context).colorScheme.onSurfaceVariant,
              ),
            ),
          if (item.kind == 'LEAVE' && item.documentId != null)
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: TextButton.icon(
                key: Key('team.doc.${item.id}'),
                onPressed: () => showDocument(
                  context,
                  item.documentId!,
                  item.documentMime ?? '',
                ),
                icon: const Icon(Icons.attach_file),
                label: Text(l.docView),
              ),
            ),
          const SizedBox(height: Gap.s),
          Row(
            children: [
              Expanded(
                child: FilledButton(
                  onPressed: () => onDecide(true),
                  child: Text(l.teamApprove),
                ),
              ),
              const SizedBox(width: Gap.s),
              Expanded(
                child: OutlinedButton(
                  onPressed: () => onDecide(false),
                  child: Text(l.teamReject),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  String _kind(AppLocalizations l, String kind) => switch (kind) {
    'OVERTIME' => l.kind_OVERTIME,
    'LEAVE' => l.kind_LEAVE,
    'ADVANCE' => l.kind_ADVANCE,
    'CLOCK_FIX' => l.kind_CLOCK_FIX,
    _ => l.kind_SWAP,
  };

  String _detail(
    BuildContext context,
    AppLocalizations l,
    String locale,
    InboxItem item,
  ) => switch (item.kind) {
    'OVERTIME' =>
      '${formatDate(locale, item.date)} · ${l.overtimeMinutes(item.minutes ?? 0)}',
    'LEAVE' => [
      (Localizations.localeOf(context).languageCode == 'ar'
              ? item.leaveTypeAr
              : null) ??
          item.leaveType,
      formatDate(locale, item.date),
      if (item.endDate != null && item.endDate != item.date)
        formatDate(locale, item.endDate),
      l.teamLeaveDays(item.days ?? 0),
    ].whereType<String>().join(' · '),
    'ADVANCE' => formatMoney(l, item.amount ?? 0, item.currency),
    'CLOCK_FIX' => [
      formatDate(locale, item.date),
      item.fixType == 'MANUAL_CLOCK_IN'
          ? l.teamFixIn(
              item.fixAt == null
                  ? (item.fixTime ?? '—')
                  : formatDateTime(
                      Localizations.localeOf(context).toLanguageTag(),
                      item.fixAt,
                    ),
            )
          : l.teamFixOut(
              item.fixAt == null
                  ? (item.fixTime ?? '—')
                  : formatDateTime(
                      Localizations.localeOf(context).toLanguageTag(),
                      item.fixAt,
                    ),
            ),
    ].join(' · '),
    _ =>
      '${formatDate(locale, item.date)} · ${l.teamSwapWith(item.colleague ?? '')}',
  };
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
    _future ??= AppScope.of(context).api.team('');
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
                    if (people.isEmpty)
                      EmptyState(
                        icon: Icons.people_outline,
                        message: l.fileNoData,
                      ),
                    for (final m in people)
                      SurfaceCard(
                        margin: const EdgeInsets.only(bottom: Gap.s),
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
                              m.code == null ? null : '#${m.code}',
                              m.branch,
                            ].whereType<String>().join(' · '),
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
    _future ??= AppScope.of(context).api.employeeFile(
      widget.id,
      lang: Localizations.localeOf(context).languageCode,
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
                          style: Theme.of(context).textTheme.titleLarge
                              ?.copyWith(fontWeight: FontWeight.w800),
                        ),
                        Wrap(
                          spacing: Gap.s,
                          children: [
                            if (b['code'] != null)
                              Text(
                                '#${b['code']}',
                                style: const TextStyle(
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            if (b['jobTitle'] != null)
                              Pill(label: b['jobTitle'] as String),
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
            ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800),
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
                    fontWeight: FontWeight.w800,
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
      return Center(
        child: EmptyState(
          icon: Icons.file_copy_outlined,
          message: l.fileNoData,
        ),
      );
    }
    return ListView(
      padding: pagePadding(context),
      children: [
        for (final doc in docs)
          SurfaceCard(
            child: ListTile(
              leading: const Icon(Icons.description_outlined),
              title: Text(documentTypeLabel(l, doc['type'] as String?)),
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
                ].whereType<String>().join(' · '),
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
                      style: const TextStyle(fontWeight: FontWeight.w800),
                    ),
                    subtitle: Text(
                      [
                        a['reason'] as String?,
                        a['deductMonth'] as String?,
                      ].whereType<String>().join(' · '),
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
