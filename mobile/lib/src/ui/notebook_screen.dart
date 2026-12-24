import 'dart:async';

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:intl/intl.dart' show DateFormat;
import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import '../push/web_notifications.dart';
import '../reminders/reminders.dart';
import 'app_scope.dart';
import 'fx.dart';
import 'messages.dart';
import 'theme.dart';
import 'widgets.dart';

const _leads = [120, 60, 30, 0];

String _leadLabel(AppLocalizations l, int lead, {required bool shift}) =>
    switch (lead) {
      120 => l.reminderTwoHours,
      60 => l.reminderHour,
      30 => l.reminderHalfHour,
      _ => shift ? l.reminderOff : l.reminderAtTime,
    };

/// Saturday first, as the work week is written here.
const _week = [
  DateTime.saturday,
  DateTime.sunday,
  DateTime.monday,
  DateTime.tuesday,
  DateTime.wednesday,
  DateTime.thursday,
  DateTime.friday,
];

String _dayName(String locale, int weekday) =>
    DateFormat.E(locale).format(DateTime(2024, 1, weekday));

/// The employee's notebook: alerts before their shifts, and their own notes
/// and reminders. Kept on the phone; nobody else sees it.
class NotebookScreen extends StatefulWidget {
  const NotebookScreen({super.key});

  @override
  State<NotebookScreen> createState() => _NotebookScreenState();
}

