import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import '../api/models.dart';
import '../clock/clock_service.dart';
import '../clock/location_service.dart';
import 'app_scope.dart';
import 'clock_widgets.dart';
import 'fx.dart';
import 'messages.dart';
import 'missions_screen.dart';
import 'theme.dart';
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

  /// The server's answer to this session's last punch, if any.
  ClockResult? _lastResult;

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
      setState(() {
        _stage = null;
        _lastResult = result;
      });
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
    return Stack(
      children: [
        const Positioned(
          top: 0,
          left: 0,
          right: 0,
          height: 320,
          child: IgnorePointer(child: _HeroGlow()),
        ),
        FutureBuilder<HomeData>(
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
        ),
      ],
    );
  }

  /// Inside or outside the geofence, from this session's punch or from
  /// today's last punch. Unknown otherwise: nothing is guessed.
  (GeofenceStatus, DateTime?) _geofence(Dashboard dashboard) {
    final result = _lastResult;
    if (result?.insideGeofence != null) {
      return (
        result!.insideGeofence!
            ? GeofenceStatus.inside
            : GeofenceStatus.outside,
        result.timestamp,
      );
    }
    final last = dashboard.lastPunch;
    final at = last?.timestamp;
    if (last?.insideGeofence != null &&
        at != null &&
        DateUtils.isSameDay(at, DateTime.now())) {
      return (
        last!.insideGeofence! ? GeofenceStatus.inside : GeofenceStatus.outside,
        at,
      );
    }
    return (GeofenceStatus.unknown, null);
  }

  Widget _content(BuildContext context, HomeData data) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final locale = Localizations.localeOf(context).toLanguageTag();
    final dashboard = data.dashboard;
    final today = dashboard.todaySchedule;
    final clockedIn = dashboard.nextAction == PunchType.clockOut;
    final canClock =
        dashboard.mobileClockEnabled && (today?.allowsMobileClockIn ?? true);
    final arabic = Localizations.localeOf(context).languageCode == 'ar';
    final (geofence, geofenceAt) = _geofence(dashboard);
    final geofenceText = switch (geofence) {
      GeofenceStatus.inside => l.geofenceInside(formatTime(locale, geofenceAt)),
      GeofenceStatus.outside => l.geofenceOutside(
        formatTime(locale, geofenceAt),
      ),
      GeofenceStatus.unknown => l.geofenceUnknown,
    };
    final branch = today?.branchName ?? dashboard.branchName;
    final stageText = switch (_stage) {
      ClockStage.locating => l.stageLocating,
      ClockStage.verifying => l.stageVerifying,
      ClockStage.sending => l.stageSending,
      null => null,
    };

    return ListView(
      padding: pagePadding(context, top: Gap.s, bottom: Gap.xxl + Gap.s),
      children: [
        FadeSlideIn(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                l.hello(dashboard.displayName(arabic: arabic)),
                style: theme.textTheme.headlineSmall?.copyWith(
                  fontWeight: FontWeight.w800,
                ),
              ),
              if (dashboard.jobTitle != null)
                Text(
                  dashboard.jobTitle!,
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: scheme.onSurfaceVariant,
                  ),
                ),
              if (branch != null)
                Padding(
                  padding: const EdgeInsets.only(top: Gap.s),
                  child: Pill(
                    key: const Key('home.branch'),
                    icon: Icons.place_outlined,
                    label: branch,
                    color: scheme.onSurface,
                    background: scheme.onSurface.withValues(alpha: 0.06),
                  ),
                ),
            ],
          ),
        ),
        if (data.missions?.onMissionToday ?? false) ...[
          const SizedBox(height: Gap.l),
          FadeSlideIn(
            index: 1,
            child: MissionTodayBanner(mission: data.missions!.missionToday),
          ),
        ],
        const SizedBox(height: Gap.l),
        FadeSlideIn(
          index: 1,
          child: SurfaceCard(
            padding: const EdgeInsets.all(Gap.m + 2),
            margin: EdgeInsets.zero,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    SizedBox(
                      width: 128,
                      height: 128,
                      child: GeofenceMap(
                        status: geofence,
                        semanticLabel: '${l.geofenceMapLabel}. $geofenceText',
                      ),
                    ),
                    const SizedBox(width: Gap.m + 2),
                    Expanded(
                      child: _NowAndShift(
                        shiftText: today == null
                            ? l.noShiftToday
                            : l.shiftTime(
                                formatTime(locale, today.expectedStart),
                                formatTime(locale, today.expectedEnd),
                              ),
                        shiftName: today?.shiftName,
                        clockedIn: clockedIn,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: Gap.m),
                GeofencePill(status: geofence, label: geofenceText),
              ],
            ),
          ),
        ),
        const SizedBox(height: Gap.xl),
        if (!canClock)
          ErrorBanner(message: l.mobileClockDisabledBanner)
        else
          FadeSlideIn(
            index: 2,
            child: ClockActionButton(
              clockedIn: clockedIn,
              busy: _stage != null,
              label: clockedIn ? l.clockOut : l.clockIn,
              onPressed: () =>
                  _clock(clockedIn ? PunchType.clockOut : PunchType.clockIn),
            ),
          ),
        AnimatedSize(
          duration: AppMotion.reduced(context)
              ? Duration.zero
              : AppMotion.standard,
          curve: AppMotion.standardCurve,
          child: stageText == null
              ? const SizedBox(width: double.infinity)
              : Padding(
                  padding: const EdgeInsets.only(top: Gap.m),
                  child: Semantics(
                    liveRegion: true,
                    child: Text(
                      stageText,
                      textAlign: TextAlign.center,
                      style: theme.textTheme.titleSmall?.copyWith(
                        color: scheme.primary,
                      ),
                    ),
                  ),
                ),
        ),
        const SizedBox(height: Gap.l),
        _StatusRow(
          clockedIn: clockedIn,
          lastPunch: dashboard.lastPunch,
          locale: locale,
        ),
        const SizedBox(height: Gap.xl),
        SectionHeader(l.upcomingShifts, icon: Icons.event_available_outlined),
        if (data.upcoming.isEmpty)
          EmptyState(
            icon: Icons.event_busy_outlined,
            message: l.noUpcomingShifts,
            compact: true,
          )
        else
          for (final (index, day) in data.upcoming.indexed)
            FadeSlideIn(
              index: index + 3,
              child: SurfaceCard(
                padding: const EdgeInsets.symmetric(
                  horizontal: Gap.m,
                  vertical: Gap.m,
                ),
                margin: const EdgeInsets.only(bottom: Gap.s + 2),
                child: Row(
                  children: [
                    _DateBadge(date: day.date, locale: locale),
                    const SizedBox(width: Gap.m),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            formatDate(locale, day.date),
                            style: theme.textTheme.titleSmall,
                          ),
                          const SizedBox(height: 2),
                          Text(
                            _scheduleLine(l, locale, day),
                            style: theme.textTheme.bodyMedium?.copyWith(
                              color: scheme.onSurfaceVariant,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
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

/// Soft blue glow behind the top of the home screen (the web's aurora).
class _HeroGlow extends StatelessWidget {
  const _HeroGlow();

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    return DecoratedBox(
      decoration: BoxDecoration(
        gradient: RadialGradient(
          center: const AlignmentDirectional(
            -0.7,
            -1.1,
          ).resolve(Directionality.of(context)),
          radius: 1.1,
          colors: [
            BrandColors.glowBlue.withValues(alpha: dark ? 0.22 : 0.13),
            BrandColors.glowCyan.withValues(alpha: dark ? 0.08 : 0.05),
            BrandColors.glowCyan.withValues(alpha: 0),
          ],
          stops: const [0, 0.5, 1],
        ),
      ),
    );
  }
}

/// "Now 9:41", today's shift and a live dot, beside the map.
class _NowAndShift extends StatelessWidget {
  const _NowAndShift({
    required this.shiftText,
    required this.shiftName,
    required this.clockedIn,
  });

  final String shiftText;
  final String? shiftName;
  final bool clockedIn;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final brand = BrandTheme.of(context);
    final muted = theme.textTheme.labelMedium?.copyWith(
      color: scheme.onSurfaceVariant,
    );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Expanded(child: Text(l.nowLabel, style: muted)),
            // A live green dot while clocked in, as on the web mockup.
            AnimatedOpacity(
              opacity: clockedIn ? 1 : 0,
              duration: AppMotion.reduced(context)
                  ? Duration.zero
                  : AppMotion.standard,
              child: Container(
                width: 10,
                height: 10,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: brand.success,
                  boxShadow: [
                    BoxShadow(
                      color: brand.success.withValues(alpha: 0.5),
                      blurRadius: 8,
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
        LiveClock(
          style: theme.textTheme.displaySmall?.copyWith(
            fontWeight: FontWeight.w800,
            height: 1.1,
          ),
        ),
        const SizedBox(height: Gap.s),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(
              padding: const EdgeInsets.only(top: 2),
              child: Icon(Icons.schedule, size: 16, color: scheme.primary),
            ),
            const SizedBox(width: 6),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(l.todayShift, style: muted),
                  Text(shiftText, style: theme.textTheme.titleSmall),
                  if (shiftName != null)
                    Text(
                      shiftName!,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: scheme.onSurfaceVariant,
                      ),
                    ),
                ],
              ),
            ),
          ],
        ),
      ],
    );
  }
}

