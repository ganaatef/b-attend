import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import '../api/models.dart';
import '../api/staff_extras.dart';
import 'app_scope.dart';
import 'fx.dart';
import 'messages.dart';
import 'theme.dart';
import 'widgets.dart';

Future<String?> _askText(
  BuildContext context,
  String title, {
  bool required = true,
}) {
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
          onPressed: () {
            final text = controller.text.trim();
            if (required && text.length < 3) return;
            Navigator.pop(context, text);
          },
          child: Text(l.send),
        ),
      ],
    ),
  );
}

void _snack(BuildContext context, String text) =>
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));

/// Overtime: days the employee can still ask for, and their requests.
class OvertimeScreen extends StatefulWidget {
  const OvertimeScreen({super.key});

  @override
  State<OvertimeScreen> createState() => _OvertimeScreenState();
}

class _OvertimeScreenState extends State<OvertimeScreen> {
  Future<OvertimeOverview>? _future;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= AppScope.of(context).api.overtime();
  }

  Future<void> _refresh() async {
    final next = AppScope.of(context).api.overtime();
    setState(() => _future = next);
    await next;
  }

  Future<void> _ask(DateTime date) async {
    final l = AppLocalizations.of(context);
    final reason = await _askText(context, l.overtimeReason);
    if (reason == null || !mounted) return;
    try {
      await AppScope.of(context).api.requestOvertime(date, reason);
      if (!mounted) return;
      _snack(context, l.overtimeSent);
      await _refresh();
    } on Object catch (error) {
      if (mounted) _snack(context, errorMessage(l, error));
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    return FutureBuilder<OvertimeOverview>(
      future: _future,
      builder: (context, snapshot) => RefreshIndicator(
        onRefresh: _refresh,
        child: AsyncBody<OvertimeOverview>(
          snapshot: snapshot,
          onRetry: _refresh,
          errorText: (e) => errorMessage(l, e),
          builder: (data) => ListView(
            padding: pagePadding(context),
            children: [
              if (!data.active)
                EmptyState(
                  icon: Icons.more_time_outlined,
                  message: l.overtimeOff,
                )
              else ...[
                if (data.mode == 'AUTO')
                  Padding(
                    padding: const EdgeInsets.only(bottom: Gap.m),
                    child: Text(l.overtimeAuto),
                  ),
                SectionHeader(l.overtimeCanAsk, icon: Icons.more_time_outlined),
                if (data.eligibleDays.isEmpty)
                  EmptyState(
                    icon: Icons.check_circle_outline,
                    message: l.overtimeNoDays,
                    compact: true,
                  )
                else
                  for (final day in data.eligibleDays)
                    SurfaceCard(
                      padding: const EdgeInsets.symmetric(
                        horizontal: Gap.m,
                        vertical: Gap.s,
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            child: Text(
                              '${formatDate(locale, day.date)} · ${l.overtimeMinutes(day.minutes)}',
                              style: Theme.of(context).textTheme.titleSmall,
                            ),
                          ),
                          FilledButton(
                            onPressed: () => _ask(day.date),
                            child: Text(l.overtimeAsk),
                          ),
                        ],
                      ),
                    ),
                const SizedBox(height: Gap.l),
                SectionHeader(l.overtimeMyRequests, icon: Icons.history),
                for (final r in data.requests)
                  SurfaceCard(
                    accent: _color(context, r),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '${formatDate(locale, r.date)} · ${l.overtimeMinutes(r.proposedMinutes ?? 0)}',
                          style: Theme.of(context).textTheme.titleSmall,
                        ),
                        const SizedBox(height: 4),
                        StatusChip(
                          label: _label(l, r),
                          color: _color(context, r),
                        ),
                        if (r.managerNotes != null) ...[
                          const SizedBox(height: 4),
                          Text(r.managerNotes!),
                        ],
                      ],
                    ),
                  ),
              ],
            ],
          ),
        ),
      ),
    );
  }

  String _label(AppLocalizations l, OvertimeRequestItem r) =>
      switch (r.status) {
        'APPROVED' => l.overtimeApprovedMinutes(r.approvedMinutes ?? 0),
        'REJECTED' => l.overtimeRejected,
        'CANCELLED' => l.leaveCancelled,
        _ =>
          r.waitingFor == 'HR' ? l.overtimeWaitingHr : l.overtimeWaitingManager,
      };

  Color _color(BuildContext context, OvertimeRequestItem r) =>
      switch (r.status) {
        'APPROVED' => approvedColor(context),
        'REJECTED' => Theme.of(context).colorScheme.error,
        'CANCELLED' => Theme.of(context).colorScheme.outline,
        _ => pendingColor(context),
      };
}

