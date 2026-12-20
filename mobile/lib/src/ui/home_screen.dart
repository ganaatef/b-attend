import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import '../api/models.dart';
import '../clock/clock_service.dart';
import '../clock/location_service.dart';
import 'app_scope.dart';
import 'messages.dart';
import 'missions_screen.dart';
import 'widgets.dart';

class HomeData {
  const HomeData(this.dashboard, this.upcoming, [this.missions]);
  final Dashboard dashboard;
  final List<ScheduleDay> upcoming;

  /// Null when the missions could not be loaded; the home screen works
  /// without them.
  final MissionsOverview? missions;
}

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  Future<HomeData>? _future;
  ClockStage? _stage;

  /// The company's today from the last missions answer.
  DateTime? _missionsToday;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= _load();
  }

  Future<HomeData> _load() async {
    final api = AppScope.of(context).api;
    final results = await Future.wait<Object?>([
      api.dashboard(),
      api.schedule(),
      api.missions().then<MissionsOverview?>(
        (value) => value,
        onError: (Object _) => null,
      ),
    ]);
    final dashboard = results[0] as Dashboard;
    final schedule = results[1] as List<ScheduleDay>;
    final missions = results[2] as MissionsOverview?;
    final today = DateUtils.dateOnly(DateTime.now());
    final upcoming = schedule
        .where((day) => day.date != null && day.date!.isAfter(today))
        .take(7)
        .toList();
    _missionsToday = missions?.today;
    return HomeData(dashboard, upcoming, missions);
  }

  Future<void> _refresh() async {
    final future = _load();
    setState(() {
      _future = future;
    });
    try {
      await future;
    } on Object {
      // Shown by the FutureBuilder.
    }
  }

  Future<void> _clock(String type) async {
    if (_stage != null) return;
    final scope = AppScope.of(context);
    final l = AppLocalizations.of(context);
    setState(() => _stage = ClockStage.locating);
    try {
      final result = await scope.clock.clock(
        type,
        onStage: (stage) {
          if (mounted) setState(() => _stage = stage);
        },
      );
      if (!mounted) return;
      setState(() => _stage = null);
      final requestMission = await showClockResult(context, result);
      if (requestMission && mounted) await _requestMission();
      if (mounted) await _refresh();
    } on MockLocationException {
      if (!mounted) return;
      setState(() => _stage = null);
      await showDialog<void>(
        context: context,
        builder: (context) => AlertDialog(
          key: const Key('clock.mockLocationDialog'),
          icon: Icon(
            Icons.gps_off,
            size: 40,
            color: Theme.of(context).colorScheme.error,
          ),
          title: Text(l.mockLocationTitle),
          content: Text(l.mockLocationBody),
          actions: [
            FilledButton(
              onPressed: () => Navigator.of(context).pop(),
              child: Text(l.ok),
            ),
          ],
        ),
      );
    } on Object catch (error) {
      if (!mounted) return;
      setState(() => _stage = null);
      final failure = error is LocationException && error.needsSettings
          ? error.failure
          : null;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(errorMessage(l, error)),
          duration: const Duration(seconds: 6),
          action: failure == null
              ? null
              : SnackBarAction(
                  label: l.openSettings,
                  onPressed: () => scope.clock.location.openSettings(failure),
                ),
        ),
      );
      if (error is! LocationException) await _refresh();
    }
  }

  /// Opens the mission form for today, after a punch outside the work area.
  Future<void> _requestMission() async {
    final today = _missionsToday ?? DateUtils.dateOnly(DateTime.now());
    await openMissionForm(context, initialDate: today, today: today);
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return FutureBuilder<HomeData>(
      future: _future,
      builder: (context, snapshot) => RefreshIndicator(
        onRefresh: _refresh,
        child: AsyncBody<HomeData>(
          snapshot: snapshot,
          onRetry: _refresh,
          errorText: (error) => errorMessage(l, error),
          builder: (data) => _content(context, data),
        ),
      ),
    );
  }

  Widget _content(BuildContext context, HomeData data) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    final dashboard = data.dashboard;
    final today = dashboard.todaySchedule;
    final clockedIn = dashboard.nextAction == PunchType.clockOut;
    final canClock =
        dashboard.mobileClockEnabled && (today?.allowsMobileClockIn ?? true);
    final arabic = Localizations.localeOf(context).languageCode == 'ar';

    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 16, 20, 32),
      children: [
        Text(
          l.hello(dashboard.displayName(arabic: arabic)),
          style: theme.textTheme.headlineSmall,
        ),
        if (dashboard.jobTitle != null || dashboard.branchName != null)
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Text(
              [
                dashboard.jobTitle,
                dashboard.branchName,
              ].whereType<String>().join(' · '),
              style: theme.textTheme.bodyMedium,
            ),
          ),
        if (data.missions?.onMissionToday ?? false) ...[
          const SizedBox(height: 16),
          MissionTodayBanner(mission: data.missions!.missionToday),
        ],
        const SizedBox(height: 20),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    const Icon(Icons.schedule),
                    const SizedBox(width: 8),
                    Text(l.todayShift, style: theme.textTheme.titleMedium),
                  ],
                ),
                const SizedBox(height: 10),
                if (today == null)
                  Text(l.noShiftToday, style: theme.textTheme.bodyLarge)
                else ...[
                  Text(
                    l.shiftTime(
                      formatTime(locale, today.expectedStart),
                      formatTime(locale, today.expectedEnd),
                    ),
                    style: theme.textTheme.headlineSmall,
                  ),
                  if (today.shiftName != null || today.branchName != null)
                    Text(
                      [
                        today.shiftName,
                        today.branchName,
                      ].whereType<String>().join(' · '),
                    ),
                ],
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        _StatusRow(
          clockedIn: clockedIn,
          lastPunch: dashboard.lastPunch,
          locale: locale,
        ),
        const SizedBox(height: 20),
        if (!canClock)
          ErrorBanner(message: l.mobileClockDisabledBanner)
        else
          _ClockButton(
            clockedIn: clockedIn,
            stage: _stage,
            onPressed: () =>
                _clock(clockedIn ? PunchType.clockOut : PunchType.clockIn),
          ),
        const SizedBox(height: 28),
        Text(l.upcomingShifts, style: theme.textTheme.titleMedium),
        const SizedBox(height: 8),
        if (data.upcoming.isEmpty)
          Text(l.noUpcomingShifts)
        else
          for (final day in data.upcoming)
            ListTile(
              contentPadding: EdgeInsets.zero,
              leading: const Icon(Icons.calendar_today_outlined),
              title: Text(formatDate(locale, day.date)),
              subtitle: Text(_scheduleLine(l, locale, day)),
            ),
      ],
    );
  }

  String _scheduleLine(AppLocalizations l, String locale, ScheduleDay day) {
    if (day.status == 'OFF') return l.scheduleOff;
    if (day.status == 'LEAVE') return l.scheduleLeave;
    final time = l.shiftTime(
      formatTime(locale, day.expectedStart),
      formatTime(locale, day.expectedEnd),
    );
    return [time, day.shiftName].whereType<String>().join(' · ');
  }
}