class _NotebookScreenState extends State<NotebookScreen>
    with WidgetsBindingObserver {
  final _reminders = Reminders.instance;
  bool _exact = true;

  Locale get _locale => Localizations.localeOf(context);

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _reminders.addListener(_changed);
    WebNotifications.instance.addListener(_changed);
    unawaited(_checkExact());
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    unawaited(_reminders.open(AppScope.of(context).auth.userId));
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _reminders.removeListener(_changed);
    WebNotifications.instance.removeListener(_changed);
    super.dispose();
  }

  void _changed() {
    if (mounted) setState(() {});
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // Back from the phone's settings.
    if (state == AppLifecycleState.resumed) unawaited(_checkExact());
  }

  Future<void> _checkExact() async {
    final exact = await _reminders.exact();
    if (!mounted || exact == _exact) return;
    setState(() => _exact = exact);
    if (exact) await _reminders.sync(_locale);
  }

  Future<void> _edit([NotebookItem? item, bool work = false]) async {
    final l = AppLocalizations.of(context);
    final saved = await Navigator.of(context).push<NotebookItem>(
      MaterialPageRoute(
        builder: (_) => NotebookItemScreen(
          item:
              item ??
              (work
                  ? NotebookItem(
                      id: 0,
                      text: l.notebookWorkText,
                      minutes: 9 * 60,
                      weekdays: {
                        for (final day in _week)
                          if (day != DateTime.friday) day,
                      },
                      lead: 120,
                      work: true,
                    )
                  : null),
        ),
      ),
    );
    if (saved == null || !mounted) return;
    final items = [..._reminders.notebook];
    final at = items.indexWhere((x) => x.id == saved.id);
    if (at >= 0) {
      items[at] = saved;
    } else {
      items.add(saved);
    }
    await _reminders.change(_locale, notebook: items);
  }

  Future<void> _put(NotebookItem item) => _reminders.change(
    _locale,
    notebook: [for (final x in _reminders.notebook) x.id == item.id ? item : x],
  );

  Future<void> _remove(NotebookItem item) async {
    final l = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    final locale = _locale;
    final before = _reminders.notebook;
    await _reminders.change(
      locale,
      notebook: before.where((x) => x.id != item.id).toList(),
    );
    messenger
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          content: Text(l.notebookDeleted),
          action: SnackBarAction(
            label: l.notebookUndo,
            onPressed: () =>
                unawaited(_reminders.change(locale, notebook: before)),
          ),
        ),
      );
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final now = DateTime.now();
    final managerOnly = AppScope.of(context).auth.session?.managerOnly ?? false;
    final far = DateTime(9999);
    final items = [..._reminders.notebook]
      ..sort((a, b) {
        if (a.done != b.done) return a.done ? 1 : -1;
        return (a.next(now) ?? far).compareTo(b.next(now) ?? far);
      });
    return Scaffold(
      appBar: AppBar(title: Text(l.notebookTitle)),
      floatingActionButton: FloatingActionButton.extended(
        key: const Key('notebook.add'),
        onPressed: _edit,
        icon: const Icon(Icons.add),
        label: Text(l.notebookAdd),
      ),
      body: ListView(
        padding: pagePadding(
          context,
          top: Gap.m,
        ).add(const EdgeInsets.only(bottom: 88)),
        children: [
          if (!_exact)
            Padding(
              padding: const EdgeInsets.only(bottom: Gap.m),
              child: SurfaceCard(
                onTap: _reminders.askExact,
                child: Row(
                  children: [
                    const IconTile(Icons.alarm_on),
                    const SizedBox(width: Gap.m),
                    Expanded(child: Text(l.notebookExact)),
                    const Icon(Icons.chevron_right, size: 20),
                  ],
                ),
              ),
            ),
          if (!Reminders.supported)
            Padding(
              padding: const EdgeInsets.only(bottom: Gap.m),
              child: switch (WebNotifications.instance.status) {
                WebPushStatus.denied => Text(
                  l.webPushDenied,
                  style: theme.textTheme.bodyLarge,
                ),
                WebPushStatus.unsupported => Text(
                  l.notebookNoAlerts,
                  style: theme.textTheme.bodyLarge,
                ),
                _ => SurfaceCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(l.webPushAsk, style: theme.textTheme.bodyLarge),
                      const SizedBox(height: Gap.m),
                      const _TurnOnNotifications(),
                    ],
                  ),
                ),
              },
            ),
          if (!managerOnly && Reminders.supported)
            SurfaceCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(l.notebookShift, style: theme.textTheme.titleMedium),
                  const SizedBox(height: Gap.xs),
                  Text(
                    _reminders.shiftLead == 0
                        ? l.notebookShiftOff
                        : l.notebookShiftHint,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                  const SizedBox(height: Gap.m),
                  _LeadPicker(
                    value: _reminders.shiftLead,
                    shift: true,
                    onChanged: (lead) =>
                        unawaited(_reminders.change(_locale, shiftLead: lead)),
                  ),
                  if (!_reminders.hasShifts) ...[
                    const SizedBox(height: Gap.m),
                    Text(l.notebookNoShifts, style: theme.textTheme.bodyMedium),
                    const SizedBox(height: Gap.s),
                    OutlinedButton.icon(
                      key: const Key('notebook.work'),
                      onPressed: () => _edit(null, true),
                      icon: const Icon(Icons.work_history_outlined),
                      label: Text(l.notebookWorkTimes),
                    ),
                  ],
                  const Divider(height: Gap.xxl),
                  SwitchListTile(
                    key: const Key('notebook.clockOut'),
                    contentPadding: EdgeInsets.zero,
                    title: Text(l.notebookClockOut),
                    value: _reminders.clockOut,
                    onChanged: (on) =>
                        unawaited(_reminders.change(_locale, clockOut: on)),
                  ),
                ],
              ),
            ),
          if (!kIsWeb) const SizedBox(height: Gap.m),
          // On iPhone every notification has the phone's own sound.
          if (!kIsWeb)
            SurfaceCard(
              onTap: _reminders.openSounds,
              child: Row(
                children: [
                  const IconTile(Icons.volume_up_outlined),
                  const SizedBox(width: Gap.m),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          l.notebookSounds,
                          style: theme.textTheme.titleMedium,
                        ),
                        Text(
                          l.notebookSoundsHint,
                          style: theme.textTheme.bodyMedium?.copyWith(
                            color: theme.colorScheme.onSurfaceVariant,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const Icon(Icons.chevron_right, size: 20),
                ],
              ),
            ),
          SectionHeader(l.notebookMine),
          if (items.isEmpty)
            Text(
              l.notebookEmpty,
              style: theme.textTheme.bodyLarge?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            )
          else
            SurfaceCard(
              padding: EdgeInsets.zero,
              child: Column(
                children: [
                  for (final (index, item) in items.indexed) ...[
                    if (index > 0) const Divider(height: 1),
                    Dismissible(
                      key: ValueKey('notebook.${item.id}'),
                      onDismissed: (_) => unawaited(_remove(item)),
                      background: ColoredBox(
                        color: theme.colorScheme.errorContainer,
                      ),
                      child: ListTile(
                        onTap: () => _edit(item),
                        leading: item.repeats
                            ? const Icon(Icons.repeat)
                            : Checkbox(
                                value: item.done,
                                onChanged: (done) =>
                                    unawaited(_put(item.copyWith(done: done))),
                              ),
                        title: Text(
                          item.text,
                          style: item.done
                              ? TextStyle(
                                  decoration: TextDecoration.lineThrough,
                                  color: theme.colorScheme.onSurfaceVariant,
                                )
                              : const TextStyle(fontWeight: FontWeight.w600),
                        ),
                        subtitle: item.minutes == null
                            ? null
                            : Text(_when(l, item)),
                        trailing: IconButton(
                          tooltip: l.notebookDelete,
                          icon: const Icon(Icons.delete_outline),
                          onPressed: () => unawaited(_remove(item)),
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          const SizedBox(height: Gap.m),
          Text(
            kIsWeb ? l.notebookPrivateWeb : l.notebookPrivate,
            style: theme.textTheme.bodySmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
        ],
      ),
    );
  }

  String _when(AppLocalizations l, NotebookItem item) {
    final locale = _locale.toLanguageTag();
    final minutes = item.minutes!;
    final time = formatTime(
      locale,
      DateTime(2024, 1, 1, minutes ~/ 60, minutes % 60),
    );
    final day = item.repeats
        ? item.weekdays.length == 7
              ? l.notebookEveryDay
              : [
                  for (final d in _week)
                    if (item.weekdays.contains(d)) _dayName(locale, d),
                ].join(l.comma)
        : formatDate(locale, item.date);
    return '$time · $day';
  }
}

/// On iPhone: asks once to allow notifications, above the main tabs.
class WebNotificationsOffer extends StatelessWidget {
  const WebNotificationsOffer({super.key});

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return ListenableBuilder(
      listenable: WebNotifications.instance,
      builder: (context, _) => !WebNotifications.instance.offer
          ? const SizedBox.shrink()
          : Padding(
              padding: const EdgeInsets.fromLTRB(Gap.l, Gap.m, Gap.l, Gap.s),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    l.webPushAsk,
                    style: Theme.of(context).textTheme.bodyLarge,
                  ),
                  const SizedBox(height: Gap.s),
                  Row(
                    children: [
                      const Expanded(child: _TurnOnNotifications()),
                      TextButton(
                        onPressed: WebNotifications.instance.later,
                        child: Text(l.webPushLater),
                      ),
                    ],
                  ),
                ],
              ),
            ),
    );
  }
}

