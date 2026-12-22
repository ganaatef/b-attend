import 'dart:async';

import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import 'month_tracker.dart';
import '../api/models.dart';
import '../clock/clock_service.dart';
import '../clock/location_service.dart';
import '../api/api_client.dart';
import 'app_scope.dart';
import 'forgot_clock_out.dart';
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

  /// The last load had no internet: the home shows the last saved screen.
  bool _offlineMode = false;

  /// Punches made with no internet that are still on the phone.
  int _queued = 0;
  Timer? _syncTimer;

  @override
  void dispose() {
    _syncTimer?.cancel();
    super.dispose();
  }

  /// While punches wait on the phone, try to send them every minute.
  void _scheduleSync() {
    _syncTimer?.cancel();
    if (_queued == 0 && !_offlineMode) return;
    _syncTimer = Timer(const Duration(minutes: 1), () {
      if (mounted && _stage == null) unawaited(_refresh());
    });
  }

  /// Sends waiting offline punches and tells the employee what happened.
  Future<void> _syncQueued() async {
    final scope = AppScope.of(context);
    final queue = scope.clock.offline;
    if (queue == null) return;
    final l = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    final localeTag = Localizations.localeOf(context).toLanguageTag();
    try {
      final result = await queue.sync(scope.api);
      if (result.sent > 0) {
        messenger.showSnackBar(
          SnackBar(content: Text(l.offlineSynced(result.sent))),
        );
      }
      for (final rejected in result.rejected) {
        messenger.showSnackBar(
          SnackBar(
            duration: const Duration(seconds: 8),
            content: Text(
              l.offlineRejected(
                formatTime(localeTag, rejected.punch.capturedAt.toLocal()),
                errorMessage(l, ApiException(rejected.code)),
              ),
            ),
          ),
        );
      }
    } on Object {
      // Tried again on the next load.
    }
    final left = (await queue.pending()).length;
    if (mounted) setState(() => _queued = left);
  }

  /// The dashboard, or the last one saved on the phone when there is no
  /// internet (with the next action moved on by punches still waiting).
  Future<(Dashboard, bool)> _dashboard() async {
    final scope = AppScope.of(context);
    final store = scope.clock.offline?.store;
    try {
      final json = await scope.api.dashboardJson();
      if (store != null) unawaited(store.saveDashboard(json));
      return (Dashboard.fromJson(json), false);
    } on ApiException catch (error) {
      if (!error.isNetworkError || store == null) rethrow;
      final saved = await store.loadDashboard();
      if (saved == null) rethrow;
      final queued = await scope.clock.offline!.pending();
      final json = Map<String, dynamic>.from(saved);
      if (queued.isNotEmpty) {
        json['nextAction'] = queued.last.type == PunchType.clockIn
            ? PunchType.clockOut
            : PunchType.clockIn;
      }
      return (Dashboard.fromJson(json), true);
    }
  }

  /// The company's today from the last missions answer.
  DateTime? _missionsToday;

  /// The server's answer to this session's last punch, if any.
  ClockResult? _lastResult;

  /// Where the phone is against the branch areas the employee may clock in.
  _ZoneState _zone = _ZoneState.checking;
  ({String name, int meters, int radius})? _nearest;
  Object? _zoneError;
  int _zoneRun = 0;

  /// Locates the phone and checks it against the allowed branch areas. The
  /// clock button is shown only inside one; the server still checks the punch.
  Future<void> _checkZone(List<ClockZone> zones) async {
    final run = ++_zoneRun;
    if (zones.isEmpty) {
      if (mounted) setState(() => _zone = _ZoneState.inside);
      return;
    }
    if (mounted) {
      setState(() {
        _zone = _ZoneState.checking;
        _zoneError = null;
      });
    }
    try {
      final fix = await AppScope.of(context).clock.location.currentFix();
      if (!mounted || run != _zoneRun) return;
      ClockZone? nearest;
      var nearestMeters = double.infinity;
      var inside = false;
      for (final zone in zones) {
        final meters = zone
            .distanceTo(fix.latitude, fix.longitude)
            .roundToDouble();
        if (meters <= zone.radiusMeters) inside = true;
        if (meters < nearestMeters) {
          nearestMeters = meters;
          nearest = zone;
        }
      }
      setState(() {
        _zone = inside ? _ZoneState.inside : _ZoneState.outside;
        _nearest = nearest == null
            ? null
            : (
                name: nearest.name,
                meters: nearestMeters.round(),
                radius: nearest.radiusMeters.round(),
              );
      });
    } on Object catch (error) {
      if (!mounted || run != _zoneRun) return;
      setState(() {
        _zone = _ZoneState.failed;
        _zoneError = error;
      });
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= _load();
  }

  /// Bumped on every reload so "follow your month" refetches too.
  int _loads = 0;

  /// A recent day with a clock-in and no clock-out (null when none).
  MissingClockOut? _missingOut;

  Future<void> _checkMissingOut() async {
    try {
      final day = await loadMissingClockOut(context);
      if (mounted) setState(() => _missingOut = day);
    } on Object {
      // Optional hint; the home screen works without it.
    }
  }

  Future<void> _askForgotOut(MissingClockOut day) async {
    final sent = await showForgotClockOutSheet(context, day);
    if (!sent || !mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(AppLocalizations.of(context).forgotOutSent)),
    );
    await _checkMissingOut();
  }

  Future<HomeData> _load() async {
    _loads++;
    final api = AppScope.of(context).api;
    await _syncQueued();
    if (!mounted) throw StateError('disposed');
    final results = await Future.wait<Object?>([
      _dashboard(),
      api.schedule().then<List<ScheduleDay>>(
        (value) => value,
        onError: (Object error) {
          if (error is ApiException && error.isNetworkError) {
            return const <ScheduleDay>[];
          }
          throw error;
        },
      ),
      api.missions().then<MissionsOverview?>(
        (value) => value,
        onError: (Object _) => null,
      ),
    ]);
    final (dashboard, offline) = results[0] as (Dashboard, bool);
    final schedule = results[1] as List<ScheduleDay>;
    final missions = results[2] as MissionsOverview?;
    if (mounted) setState(() => _offlineMode = offline);
    _scheduleSync();
    final today = DateUtils.dateOnly(DateTime.now());
    final upcoming = schedule
        .where((day) => day.date != null && day.date!.isAfter(today))
        .take(7)
        .toList();
    _missionsToday = missions?.today;
    unawaited(_checkZone(dashboard.clockZones));
    if (!offline) unawaited(_checkMissingOut());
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
    } on ClockQueuedOffline catch (queued) {
      if (!mounted) return;
      final left = (await scope.clock.offline?.pending())?.length ?? 1;
      if (!mounted) return;
      setState(() {
        _stage = null;
        _queued = left;
        _offlineMode = true;
      });
      _scheduleSync();
      await showDialog<void>(
        context: context,
        builder: (context) => AlertDialog(
          key: const Key('clock.offlineDialog'),
          icon: const Icon(Icons.cloud_off, size: 40),
          title: Text(l.offlineSavedTitle),
          content: Text(
            l.offlineSavedBody(
              formatTime(
                Localizations.localeOf(context).toLanguageTag(),
                queued.punch.capturedAt,
              ),
            ),
          ),
          actions: [
            FilledButton(
              onPressed: () => Navigator.of(context).pop(),
              child: Text(l.ok),
            ),
          ],
        ),
      );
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

  PunchSummary? _latestPunch(Dashboard dashboard) {
    final server = dashboard.lastPunch;
    final local = _lastResult;
    final timestamp = local?.timestamp;
    if (local == null || timestamp == null) return server;
    final serverTime = server?.timestamp;
    // At the same timestamp the server has the latest review verdict.
    if (serverTime != null && !timestamp.isAfter(serverTime)) return server;
    return PunchSummary(
      type: local.type,
      status: local.status,
      timestamp: timestamp,
    );
  }

  Widget _content(BuildContext context, HomeData data) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final locale = Localizations.localeOf(context).toLanguageTag();
    final dashboard = data.dashboard;
    final today = dashboard.todaySchedule;
    // A pending clock-in may still make the server ask for a clock-out.
    // Keep the next action, but never use it as proof of attendance.
    final nextIsClockOut = dashboard.nextAction == PunchType.clockOut;
    final latest = _latestPunch(dashboard);
    final confirmed = latest?.status == PunchStatus.accepted
        ? latest
        : dashboard.recentPunches
              .where((p) => p.status == PunchStatus.accepted)
              .firstOrNull;
    final attempt = latest != null && latest.status != PunchStatus.accepted
        ? latest
        : null;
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
      padding: pagePadding(context, top: Gap.m, bottom: Gap.xxl + Gap.s),
      children: [
        const FaceCheckNotice(),
        if (_offlineMode || _queued > 0) ...[
          _OfflineBanner(offline: _offlineMode, queued: _queued),
          const SizedBox(height: Gap.m),
        ],
        FadeSlideIn(
          child: _InkPanel(
            key: const Key('home.today'),
            greeting: l.hello(dashboard.displayName(arabic: arabic)),
            subtitle: dashboard.jobTitle,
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
                        branchName: branch,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: Gap.m),
                GeofencePill(status: geofence, label: geofenceText),
                const SizedBox(height: Gap.m),
                if (_missingOut != null &&
                    (!nextIsClockOut || _missingOut!.pending)) ...[
                  MissingClockOutBanner(
                    day: _missingOut!,
                    onRequest: () => _askForgotOut(_missingOut!),
                  ),
                  const SizedBox(height: Gap.m),
                ],
                if (!canClock)
                  ErrorBanner(message: l.mobileClockDisabledBanner)
                else if (dashboard.clockZones.isNotEmpty &&
                    _zone != _ZoneState.inside &&
                    _stage == null)
                  _ZoneGate(
                    state: _zone,
                    nearest: _nearest,
                    error: _zoneError,
                    onRecheck: () => _checkZone(dashboard.clockZones),
                    // On the clock but away from the branch: they may have
                    // left without clocking out.
                    onForgotOut:
                        nextIsClockOut &&
                            _missingOut != null &&
                            !_missingOut!.pending
                        ? () => _askForgotOut(_missingOut!)
                        : null,
                  )
                else
                  ClockActionButton(
                    clockedIn: nextIsClockOut,
                    busy: _stage != null,
                    label: nextIsClockOut ? l.clockOut : l.clockIn,
                    onPressed: () => _clock(
                      nextIsClockOut ? PunchType.clockOut : PunchType.clockIn,
                    ),
                  ),
              ],
            ),
          ),
        ),
        const SizedBox(height: Gap.m),
        if (data.missions?.onMissionToday ?? false) ...[
          FadeSlideIn(
            index: 1,
            child: MissionTodayBanner(mission: data.missions!.missionToday),
          ),
          const SizedBox(height: Gap.m),
        ],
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
        _AttendanceEvidence(
          confirmed: confirmed,
          attempt: attempt,
          locale: locale,
        ),
        const SizedBox(height: Gap.xl),
        MonthTrackerCard(key: ValueKey('home.month.$_loads')),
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
/// The clock panel: greeting, time, shift and the punch button on navy.
class _InkPanel extends StatelessWidget {
  const _InkPanel({
    super.key,
    required this.greeting,
    required this.subtitle,
    required this.child,
  });