/// Shift swaps asked of me and by me.
class SwapsScreen extends StatefulWidget {
  const SwapsScreen({super.key});

  @override
  State<SwapsScreen> createState() => _SwapsScreenState();
}

class _SwapsScreenState extends State<SwapsScreen> {
  Future<({List<ShiftSwap> outgoing, List<ShiftSwap> incoming})>? _future;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= AppScope.of(context).api.shiftSwaps();
  }

  Future<void> _refresh() async {
    final next = AppScope.of(context).api.shiftSwaps();
    setState(() => _future = next);
    await next;
  }

  Future<void> _act(String id, String action) async {
    final l = AppLocalizations.of(context);
    try {
      await AppScope.of(context).api.answerShiftSwap(id, action);
      await _refresh();
    } on Object catch (error) {
      if (mounted) _snack(context, errorMessage(l, error));
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return FutureBuilder(
      future: _future,
      builder: (context, snapshot) => RefreshIndicator(
        onRefresh: _refresh,
        child:
            AsyncBody<({List<ShiftSwap> outgoing, List<ShiftSwap> incoming})>(
              snapshot: snapshot,
              onRetry: _refresh,
              errorText: (e) => errorMessage(l, e),
              builder: (data) => ListView(
                padding: pagePadding(context),
                children: [
                  if (data.incoming.isEmpty && data.outgoing.isEmpty)
                    EmptyState(icon: Icons.swap_horiz, message: l.swapsNone),
                  if (data.incoming.isNotEmpty)
                    SectionHeader(l.swapsIncoming, icon: Icons.call_received),
                  for (final s in data.incoming)
                    _SwapCard(swap: s, incoming: true, onAction: _act),
                  if (data.outgoing.isNotEmpty)
                    SectionHeader(l.swapsOutgoing, icon: Icons.call_made),
                  for (final s in data.outgoing)
                    _SwapCard(swap: s, incoming: false, onAction: _act),
                ],
              ),
            ),
      ),
    );
  }
}

String swapStatusLabel(AppLocalizations l, String status) => switch (status) {
  'PENDING_PEER' => l.swapStatus_PENDING_PEER,
  'PENDING_MANAGER' => l.swapStatus_PENDING_MANAGER,
  'APPROVED' => l.swapStatus_APPROVED,
  'REJECTED' => l.swapStatus_REJECTED,
  'DECLINED' => l.swapStatus_DECLINED,
  'CANCELLED' => l.swapStatus_CANCELLED,
  _ => l.swapStatus_EXPIRED,
};

class _SwapCard extends StatelessWidget {
  const _SwapCard({
    required this.swap,
    required this.incoming,
    required this.onAction,
  });
  final ShiftSwap swap;
  final bool incoming;
  final Future<void> Function(String id, String action) onAction;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    final arabic = Localizations.localeOf(context).languageCode == 'ar';
    final other = incoming ? swap.requester : swap.colleague;
    final name = other?.display(arabic) ?? '';
    String shift(SwapShift? s) => s == null
        ? ''
        : '${formatDate(locale, s.date)} · ${l.shiftTime(formatTime(locale, s.start), formatTime(locale, s.end))}';
    final title = swap.theirShift != null
        ? l.swapExchange(name)
        : incoming
        ? l.swapCoverIncoming(name)
        : l.swapCover(name);
    final color = switch (swap.status) {
      'APPROVED' => approvedColor(context),
      'PENDING_PEER' || 'PENDING_MANAGER' => pendingColor(context),
      _ => Theme.of(context).colorScheme.outline,
    };
    return SurfaceCard(
      accent: color,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: Theme.of(
              context,
            ).textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 4),
          Text(shift(swap.myShift)),
          if (swap.theirShift != null) Text('⇄ ${shift(swap.theirShift)}'),
          if (swap.reason != null)
            Text(
              swap.reason!,
              style: TextStyle(
                color: Theme.of(context).colorScheme.onSurfaceVariant,
              ),
            ),
          if (swap.managerNotes != null) Text(swap.managerNotes!),
          const SizedBox(height: Gap.s),
          StatusChip(label: swapStatusLabel(l, swap.status), color: color),
          if (incoming && swap.status == 'PENDING_PEER') ...[
            const SizedBox(height: Gap.s),
            Row(
              children: [
                FilledButton(
                  onPressed: () => onAction(swap.id, 'ACCEPT'),
                  child: Text(l.swapAccept),
                ),
                const SizedBox(width: Gap.s),
                OutlinedButton(
                  onPressed: () => onAction(swap.id, 'DECLINE'),
                  child: Text(l.swapDecline),
                ),
              ],
            ),
          ],
          if (!incoming && swap.open)
            Align(
              alignment: AlignmentDirectional.centerEnd,
              child: TextButton(
                onPressed: () => onAction(swap.id, 'CANCEL'),
                child: Text(l.swapCancel),
              ),
            ),
        ],
      ),
    );
  }
}

