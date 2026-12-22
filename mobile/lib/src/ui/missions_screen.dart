import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import '../api/models.dart';
import 'app_scope.dart';
import 'fx.dart';
import 'messages.dart';
import 'theme.dart';
import 'widgets.dart';

/// Opens the mission request form; true when a request was sent.
///
/// [initialDate] prefills the date (e.g. today after a punch outside the
/// work area); [today] is the company's today from the server, used for the
/// date limits, falling back to the phone's date.
Future<bool> openMissionForm(
  BuildContext context, {
  DateTime? initialDate,
  DateTime? today,
}) async {
  final created = await Navigator.of(context).push<bool>(
    MaterialPageRoute(
      builder: (_) => NewMissionScreen(initialDate: initialDate, today: today),
    ),
  );
  if (created == true && context.mounted) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(AppLocalizations.of(context).missionSubmitted)),
    );
  }
  return created == true;
}

/// Missions (مأموريات): approved work away from the branch.
class MissionsScreen extends StatefulWidget {
  const MissionsScreen({super.key});

  @override
  State<MissionsScreen> createState() => _MissionsScreenState();
}

class _MissionsScreenState extends State<MissionsScreen> {
  Future<MissionsOverview>? _future;
  String? _cancelling;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= AppScope.of(context).api.missions();
  }

  Future<void> _refresh() async {
    final future = AppScope.of(context).api.missions();
    setState(() {
      _future = future;
    });
    try {
      await future;
    } on Object {
      // Shown by the FutureBuilder.
    }
  }

  Future<void> _newMission(MissionsOverview overview) async {
    final created = await openMissionForm(context, today: overview.today);
    if (created && mounted) await _refresh();
  }

  Future<void> _cancel(Mission mission) async {
    final l = AppLocalizations.of(context);
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        key: const Key('mission.cancelDialog'),
        content: Text(l.missionCancelConfirm),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: Text(l.missionKeep),
          ),
          FilledButton(
            key: const Key('mission.cancelConfirm'),
            onPressed: () => Navigator.of(context).pop(true),
            child: Text(l.missionCancel),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    final api = AppScope.of(context).api;
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _cancelling = mission.id);
    String message;
    try {
      await api.cancelMission(mission.id);
      message = l.missionCancelledNotice;
    } on Object catch (error) {
      message = missionErrorMessage(l, error);
    }
    if (!mounted) return;
    setState(() => _cancelling = null);
    messenger.showSnackBar(SnackBar(content: Text(message)));
    await _refresh();
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return FutureBuilder<MissionsOverview>(
      future: _future,
      builder: (context, snapshot) {
        final overview = snapshot.data;
        return Scaffold(
          floatingActionButton: overview != null
              ? FloatingActionButton.extended(
                  key: const Key('missions.new'),
                  // Other tabs keep their buttons alive in the shell's
                  // IndexedStack, so the default hero tag would clash.
                  heroTag: 'missions.new',
                  onPressed: () => _newMission(overview),
                  icon: const Icon(Icons.add),
                  label: Text(l.newMission),
                )
              : null,
          body: RefreshIndicator(
            onRefresh: _refresh,
            child: AsyncBody<MissionsOverview>(
              snapshot: snapshot,
              onRetry: _refresh,
              errorText: (error) => errorMessage(l, error),
              builder: (overview) => _content(context, overview),
            ),
          ),
        );
      },
    );
  }

  Widget _content(BuildContext context, MissionsOverview overview) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final today = overview.today ?? DateUtils.dateOnly(DateTime.now());
    return ListView(
      padding: pagePadding(context, bottom: 96),
      children: [
        if (overview.onMissionToday) ...[
          FadeSlideIn(
            child: MissionTodayBanner(mission: overview.missionToday),
          ),
          const SizedBox(height: Gap.m),
        ],
        FadeSlideIn(
          child: Container(
            padding: const EdgeInsetsDirectional.fromSTEB(14, 12, 14, 12),
            decoration: BoxDecoration(
              color: theme.colorScheme.surfaceContainer,
              borderRadius: BorderRadius.circular(Radii.m),
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(
                  Icons.info_outline,
                  size: 20,
                  color: theme.colorScheme.primary,
                ),
                const SizedBox(width: Gap.m),
                Expanded(
                  child: Text(
                    l.missionsIntro,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: Gap.xl),
        SectionHeader(l.myMissions, icon: Icons.business_center_outlined),
        if (overview.missions.isEmpty)
          EmptyState(icon: Icons.map_outlined, message: l.noMissions)
        else
          for (final (index, mission) in overview.missions.indexed)
            FadeSlideIn(
              index: index + 1,
              child: _MissionCard(
                mission: mission,
                busy: _cancelling == mission.id,
                onCancel: mission.canCancel(today)
                    ? () => _cancel(mission)
                    : null,
              ),
            ),
      ],
    );
  }
}

/// "Approved mission today", on the home and missions screens.
class MissionTodayBanner extends StatelessWidget {
  const MissionTodayBanner({super.key, this.mission});

  final Mission? mission;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final place = mission?.location;
    return Container(
      key: const Key('missionToday'),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        gradient: LinearGradient(
          begin: AlignmentDirectional.topStart,
          end: AlignmentDirectional.bottomEnd,
          colors: [
            scheme.primaryContainer,
            Color.alphaBlend(
              BrandColors.glowCyan.withValues(alpha: 0.12),
              scheme.primaryContainer,
            ),
          ],
        ),
        borderRadius: BorderRadius.circular(Radii.l),
        border: Border.all(color: scheme.primary.withValues(alpha: 0.2)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 40,
            height: 40,
            decoration: BoxDecoration(
              color: scheme.primary.withValues(alpha: 0.12),
              borderRadius: BorderRadius.circular(Radii.s),
            ),
            child: Icon(Icons.business_center, color: scheme.primary),
          ),
          const SizedBox(width: Gap.m),
          Expanded(
            child: DefaultTextStyle.merge(
              style: TextStyle(color: scheme.onPrimaryContainer),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    l.missionTodayTitle,
                    style: theme.textTheme.titleSmall?.copyWith(
                      color: scheme.onPrimaryContainer,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(l.missionTodayBody),
                  if (place != null && place.isNotEmpty)
                    Text(l.missionTodayPlace(place)),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _MissionCard extends StatelessWidget {
  const _MissionCard({
    required this.mission,
    required this.busy,
    required this.onCancel,
  });

  final Mission mission;
  final bool busy;
  final VoidCallback? onCancel;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    final dates = mission.endDate == null
        ? formatDate(locale, mission.date)
        : '${formatDate(locale, mission.date)} – '
              '${formatDate(locale, mission.endDate)}';
    final place = mission.location;
    final note = mission.decisionNotes;
    return SurfaceCard(
      key: Key('mission.${mission.id}'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(child: Text(dates, style: theme.textTheme.titleMedium)),
              const SizedBox(width: 8),
              _MissionStatusChip(status: mission.status),
            ],
          ),
          Padding(
            padding: const EdgeInsets.only(top: Gap.xs),
            child: Text(
              l.daysCount(mission.days),
              style: theme.textTheme.bodyMedium?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Text(mission.reason, style: theme.textTheme.bodyLarge),
          ),
          if (place != null && place.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Row(
                children: [
                  Icon(
                    Icons.place_outlined,
                    size: 18,
                    color: theme.colorScheme.primary,
                  ),
                  const SizedBox(width: 4),
                  Expanded(child: Text(place)),
                ],
              ),
            ),
          if (note != null && note.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Text(l.missionDecisionNote(note)),
            ),
          if (onCancel != null)
            Align(
              alignment: AlignmentDirectional.centerEnd,
              child: TextButton.icon(
                key: Key('mission.cancel.${mission.id}'),
                style: TextButton.styleFrom(
                  foregroundColor: theme.colorScheme.error,
                  minimumSize: const Size(48, 48),
                ),
                onPressed: busy ? null : onCancel,
                icon: busy
                    ? const SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Icon(Icons.close),
                label: Text(l.missionCancel),
              ),
            ),
        ],
      ),
    );
  }
}

class _MissionStatusChip extends StatelessWidget {
  const _MissionStatusChip({required this.status});

  final String status;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final color = switch (status) {
      MissionStatus.approved => approvedColor(context),
      MissionStatus.rejected => scheme.error,
      MissionStatus.cancelled => scheme.outline,
      _ => pendingColor(context),
    };
    return StatusChip(
      label: missionStatusLabel(AppLocalizations.of(context), status),
      color: color,
    );
  }
}

class NewMissionScreen extends StatefulWidget {
  const NewMissionScreen({super.key, this.initialDate, this.today});

  /// Prefilled first day; defaults to today.
  final DateTime? initialDate;

  /// The company's today; defaults to the phone's date.
  final DateTime? today;

  @override
  State<NewMissionScreen> createState() => _NewMissionScreenState();
}

class _NewMissionScreenState extends State<NewMissionScreen> {
  final _formKey = GlobalKey<FormState>();
  final _reason = TextEditingController();
  final _location = TextEditingController();
  late final DateTime _today;
  late DateTime _start;
  DateTime? _end;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _today = DateUtils.dateOnly(widget.today ?? DateTime.now());
    _start = DateUtils.dateOnly(widget.initialDate ?? _today);
  }

  @override
  void dispose() {
    _reason.dispose();
    _location.dispose();
    super.dispose();
  }

  DateTime _addDays(DateTime date, int days) =>
      DateTime(date.year, date.month, date.day + days);

  Future<void> _pickStart() async {
    final first = _addDays(_today, -missionBackdateDays);
    final last = _addDays(_today, missionAheadDays);
    final picked = await showDatePicker(
      context: context,
      firstDate: first,
      lastDate: last,
      initialDate: _start.isBefore(first) || _start.isAfter(last)
          ? _today
          : _start,
    );
    if (picked == null) return;
    setState(() {
      _start = DateUtils.dateOnly(picked);
      final end = _end;
      // Keep the end date only while it still makes a valid range.
      if (end != null &&
          (daysBetween(_start, end) <= 0 ||
              daysBetween(_start, end) > maxMissionDays - 1)) {
        _end = null;
      }
      _error = null;
    });
  }

  Future<void> _pickEnd() async {
    final first = _addDays(_start, 1);
    final picked = await showDatePicker(
      context: context,
      firstDate: first,
      lastDate: _addDays(_start, maxMissionDays - 1),
      initialDate: _end ?? first,
    );
    if (picked == null) return;
    setState(() {
      _end = DateUtils.dateOnly(picked);
      _error = null;
    });
  }

  String? _validateReason(AppLocalizations l, String? text) {
    final value = text?.trim() ?? '';
    if (value.isEmpty) return l.fieldRequired;
    if (value.length < 3) return l.errMissionReasonShort;
    return null;
  }

  Future<void> _submit() async {
    final l = AppLocalizations.of(context);
    if (_busy) return;
    final dateError = missionDateError(start: _start, end: _end, today: _today);
    final formValid = _formKey.currentState?.validate() ?? false;
    if (dateError != null) {
      setState(() => _error = missionCodeMessage(l, dateError));
      return;
    }
    if (!formValid) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await AppScope.of(context).api.requestMission(
        date: _start,
        endDate: _end,
        reason: _reason.text,
        location: _location.text,
      );
      if (mounted) Navigator.of(context).pop(true);
    } on Object catch (error) {
      if (mounted) setState(() => _error = missionErrorMessage(l, error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    final end = _end;
    return Scaffold(
      appBar: AppBar(title: Text(l.newMission)),
      body: SafeArea(
        child: Form(
          key: _formKey,
          child: ListView(
            padding: pagePadding(context, top: Gap.xl),
            children: [
              OutlinedButton.icon(
                key: const Key('mission.date'),
                style: OutlinedButton.styleFrom(
                  minimumSize: const Size.fromHeight(56),
                ),
                onPressed: _pickStart,
                icon: const Icon(Icons.event),
                label: Text(l.missionStartDate(formatDate(locale, _start))),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton.icon(
                      key: const Key('mission.endDate'),
                      style: OutlinedButton.styleFrom(
                        minimumSize: const Size.fromHeight(56),
                      ),
                      onPressed: _pickEnd,
                      icon: const Icon(Icons.date_range),
                      label: Text(
                        end == null
                            ? l.missionAddEndDate
                            : '${l.missionEndDate(formatDate(locale, end))}'
                                  ' · ${l.daysCount(daysBetween(_start, end) + 1)}',
                      ),
                    ),
                  ),
                  if (end != null)
                    IconButton(
                      key: const Key('mission.clearEndDate'),
                      tooltip: l.missionRemoveEndDate,
                      onPressed: () => setState(() => _end = null),
                      icon: const Icon(Icons.close),
                    ),
                ],
              ),
              const SizedBox(height: 16),
              TextFormField(
                key: const Key('mission.reason'),
                controller: _reason,
                maxLength: 500,
                maxLines: 3,
                textInputAction: TextInputAction.newline,
                decoration: InputDecoration(
                  labelText: l.missionReason,
                  hintText: l.missionReasonHint,
                ),
                validator: (text) => _validateReason(l, text),
              ),
              const SizedBox(height: 8),
              TextFormField(
                key: const Key('mission.location'),
                controller: _location,
                maxLength: 200,
                decoration: InputDecoration(
                  labelText: l.missionLocation,
                  prefixIcon: const Icon(Icons.place_outlined),
                ),
              ),
              if (_error != null) ...[
                const SizedBox(height: 8),
                ErrorBanner(message: _error!),
              ],
              const SizedBox(height: 16),
              BigButton(
                key: const Key('mission.submit'),
                label: l.submit,
                icon: Icons.send,
                busy: _busy,
                onPressed: _submit,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