class _StatusRow extends StatelessWidget {
  const _StatusRow({
    required this.clockedIn,
    required this.lastPunch,
    required this.locale,
  });

  final bool clockedIn;
  final PunchSummary? lastPunch;
  final String locale;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final scheme = Theme.of(context).colorScheme;
    return Row(
      children: [
        Icon(
          clockedIn ? Icons.check_circle : Icons.radio_button_unchecked,
          color: clockedIn ? Colors.green.shade700 : scheme.outline,
        ),
        const SizedBox(width: 8),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                clockedIn ? l.statusClockedIn : l.statusClockedOut,
                style: Theme.of(context).textTheme.titleSmall,
              ),
              if (lastPunch != null)
                Text(
                  '${l.lastPunchAt(formatTime(locale, lastPunch!.timestamp))}'
                  ' · ${punchStatusLabel(l, lastPunch!.status)}',
                ),
            ],
          ),
        ),
      ],
    );
  }
}

class _ClockButton extends StatelessWidget {
  const _ClockButton({
    required this.clockedIn,
    required this.stage,
    required this.onPressed,
  });

  final bool clockedIn;
  final ClockStage? stage;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final busy = stage != null;
    final color = clockedIn ? Colors.deepOrange.shade700 : Colors.teal.shade700;
    final label = clockedIn ? l.clockOut : l.clockIn;
    final stageText = switch (stage) {
      ClockStage.locating => l.stageLocating,
      ClockStage.verifying => l.stageVerifying,
      ClockStage.sending => l.stageSending,
      null => null,
    };
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Semantics(
          button: true,
          label: label,
          child: FilledButton(
            key: const Key('clock.button'),
            style: FilledButton.styleFrom(
              backgroundColor: color,
              foregroundColor: Colors.white,
              minimumSize: const Size.fromHeight(96),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(20),
              ),
              textStyle: Theme.of(
                context,
              ).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.bold),
            ),
            onPressed: busy ? null : onPressed,
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                if (busy)
                  const SizedBox(
                    width: 28,
                    height: 28,
                    child: CircularProgressIndicator(strokeWidth: 3),
                  )
                else
                  Icon(clockedIn ? Icons.logout : Icons.login, size: 32),
                const SizedBox(width: 12),
                Flexible(child: Text(label)),
              ],
            ),
          ),
        ),
        if (stageText != null)
          Padding(
            padding: const EdgeInsets.only(top: 10),
            child: Text(stageText, textAlign: TextAlign.center),
          ),
      ],
    );
  }
}