/// From a future shift: pick a colleague to take it, or one of their shifts to exchange.
Future<void> startShiftSwap(BuildContext context, ScheduleDay day) async {
  final l = AppLocalizations.of(context);
  final api = AppScope.of(context).api;
  final id = day.id;
  if (id == null) return;
  final locale = Localizations.localeOf(context).toLanguageTag();
  final arabic = Localizations.localeOf(context).languageCode == 'ar';
  final messenger = ScaffoldMessenger.of(context);
  List<SwapColleague> colleagues;
  try {
    colleagues = await api.swapColleagues(id);
  } on Object catch (error) {
    messenger.showSnackBar(SnackBar(content: Text(errorMessage(l, error))));
    return;
  }
  if (!context.mounted) return;
  final choice = await showModalBottomSheet<({String colleagueId, String? theirShift})>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (context) => DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.7,
      builder: (context, controller) => ListView(
        controller: controller,
        padding: const EdgeInsets.fromLTRB(Gap.l, 0, Gap.l, Gap.l),
        children: [
          Text(
            l.swapAskTitle,
            style: Theme.of(
              context,
            ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
          ),
          Text(
            '${formatDate(locale, day.date)} · ${l.shiftTime(formatTime(locale, day.expectedStart), formatTime(locale, day.expectedEnd))}',
          ),
          const SizedBox(height: Gap.m),
          if (colleagues.isEmpty) Text(l.swapNoColleagues),
          for (final c in colleagues) ...[
            ListTile(
              contentPadding: EdgeInsets.zero,
              leading: const CircleAvatar(child: Icon(Icons.person_outline)),
              title: Text(c.person.display(arabic)),
              subtitle: Text(c.freeThatDay ? l.swapFree : l.swapBusy),
              onTap: c.freeThatDay
                  ? () => Navigator.pop(context, (
                      colleagueId: c.person.id,
                      theirShift: null,
                    ))
                  : null,
              trailing: c.freeThatDay ? const Icon(Icons.chevron_right) : null,
            ),
            for (final s in c.shifts)
              Padding(
                padding: const EdgeInsetsDirectional.only(start: 56),
                child: OutlinedButton.icon(
                  icon: const Icon(Icons.swap_horiz),
                  label: Text(
                    '${formatDate(locale, s.date)} · ${l.shiftTime(formatTime(locale, s.start), formatTime(locale, s.end))}',
                  ),
                  onPressed: () => Navigator.pop(context, (
                    colleagueId: c.person.id,
                    theirShift: s.id,
                  )),
                ),
              ),
            const Divider(),
          ],
        ],
      ),
    ),
  );
  if (choice == null || !context.mounted) return;
  final reason = await _askText(context, l.swapReason, required: false);
  if (reason == null) return;
  try {
    await api.requestShiftSwap(
      scheduleId: id,
      colleagueId: choice.colleagueId,
      theirScheduleId: choice.theirShift,
      reason: reason,
    );
    messenger.showSnackBar(SnackBar(content: Text(l.swapSent)));
  } on Object catch (error) {
    messenger.showSnackBar(SnackBar(content: Text(errorMessage(l, error))));
  }
}

/// Small colour helper so screens share tile accents.
Color brandSuccess(BuildContext context) => BrandTheme.of(context).success;