  // Everything inside reads its colours from the dark theme.
  static final _theme = buildAppTheme(Brightness.dark);

  final String greeting;
  final String? subtitle;
  final Widget child;

  @override
  Widget build(BuildContext context) => Theme(
    data: _theme,
    child: Builder(
      builder: (context) {
        final text = Theme.of(context).textTheme;
        return Container(
          padding: const EdgeInsets.all(Gap.l),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(Radii.xl),
            gradient: const LinearGradient(
              begin: AlignmentDirectional.topStart,
              end: AlignmentDirectional.bottomEnd,
              colors: [Color(0xFF12336B), BrandColors.navy, BrandColors.ink2],
            ),
            boxShadow: BrandTheme.light.liftShadow,
          ),
          child: DefaultTextStyle.merge(
            style: TextStyle(color: Theme.of(context).colorScheme.onSurface),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(greeting, style: text.titleLarge),
                if (subtitle != null)
                  Text(
                    subtitle!,
                    style: text.bodySmall?.copyWith(
                      color: Theme.of(context).colorScheme.onSurfaceVariant,
                    ),
                  ),
                const SizedBox(height: Gap.l),
                child,
              ],
            ),
          ),
        );
      },
    ),
  );
}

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

/// Current time, shift, and branch beside the map.
class _NowAndShift extends StatelessWidget {
  const _NowAndShift({
    required this.shiftText,
    required this.shiftName,
    required this.branchName,
  });