class _TurnOnNotifications extends StatefulWidget {
  const _TurnOnNotifications();

  @override
  State<_TurnOnNotifications> createState() => _TurnOnNotificationsState();
}

class _TurnOnNotificationsState extends State<_TurnOnNotifications> {
  bool _busy = false;

  Future<void> _turnOn() async {
    final l = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _busy = true);
    final on = await WebNotifications.instance.turnOn();
    if (mounted) setState(() => _busy = false);
    messenger.showSnackBar(
      SnackBar(
        content: Text(
          on
              ? l.webPushOn
              : WebNotifications.instance.status == WebPushStatus.denied
              ? l.webPushDenied
              : l.webPushFailed,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) => FilledButton.icon(
    key: const Key('webPush.on'),
    onPressed: _busy ? null : _turnOn,
    icon: const Icon(Icons.notifications_active_outlined),
    label: Text(AppLocalizations.of(context).webPushTurnOn),
  );
}

class _LeadPicker extends StatelessWidget {
  const _LeadPicker({
    required this.value,
    required this.shift,
    required this.onChanged,
  });

  final int value;
  final bool shift;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return Wrap(
      spacing: Gap.s,
      runSpacing: Gap.s,
      children: [
        for (final lead in _leads)
          ChoiceChip(
            key: Key('lead.$lead'),
            showCheckmark: false,
            label: Text(_leadLabel(l, lead, shift: shift)),
            selected: value == lead,
            onSelected: (_) => onChanged(lead),
          ),
      ],
    );
  }
}

/// Writes or changes one line of the notebook.
class NotebookItemScreen extends StatefulWidget {
  const NotebookItemScreen({super.key, this.item});

  final NotebookItem? item;

  @override
  State<NotebookItemScreen> createState() => _NotebookItemScreenState();
}

class _NotebookItemScreenState extends State<NotebookItemScreen> {
  late final _text = TextEditingController(text: widget.item?.text);
  late bool _alert = widget.item?.minutes != null;
  late int _minutes = widget.item?.minutes ?? _nextHour();
  late bool _weekly = widget.item?.repeats ?? false;
  late DateTime _date = widget.item?.date ?? DateUtils.dateOnly(DateTime.now());
  late final Set<int> _days = {...?widget.item?.weekdays};
  late int _lead = widget.item?.lead ?? 0;
  String? _error;