/// Bottom sheet with the server's verdict on a punch. Completes with true
/// when the employee chose to request a mission from it.
Future<bool> showClockResult(BuildContext context, ClockResult result) async {
  final l = AppLocalizations.of(context);
  final locale = Localizations.localeOf(context).toLanguageTag();
  final (title, icon, color) = switch (result.status) {
    PunchStatus.accepted => (
      l.resultAcceptedTitle,
      Icons.check_circle,
      Colors.green.shade700,
    ),
    PunchStatus.rejected => (
      l.resultRejectedTitle,
      Icons.cancel,
      Theme.of(context).colorScheme.error,
    ),
    _ => (l.resultReviewTitle, Icons.hourglass_top, Colors.amber.shade800),
  };
  final time = formatTime(locale, result.timestamp ?? DateTime.now());
  final reasons = result.status == PunchStatus.accepted
      ? const <String>[]
      : result.reasons.map((reason) => trustReason(l, reason)).toSet().toList();
  final dayNote = dayTypeMessage(
    l,
    dayType: result.dayType,
    restDayWork: result.restDayWork,
  );
  final notes = <String>[
    ?dayNote,
    if (result.missionId != null) l.resultOnMission,
    if (result.atOtherBranch) l.resultAtOtherBranch,
  ];

  final choice = await showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (context) => SafeArea(
      // Scrolls on short screens, where the verdict, notes and the mission
      // prompt don't all fit.
      child: SingleChildScrollView(
        child: Padding(
          key: Key('clock.result.${result.status}'),
          padding: const EdgeInsets.fromLTRB(24, 0, 24, 24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Icon(icon, size: 64, color: color),
              const SizedBox(height: 12),
              Text(
                title,
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.titleLarge,
              ),
              const SizedBox(height: 8),
              Text(
                result.type == PunchType.clockOut
                    ? l.resultClockOut(time)
                    : l.resultClockIn(time),
                textAlign: TextAlign.center,
              ),
              if (result.insideGeofence == false) ...[
                const SizedBox(height: 8),
                Text(l.resultOutsideGeofence, textAlign: TextAlign.center),
              ],
              if (result.distanceMeters != null && result.distanceMeters! > 0)
                Text(
                  l.resultDistance(result.distanceMeters!.round()),
                  textAlign: TextAlign.center,
                ),
              for (final note in notes)
                Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: Text(
                    note,
                    key: const Key('clock.result.note'),
                    textAlign: TextAlign.center,
                  ),
                ),
              if (result.suggestsMission) ...[
                const SizedBox(height: 16),
                _OutsideWorkAreaPrompt(
                  onRequest: () => Navigator.of(context).pop(true),
                ),
              ],
              if (reasons.isNotEmpty) ...[
                const SizedBox(height: 16),
                Text(
                  l.resultReasons,
                  style: Theme.of(context).textTheme.titleSmall,
                ),
                for (final reason in reasons)
                  Padding(
                    padding: const EdgeInsets.only(top: 4),
                    child: Text('• $reason'),
                  ),
              ],
              const SizedBox(height: 20),
              if (result.suggestsMission)
                OutlinedButton(
                  key: const Key('clock.result.ok'),
                  style: OutlinedButton.styleFrom(
                    minimumSize: const Size.fromHeight(56),
                  ),
                  onPressed: () => Navigator.of(context).pop(false),
                  child: Text(l.ok),
                )
              else
                BigButton(
                  key: const Key('clock.result.ok'),
                  label: l.ok,
                  icon: Icons.check,
                  onPressed: () => Navigator.of(context).pop(false),
                ),
            ],
          ),
        ),
      ),
    ),
  );
  return choice ?? false;
}

/// "You're outside the work area" with a button to request a mission.
class _OutsideWorkAreaPrompt extends StatelessWidget {
  const _OutsideWorkAreaPrompt({required this.onRequest});

  final VoidCallback onRequest;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    return Container(
      key: const Key('clock.outsideWorkArea'),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: scheme.secondaryContainer,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Icon(Icons.wrong_location, color: scheme.onSecondaryContainer),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  l.outsideWorkAreaTitle,
                  style: theme.textTheme.titleSmall?.copyWith(
                    color: scheme.onSecondaryContainer,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Text(
            l.outsideWorkAreaBody,
            style: TextStyle(color: scheme.onSecondaryContainer),
          ),
          const SizedBox(height: 12),
          BigButton(
            key: const Key('clock.requestMission'),
            label: l.newMission,
            icon: Icons.business_center_outlined,
            onPressed: onRequest,
          ),
        ],
      ),
    );
  }
}