  final String shiftText;
  final String? shiftName;
  final String? branchName;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final muted = theme.textTheme.labelMedium?.copyWith(
      color: scheme.onSurfaceVariant,
    );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(l.nowLabel, style: muted),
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
                  if (branchName != null)
                    Text(
                      branchName!,
                      key: const Key('home.branch'),
                      style: muted,
                    ),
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

class _AttendanceEvidence extends StatelessWidget {
  const _AttendanceEvidence({
    required this.confirmed,
    required this.attempt,
    required this.locale,
  });

  final PunchSummary? confirmed;
  final PunchSummary? attempt;
  final String locale;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final brand = BrandTheme.of(context);
    final scheme = Theme.of(context).colorScheme;
    String entry(PunchSummary punch, {bool isAttempt = false}) {
      final time = formatTime(locale, punch.timestamp);
      final detail = isAttempt
          ? time
          : switch (punch.type) {
              PunchType.clockIn => l.resultClockIn(time),
              PunchType.clockOut => l.resultClockOut(time),
              _ => l.lastPunchAt(time),
            };
      final at = punch.timestamp;
      return at == null ? detail : '${formatDate(locale, at)} · $detail';
    }

    final accepted = confirmed;
    final recentAttempt = attempt;
    final String? attemptTitle = switch (recentAttempt?.status) {
      null => null,
      PunchStatus.rejected => l.homeAttemptRejected,
      PunchStatus.needsApproval => l.homeAttemptReview,
      _ => l.homeAttemptUnconfirmed,
    };
    final rejected = recentAttempt?.status == PunchStatus.rejected;
    return Column(
      children: [
        ListTile(
          key: const Key('home.confirmed'),
          contentPadding: EdgeInsets.zero,
          leading: Icon(
            accepted == null ? Icons.info_outline : Icons.check_circle,
            color: accepted == null ? scheme.onSurfaceVariant : brand.success,
          ),
          title: Text(
            accepted == null ? l.homeNoConfirmedPunch : l.homeConfirmedPunch,
          ),
          subtitle: accepted == null ? null : Text(entry(accepted)),
        ),
        if (recentAttempt != null && attemptTitle != null)
          ListTile(
            key: const Key('home.attempt'),
            contentPadding: EdgeInsets.zero,
            leading: Icon(
              rejected ? Icons.cancel_outlined : Icons.hourglass_top,
              color: rejected ? scheme.error : brand.warning,
            ),
            title: Text(attemptTitle),
            subtitle: Text(entry(recentAttempt, isAttempt: true)),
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
    PunchStatus.needsApproval => (
      l.resultReviewTitle,
      Icons.hourglass_top,
      brand.warning,
    ),
    _ => (l.homeAttemptUnconfirmed, Icons.info_outline, brand.warning),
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

/// Warns the employee when their company requires a face check on clock-in,
/// which this version of the app cannot perform yet. Hidden otherwise, and
/// hidden when the server cannot say (no provider configured).
class FaceCheckNotice extends StatefulWidget {
  const FaceCheckNotice({super.key});

  @override
  State<FaceCheckNotice> createState() => _FaceCheckNoticeState();
}

class _FaceCheckNoticeState extends State<FaceCheckNotice> {
  Future<BiometricStatus>? _future;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= AppScope.of(context).api.biometricStatus();
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return FutureBuilder<BiometricStatus>(
      future: _future,
      builder: (context, snapshot) {
        if (!(snapshot.data?.required ?? false)) return const SizedBox.shrink();
        final theme = Theme.of(context);
        const amber = Color(0xFFB45309);
        return Padding(
          padding: const EdgeInsets.only(bottom: Gap.m),
          child: Container(
            key: const Key('home.faceCheckNotice'),
            padding: const EdgeInsets.all(Gap.m + 2),
            decoration: BoxDecoration(
              color: amber.withValues(alpha: 0.08),
              borderRadius: BorderRadius.circular(Radii.m),
              border: Border.all(color: amber.withValues(alpha: 0.35)),
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Icon(Icons.face_retouching_natural, color: amber),
                const SizedBox(width: Gap.m),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        l.faceCheckRequiredTitle,
                        style: theme.textTheme.titleSmall?.copyWith(
                          color: amber,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        l.faceCheckRequiredBody,
                        style: theme.textTheme.bodyMedium,
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}

enum _ZoneState { checking, inside, outside, failed }

/// Shown in place of the clock button while the phone is not inside an
/// allowed branch area (or its location is not known yet).
class _ZoneGate extends StatelessWidget {
  const _ZoneGate({
    required this.state,
    required this.nearest,
    required this.error,
    required this.onRecheck,
    this.onForgotOut,
  });

  final VoidCallback? onForgotOut;
  final _ZoneState state;
  final ({String name, int meters, int radius})? nearest;
  final Object? error;
  final VoidCallback onRecheck;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    if (state == _ZoneState.checking) {
      return Container(
        key: const Key('home.zoneChecking'),
        padding: const EdgeInsets.all(Gap.l),
        decoration: BoxDecoration(
          color: scheme.surfaceContainerHighest,
          borderRadius: BorderRadius.circular(24),
        ),
        child: Row(
          children: [
            const SizedBox(
              width: 22,
              height: 22,
              child: CircularProgressIndicator(strokeWidth: 2.5),
            ),
            const SizedBox(width: Gap.m),
            Expanded(
              child: Text(l.zoneChecking, style: theme.textTheme.titleSmall),
            ),
          ],
        ),
      );
    }
    final outside = state == _ZoneState.outside;
    final near = nearest;
    return Container(
      key: Key(outside ? 'home.zoneOutside' : 'home.zoneFailed'),
      padding: const EdgeInsets.all(Gap.l),
      decoration: BoxDecoration(
        color: scheme.errorContainer.withValues(alpha: 0.5),
        borderRadius: BorderRadius.circular(24),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Icon(
                outside
                    ? Icons.wrong_location_outlined
                    : Icons.location_disabled,
                color: scheme.error,
              ),
              const SizedBox(width: Gap.s),
              Expanded(
                child: Text(
                  outside ? l.zoneOutsideTitle : l.zoneUnknown,
                  style: theme.textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: Gap.s),
          if (outside && near != null) ...[
            Text(l.zoneOutsideBody(near.name)),
            Text(
              l.zoneDistance(near.meters, near.radius),
              style: TextStyle(color: scheme.onSurfaceVariant),
            ),
          ] else if (error != null)
            Text(errorMessage(l, error!)),
          const SizedBox(height: Gap.m),
          OutlinedButton.icon(
            key: const Key('home.zoneRecheck'),
            onPressed: onRecheck,
            icon: const Icon(Icons.my_location),
            label: Text(l.zoneRecheck),
          ),
          if (onForgotOut != null) ...[
            const SizedBox(height: Gap.s),
            TextButton.icon(
              key: const Key('home.forgotOutFromGate'),
              onPressed: onForgotOut,
              icon: const Icon(Icons.edit_calendar_outlined),
              label: Text(l.forgotOutFromGate),
            ),
          ],
        ],
      ),
    );
  }
}

/// No internet, and/or punches waiting on the phone to be sent.
class _OfflineBanner extends StatelessWidget {
  const _OfflineBanner({required this.offline, required this.queued});
  final bool offline;
  final int queued;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    return Container(
      key: const Key('home.offlineBanner'),
      padding: const EdgeInsets.all(Gap.m),
      decoration: BoxDecoration(
        color: const Color(0xFFFFF7E6),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: const Color(0xFFF5C26B)),
      ),
      child: Row(
        children: [
          const Icon(Icons.cloud_off, color: Color(0xFFB7791F)),
          const SizedBox(width: Gap.m),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (offline)
                  Text(
                    l.offlineBannerTitle,
                    style: theme.textTheme.titleSmall?.copyWith(
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                Text(
                  queued > 0 ? l.offlineQueued(queued) : l.offlineBannerBody,
                  style: theme.textTheme.bodySmall,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