  static int _nextHour() => (DateTime.now().hour + 1) % 24 * 60;

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<void> _pickTime() async {
    final picked = await showTimePicker(
      context: context,
      initialTime: TimeOfDay(hour: _minutes ~/ 60, minute: _minutes % 60),
    );
    if (picked != null && mounted) {
      setState(() => _minutes = picked.hour * 60 + picked.minute);
    }
  }

  Future<void> _pickDate() async {
    final today = DateUtils.dateOnly(DateTime.now());
    final picked = await showDatePicker(
      context: context,
      initialDate: _date.isBefore(today) ? today : _date,
      firstDate: today,
      lastDate: DateTime(today.year + 2, today.month, today.day),
    );
    if (picked != null && mounted) setState(() => _date = picked);
  }

  void _save() {
    final l = AppLocalizations.of(context);
    final text = _text.text.trim();
    final at = DateTime(
      _date.year,
      _date.month,
      _date.day,
      _minutes ~/ 60,
      _minutes % 60,
    );
    final error = text.isEmpty
        ? l.notebookErrText
        : _alert && _weekly && _days.isEmpty
        ? l.notebookErrDays
        : _alert && !_weekly && !at.isAfter(DateTime.now())
        ? l.notebookErrPast
        : null;
    if (error != null) {
      setState(() => _error = error);
      return;
    }
    final old = widget.item?.id ?? 0;
    Navigator.of(context).pop(
      NotebookItem(
        id: old != 0 ? old : DateTime.now().millisecondsSinceEpoch,
        text: text,
        minutes: _alert ? _minutes : null,
        date: _alert && !_weekly ? _date : null,
        weekdays: _alert && _weekly ? _days : const {},
        lead: _alert ? _lead : 0,
        work: widget.item?.work ?? false,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    return Scaffold(
      appBar: AppBar(title: Text(l.notebookItem)),
      body: ListView(
        padding: pagePadding(context, top: Gap.m),
        children: [
          TextField(
            key: const Key('notebook.text'),
            controller: _text,
            maxLength: 200,
            minLines: 2,
            maxLines: 5,
            autofocus: widget.item == null,
            decoration: InputDecoration(labelText: l.notebookText),
          ),
          if (Reminders.supported)
            SwitchListTile(
              key: const Key('notebook.alert'),
              contentPadding: EdgeInsets.zero,
              title: Text(l.notebookAlert),
              value: _alert,
              onChanged: (on) => setState(() => _alert = on),
            ),
          if (_alert) ...[
            const SizedBox(height: Gap.s),
            SegmentedButton<bool>(
              showSelectedIcon: false,
              segments: [
                ButtonSegment(value: false, label: Text(l.notebookOnce)),
                ButtonSegment(value: true, label: Text(l.notebookWeekly)),
              ],
              selected: {_weekly},
              onSelectionChanged: (v) => setState(() => _weekly = v.first),
            ),
            const SizedBox(height: Gap.m),
            if (_weekly)
              Wrap(
                spacing: Gap.s,
                runSpacing: Gap.s,
                children: [
                  for (final day in _week)
                    FilterChip(
                      showCheckmark: false,
                      label: Text(_dayName(locale, day)),
                      selected: _days.contains(day),
                      onSelected: (on) => setState(
                        () => on ? _days.add(day) : _days.remove(day),
                      ),
                    ),
                ],
              )
            else
              OutlinedButton.icon(
                key: const Key('notebook.date'),
                onPressed: _pickDate,
                icon: const Icon(Icons.event_outlined),
                label: Text(formatDate(locale, _date)),
              ),
            const SizedBox(height: Gap.m),
            OutlinedButton.icon(
              key: const Key('notebook.time'),
              onPressed: _pickTime,
              icon: const Icon(Icons.schedule),
              label: Text(
                formatTime(
                  locale,
                  DateTime(2024, 1, 1, _minutes ~/ 60, _minutes % 60),
                ),
              ),
            ),
            const SizedBox(height: Gap.xl),
            Text(l.notebookLead, style: theme.textTheme.titleMedium),
            const SizedBox(height: Gap.xs),
            Text(
              l.notebookLeadHint,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: Gap.m),
            _LeadPicker(
              value: _lead,
              shift: false,
              onChanged: (lead) => setState(() => _lead = lead),
            ),
          ],
          const SizedBox(height: Gap.xl),
          if (_error != null) ...[
            ErrorBanner(message: _error!),
            const SizedBox(height: Gap.m),
          ],
          BigButton(
            key: const Key('notebook.save'),
            label: l.save,
            onPressed: _save,
          ),
          const SizedBox(height: Gap.xl),
        ],
      ),
    );
  }
}