/// Day number over the short weekday, for the upcoming shifts list.
class _DateBadge extends StatelessWidget {
  const _DateBadge({required this.date, required this.locale});

  final DateTime? date;
  final String locale;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final value = date;
    return ExcludeSemantics(
      child: Container(
        width: 52,
        padding: const EdgeInsets.symmetric(vertical: 6),
        decoration: BoxDecoration(
          color: scheme.primaryContainer,
          borderRadius: BorderRadius.circular(Radii.m),
        ),
        child: Column(
          children: [
            Text(
              value == null ? '—' : DateFormat.d(locale).format(value),
              style: theme.textTheme.titleLarge?.copyWith(
                color: scheme.onPrimaryContainer,
                fontWeight: FontWeight.w800,
                height: 1.1,
              ),
            ),
            if (value != null)
              Text(
                DateFormat.E(locale).format(value),
                style: theme.textTheme.labelSmall?.copyWith(
                  color: scheme.onPrimaryContainer,
                ),
              ),
          ],
        ),
      ),
    );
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
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final brand = BrandTheme.of(context);
    final color = clockedIn ? brand.success : scheme.onSurfaceVariant;
    return AnimatedSwitcher(
      duration: AppMotion.reduced(context) ? Duration.zero : AppMotion.standard,
      child: Row(
        key: ValueKey(clockedIn),
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(
            clockedIn ? Icons.check_circle : Icons.radio_button_unchecked,
            color: color,
          ),
          const SizedBox(width: Gap.s),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  clockedIn ? l.statusClockedIn : l.statusClockedOut,
                  style: theme.textTheme.titleSmall,
                ),
                if (lastPunch != null)
                  Text(
                    '${l.lastPunchAt(formatTime(locale, lastPunch!.timestamp))}'
                    ' · ${punchStatusLabel(l, lastPunch!.status)}',
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: scheme.onSurfaceVariant,
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Bottom sheet with the server's verdict on a punch. Completes with true
/// when the employee chose to request a mission from it.
Future<bool> showClockResult(BuildContext context, ClockResult result) async {
  final l = AppLocalizations.of(context);
  final locale = Localizations.localeOf(context).toLanguageTag();
  final brand = BrandTheme.of(context);
  final (title, icon, color) = switch (result.status) {
    PunchStatus.accepted => (
      l.resultAcceptedTitle,
      Icons.check_circle,
      brand.success,
    ),
    PunchStatus.rejected => (
      l.resultRejectedTitle,
      Icons.cancel,
      Theme.of(context).colorScheme.error,
    ),
    _ => (l.resultReviewTitle, Icons.hourglass_top, brand.warning),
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
    builder: (context) {
      final theme = Theme.of(context);
      final scheme = theme.colorScheme;
      final facts = <(IconData, String, Key?)>[
        if (result.insideGeofence == false)
          (Icons.wrong_location_outlined, l.resultOutsideGeofence, null),
        if (result.distanceMeters != null && result.distanceMeters! > 0)
          (
            Icons.social_distance_outlined,
            l.resultDistance(result.distanceMeters!.round()),
            null,
          ),
        for (final note in notes)
          (Icons.info_outline, note, const Key('clock.result.note')),
      ];
      return SafeArea(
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
                Center(
                  child: _VerdictBadge(icon: icon, color: color),
                ),
                const SizedBox(height: Gap.l),
                Text(
                  title,
                  textAlign: TextAlign.center,
                  style: theme.textTheme.headlineSmall,
                ),
                const SizedBox(height: Gap.xs),
                Text(
                  result.type == PunchType.clockOut
                      ? l.resultClockOut(time)
                      : l.resultClockIn(time),
                  textAlign: TextAlign.center,
                  style: theme.textTheme.bodyLarge?.copyWith(
                    color: scheme.onSurfaceVariant,
                  ),
                ),
                if (facts.isNotEmpty) ...[
                  const SizedBox(height: Gap.l),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: Gap.m + 2,
                      vertical: Gap.s,
                    ),
                    decoration: BoxDecoration(
                      color: scheme.surfaceContainer,
                      borderRadius: BorderRadius.circular(Radii.m),
                    ),
                    child: Column(
                      children: [
                        for (final (factIcon, text, key) in facts)
                          Padding(
                            padding: const EdgeInsets.symmetric(vertical: 6),
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Icon(
                                  factIcon,
                                  size: 20,
                                  color: scheme.onSurfaceVariant,
                                ),
                                const SizedBox(width: Gap.m),
                                Expanded(child: Text(text, key: key)),
                              ],
                            ),
                          ),
                      ],
                    ),
                  ),
                ],
                if (result.suggestsMission) ...[
                  const SizedBox(height: Gap.l),
                  _OutsideWorkAreaPrompt(
                    onRequest: () => Navigator.of(context).pop(true),
                  ),
                ],
                if (reasons.isNotEmpty) ...[
                  const SizedBox(height: Gap.l),
                  Container(
                    padding: const EdgeInsets.all(Gap.m + 2),
                    decoration: BoxDecoration(
                      color: brand.warningContainer,
                      borderRadius: BorderRadius.circular(Radii.m),
                    ),
                    child: DefaultTextStyle.merge(
                      style: TextStyle(color: brand.onWarningContainer),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            l.resultReasons,
                            style: theme.textTheme.titleSmall?.copyWith(
                              color: brand.onWarningContainer,
                            ),
                          ),
                          for (final reason in reasons)
                            Padding(
                              padding: const EdgeInsets.only(top: Gap.xs),
                              child: Text('• $reason'),
                            ),
                        ],
                      ),
                    ),
                  ),
                ],
                const SizedBox(height: Gap.xl),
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
      );
    },
  );
  return choice ?? false;
}

/// The verdict icon in a tinted, glowing disc that pops in once.
class _VerdictBadge extends StatelessWidget {
  const _VerdictBadge({required this.icon, required this.color});

  final IconData icon;
  final Color color;

  @override
  Widget build(BuildContext context) {
    final badge = Container(
      width: 88,
      height: 88,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: color.withValues(alpha: 0.12),
        border: Border.all(color: color.withValues(alpha: 0.3), width: 1.5),
        boxShadow: [
          BoxShadow(
            color: color.withValues(alpha: 0.3),
            blurRadius: 28,
            spreadRadius: -4,
          ),
        ],
      ),
      child: Icon(icon, size: 52, color: color),
    );
    if (AppMotion.reduced(context)) return badge;
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0.6, end: 1),
      duration: AppMotion.emphasized,
      curve: AppMotion.pop,
      builder: (context, scale, child) =>
          Transform.scale(scale: scale, child: child),
      child: badge,
    );
  }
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
        borderRadius: BorderRadius.circular(Radii.l),
        border: Border.all(color: scheme.primary.withValues(alpha: 0.18)),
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
