import 'dart:async';
import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import 'month_tracker.dart';
import '../api/models.dart';
import '../clock/clock_service.dart';
import '../clock/location_service.dart';
import '../reminders/reminders.dart';
import '../api/api_client.dart';
import '../api/battend_api.dart';
import '../api/saved_answers.dart';
import 'app_scope.dart';
import 'checklists.dart';
import 'forgot_clock_out.dart';
import 'clock_widgets.dart';
import 'fx.dart';
import 'messages.dart';
import 'missions_screen.dart';
import 'tasks_screen.dart';
import 'theme.dart';
import 'widgets.dart';

class HomeData {
  const HomeData(
    this.dashboard,
    this.upcoming, [
    this.missions,
    this.tasks = const [],
    this.checklists = const [],
    this.scheduleKnown = true,
  ]);
  final Dashboard dashboard;
  final List<ScheduleDay> upcoming;

  /// Null when the missions could not be loaded; the home screen works
  /// without them.
  final MissionsOverview? missions;

  /// My open tasks, empty when they could not be loaded.
  final List<Map<String, dynamic>> tasks;

  /// Today's work checklists, ticked right here.
  final List<Map<String, dynamic>> checklists;

  // False when the schedule has not been loaded or could not be fetched.
  final bool scheduleKnown;
}

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> with WidgetsBindingObserver {
  Future<HomeData>? _future;
  HomeData? _details;
  bool _detailsLoading = false;
  int _freshCore = 0;

  /// A punch is being sent.
  bool _busy = false;

  /// The last load had no internet: the home shows the last saved screen.
  bool _offlineMode = false;

  /// Punches made with no internet that are still on the phone.
  int _queued = 0;
  Timer? _syncTimer;

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _zoneTimer?.cancel();
    _syncTimer?.cancel();
    super.dispose();
  }

  /// While punches wait on the phone, try to send them every minute.
  void _scheduleSync() {
    _syncTimer?.cancel();
    if (_queued == 0 && !_offlineMode) return;
    _syncTimer = Timer(const Duration(minutes: 1), () {
      if (mounted && !_busy) unawaited(_refresh());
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
      if (savedAnswersOnly) return (await _withQueued(json), false);
      if (store != null) unawaited(store.saveDashboard(json));
      return (Dashboard.fromJson(json), false);
    } on ApiException catch (error) {
      if (!error.isNetworkError || store == null) rethrow;
      final saved = await store.loadDashboard();
      if (saved == null) rethrow;
      return (await _withQueued(saved), true);
    }
  }

  /// A saved dashboard, moved on by the punches still waiting on the phone.
  Future<Dashboard> _withQueued(Map<String, dynamic> saved) async {
    final queued = await AppScope.of(context).clock.offline?.pending() ?? [];
    return Dashboard.fromJson({
      ...saved,
      if (queued.isNotEmpty)
        'nextAction': queued.last.type == PunchType.clockIn
            ? PunchType.clockOut
            : PunchType.clockIn,
    });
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

  /// The areas being checked, and the last location taken for them.
  List<ClockZone> _zones = const [];
  LocationFix? _fix;
  DateTime? _fixAt;
  Timer? _zoneTimer;
  bool _locating = false;

  /// How long a location taken on this screen can be used for a punch.
  static const _fixLife = Duration(minutes: 2);
  static const _zoneTimeout = Duration(seconds: 18);

  static ClockZone? _zoneAt(List<ClockZone> zones, LocationFix fix) => zones
      .where(
        (zone) =>
            zone.distanceTo(fix.latitude, fix.longitude).roundToDouble() <=
            zone.radiusMeters,
      )
      .firstOrNull;

  /// Clearly in one of the areas: no need to wait for a finer fix.
  static bool _clearlyInside(List<ClockZone> zones, LocationFix fix) =>
      !fix.isMocked &&
      fix.accuracyMeters <= 100 &&
      (zones.isEmpty || _zoneAt(zones, fix) != null);

  /// The location the clock button was shown for, while it is recent.
  LocationFix? get _knownFix {
    final at = _fixAt;
    if (_zones.isEmpty || _zone != _ZoneState.inside || at == null) return null;
    return DateTime.now().difference(at) <= _fixLife ? _fix : null;
  }

  void _place(LocationFix fix) {
    ClockZone? nearest;
    var nearestMeters = double.infinity;
    for (final zone in _zones) {
      final meters = zone.distanceTo(fix.latitude, fix.longitude);
      if (meters < nearestMeters) {
        nearestMeters = meters;
        nearest = zone;
      }
    }
    setState(() {
      _fix = fix;
      _fixAt = DateTime.now();
      _zoneError = null;
      _zone = _zoneAt(_zones, fix) != null
          ? _ZoneState.inside
          : _ZoneState.outside;
      _nearest = nearest == null
          ? null
          : (
              name: nearest.name,
              meters: nearestMeters.round(),
              radius: nearest.radiusMeters.round(),
            );
    });
  }

  /// Locates the phone and checks it against the allowed branch areas. The
  /// clock button is shown only inside one, and pressing it uses the location
  /// found here; the server still checks the punch.
  ///
  /// The button appears on the first fix inside an area. A [quiet] check
  /// leaves the screen as it is until it knows better.
  Future<void> _checkZone(List<ClockZone> zones, {bool quiet = false}) async {
    _zones = zones;
    if (zones.isEmpty) {
      _zoneRun++;
      _locating = false;
      if (mounted) setState(() => _zone = _ZoneState.inside);
      return;
    }
    if (quiet) {
      // The location of a moment ago answers for new areas too.
      final fix = _fix;
      final at = _fixAt;
      if (fix != null &&
          at != null &&
          _zoneAt(zones, fix) != null &&
          DateTime.now().difference(at) < const Duration(seconds: 30)) {
        if (mounted) _place(fix);
        return;
      }
      if (_locating) return;
    }
    final run = ++_zoneRun;
    _locating = true;
    if (mounted) {
      setState(() {
        if (!quiet || _zone == _ZoneState.failed || _fix == null) {
          _zone = _ZoneState.checking;
        }
        _zoneError = null;
      });
    }
    var finished = false;
    try {
      final fix = await AppScope.of(context).clock.location
          .currentFix(
            onFix: (fix) {
              // Early and rough: enough to say inside, not to say outside.
              if (!finished &&
                  mounted &&
                  run == _zoneRun &&
                  _clearlyInside(_zones, fix)) {
                _place(fix);
              }
            },
            enough: (fix) => _clearlyInside(_zones, fix),
          )
          .timeout(
            _zoneTimeout,
            onTimeout: () =>
                throw const LocationException(LocationFailure.timeout),
          );
      if (!mounted || run != _zoneRun) return;
      if (fix.isMocked) throw const MockLocationException();
      _place(fix);
    } on Object catch (error) {
      if (!mounted || run != _zoneRun) return;
      // Already placed: one missed reading does not take the button away.
      if (_zone == _ZoneState.checking || error is MockLocationException) {
        setState(() {
          _zone = _ZoneState.failed;
          _zoneError = error;
          _fix = null;
          _fixAt = null;
        });
      }
    } finally {
      finished = true;
      if (run == _zoneRun) _locating = false;
    }
  }

  /// Keeps the location recent while the app is open, so the button always
  /// answers at once. Never the first to ask for the location permission.
  void _keepPlaced() {
    if (_zones.isEmpty || _busy) return;
    if (_zone == _ZoneState.inside || _zone == _ZoneState.outside) {
      unawaited(_checkZone(_zones, quiet: true));
    }
  }

  void _startZoneTimer() {
    _zoneTimer?.cancel();
    _zoneTimer = Timer.periodic(
      const Duration(seconds: 60),
      (_) => _keepPlaced(),
    );
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed) {
      _zoneTimer?.cancel();
      return;
    }
    _startZoneTimer();
    final at = _fixAt;
    final error = _zoneError;
    if (_zone == _ZoneState.inside &&
        at != null &&
        DateTime.now().difference(at) > const Duration(minutes: 10)) {
      // Away for a while: they may have left the branch.
      unawaited(_checkZone(_zones));
    } else if (_zone == _ZoneState.failed &&
        error is LocationException &&
        error.needsSettings) {
      // Back from the phone's settings.
      unawaited(_checkZone(_zones));
    } else {
      _keepPlaced();
    }
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _startZoneTimer();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= savedFirst(_load, () => _future, (fresh) {
      if (mounted) setState(() => _future = fresh);
    });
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
    // Saved answers give instant, read-only content. Fresh dashboard data
    // remains authoritative, and pending offline punches are synced first.
    final saved = savedAnswersOnly;
    final api = AppScope.of(context).api;
    final clock = AppScope.of(context).clock;
    final generation = saved ? _loads : ++_loads;
    if (!saved) {
      _details = null;
      _detailsLoading = true;
      await _syncQueued();
    }
    if (!mounted) throw StateError('disposed');
    final (dashboard, offline) = await _dashboard();
    if (!mounted) throw StateError('disposed');

    if (saved) {
      if (_freshCore != generation && _loads < 2 && _zones.isEmpty) {
        unawaited(_checkZone(dashboard.clockZones, quiet: true));
      }
      return _loadDetails(api, dashboard, offline);
    }

    // A slower background response cannot overwrite a newer refresh.
    if (generation != _loads) {
      return HomeData(dashboard, const [], null, const [], const [], false);
    }
    _freshCore = generation;
    setState(() => _offlineMode = offline);
    _scheduleSync();
    unawaited(_checkZone(dashboard.clockZones, quiet: true));
    if (!offline) {
      unawaited(_checkMissingOut());
      unawaited(clock.prepare());
      // Update the clock reminder immediately from the fresh dashboard,
      // without waiting for the independent schedule/tasks requests.
      unawaited(_remind(dashboard, null, generation));
    }

    // Only the punch dashboard controls initial rendering. Schedule, tasks
    // and missions finish independently without holding the clock button.
    unawaited(
      _loadDetails(api, dashboard, offline, generation: generation).then(
        (data) {
          if (!mounted || generation != _loads) return;
          setState(() {
            _details = data;
            _detailsLoading = false;
          });
        },
        onError: (Object _) {
          if (mounted && generation == _loads) {
            setState(() => _detailsLoading = false);
          }
        },
      ),
    );
    return HomeData(dashboard, const [], null, const [], const [], false);
  }

  Future<HomeData> _loadDetails(
    BAttendApi api,
    Dashboard dashboard,
    bool offline, {
    int? generation,
  }) async {
    var scheduleKnown = true;
    final results = await Future.wait<Object?>([
      api.schedule().then<List<ScheduleDay>>(
        (value) => value,
        onError: (Object _) {
          scheduleKnown = false;
          return const <ScheduleDay>[];
        },
      ),
      api.missions().then<MissionsOverview?>(
        (value) => value,
        onError: (Object _) => null,
      ),
      api.client
          .get('/api/mobile/tasks')
          .then<Map<String, dynamic>>(
            (value) => value,
            onError: (Object _) => <String, dynamic>{},
          ),
    ]);
    final schedule = results[0] as List<ScheduleDay>;
    final missions = results[1] as MissionsOverview?;
    List<Map<String, dynamic>> work(String key) =>
        ((results[2]! as Map<String, dynamic>)[key] as List? ?? [])
            .whereType<Map<String, dynamic>>()
            .toList();
    final today = DateUtils.dateOnly(DateTime.now());
    final upcoming = schedule
        // Schedule dates are UTC midnight of the company's day.
        .where((day) {
          final date = day.date?.toUtc();
          return date != null &&
              DateTime(date.year, date.month, date.day).isAfter(today);
        })
        .take(7)
        .toList();
    if (generation != null && mounted && generation == _loads) {
      _missionsToday = missions?.today;
      // On network failure, keep the reminders already set.
      if (!offline && scheduleKnown) {
        unawaited(_remind(dashboard, schedule, generation));
      }
    }
    return HomeData(
      dashboard,
      upcoming,
      missions,
      work('open'),
      work('checklists'),
      scheduleKnown,
    );
  }

  /// Hands the coming shifts and the current punch to the phone's reminders.
  Future<void> _remind(
    Dashboard dashboard,
    List<ScheduleDay>? schedule,
    int generation,
  ) async {
    final reminders = Reminders.instance;
    final locale = Localizations.localeOf(context);
    final owner = AppScope.of(context).auth.userId;
    if (owner == null) return;
    await reminders.open(owner);
    if (!mounted ||
        generation != _loads ||
        owner != AppScope.of(context).auth.userId) {
      return;
    }
    // The dashboard nextAction is authoritative. A rejected attempt can
    // appear as lastPunch, so use the most recent non-rejected punch instead.
    final last =
        dashboard.recentPunches
            .where((p) => p.status != PunchStatus.rejected)
            .firstOrNull ??
        dashboard.lastPunch;
    final day = dashboard.todaySchedule;
    WorkShift? toShift(ScheduleDay? day) {
      if (day == null || day.expectedStart == null) return null;
      return WorkShift(
        start: day.expectedStart!.toLocal(),
        end: day.expectedEnd?.toLocal(),
        branch: day.branchName,
      );
    }

    await reminders.updateWork(
      shifts: schedule == null
          ? null
          : [
              for (final shift in schedule)
                if (shift.status == null || shift.status == 'SCHEDULED')
                  if (toShift(shift) case final WorkShift work) work,
            ],
      onTheClock: dashboard.nextAction == PunchType.clockOut,
      clockedInAt:
          last?.type == PunchType.clockIn &&
              last?.status != PunchStatus.rejected
          ? last?.timestamp?.toLocal()
          : null,
      activeShift: toShift(day),
      activeShiftKnown: true,
      locale: locale,
    );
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
    if (_busy) return;
    final scope = AppScope.of(context);
    final l = AppLocalizations.of(context);
    setState(() => _busy = true);
    try {
      final result = await scope.clock.clock(
        type,
        known: _knownFix,
        enough: (fix) => _clearlyInside(_zones, fix),
      );
      if (!mounted) return;
      setState(() {
        _busy = false;
        _lastResult = result;
      });
      // Do not leave a checkout alert pending while the network refreshes.
      // A replay or pending/rejected punch does not establish a new checkout.
      if (result.type == PunchType.clockOut &&
          result.status == PunchStatus.accepted &&
          !result.idempotentReplay) {
        unawaited(
          Reminders.instance.confirmClockOut(
            scope.auth.userId,
            result.timestamp,
            Localizations.localeOf(context),
          ),
        );
      }
      // The page behind the sheet moves on to the next action meanwhile.
      final refreshed = _refresh();
      final requestMission = await showClockResult(context, result);
      if (requestMission && mounted) {
        await _requestMission();
        if (mounted) await _refresh();
      }
      await refreshed;
    } on ClockQueuedOffline catch (queued) {
      if (!mounted) return;
      final left = (await scope.clock.offline?.pending())?.length ?? 1;
      if (!mounted) return;
      setState(() {
        _busy = false;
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
      setState(() => _busy = false);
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
      setState(() => _busy = false);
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

  Future<void> _openTask(String? id) async {
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) =>
            id == null ? const MyTasksScreen() : TaskDetailScreen(taskId: id),
      ),
    );
    if (mounted) await _refresh();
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
          builder: (data) {
            final details = _details;
            return _content(
              context,
              details == null
                  ? data
                  : HomeData(
                      data.dashboard,
                      details.upcoming,
                      details.missions,
                      details.tasks,
                      details.checklists,
                      details.scheduleKnown,
                    ),
            );
          },
        ),
      ),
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
    final shiftText = today == null
        ? l.noShiftToday
        : l.shiftTime(
            formatTime(locale, today.expectedStart),
            formatTime(locale, today.expectedEnd),
          );

    final side = pagePadding(context).start;
    return ListView(
      padding: EdgeInsets.zero,
      children: [
        NightPanel(
          borderRadius: const BorderRadius.vertical(
            bottom: Radius.circular(Radii.xl),
          ),
          padding: EdgeInsets.fromLTRB(side, Gap.xs, side, Gap.xxl),
          child: Builder(
            builder: (context) {
              final theme = Theme.of(context);
              final scheme = theme.colorScheme;
              return Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const FaceCheckNotice(),
                  if (_offlineMode || _queued > 0) ...[
                    _OfflineBanner(offline: _offlineMode, queued: _queued),
                    const SizedBox(height: Gap.m),
                  ],
                  Column(
                    key: const Key('home.today'),
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(
                        l.hello(dashboard.displayName(arabic: arabic)),
                        style: theme.textTheme.titleMedium,
                      ),
                      const SizedBox(height: Gap.m),
                      EveryMinute(
                        builder: (context, now) =>
                            _sky(context, now, dashboard, shiftText),
                      ),
                      const SizedBox(height: Gap.s),
                      Text(
                        today == null
                            ? (nextIsClockOut
                                  ? l.dayOn_NO_SCHEDULE
                                  : l.homeNoShift)
                            : '${l.todayShift} $shiftText',
                        style: theme.textTheme.titleMedium,
                      ),
                      if (branch != null)
                        Text(
                          branch,
                          key: const Key('home.branch'),
                          style: theme.textTheme.bodyMedium?.copyWith(
                            color: scheme.onSurfaceVariant,
                          ),
                        ),
                      const SizedBox(height: Gap.s),
                      // The gate below says the same thing until the phone is inside.
                      if (geofence != GeofenceStatus.unknown ||
                          dashboard.clockZones.isEmpty ||
                          _zone == _ZoneState.inside)
                        if (dashboard.clockZones.isNotEmpty &&
                            _zone == _ZoneState.inside &&
                            geofence == GeofenceStatus.unknown)
                          GeofencePill(
                            status: GeofenceStatus.inside,
                            label: l.zoneInsideNow,
                          )
                        else
                          GeofencePill(status: geofence, label: geofenceText),
                      const SizedBox(height: Gap.l),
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
                          !_busy)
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
                          busy: _busy,
                          busyLabel: l.stageSending,
                          label: nextIsClockOut ? l.clockOut : l.clockIn,
                          onPressed: () => _clock(
                            nextIsClockOut
                                ? PunchType.clockOut
                                : PunchType.clockIn,
                          ),
                        ),
                    ],
                  ),
                ],
              );
            },
          ),
        ),
        Padding(
          padding: EdgeInsets.fromLTRB(side, Gap.l, side, Gap.xxl + Gap.s),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (data.missions?.onMissionToday ?? false) ...[
                MissionTodayBanner(mission: data.missions!.missionToday),
                const SizedBox(height: Gap.m),
              ],
              _AttendanceEvidence(
                confirmed: confirmed,
                attempt: attempt,
                locale: locale,
              ),
              for (final list in data.checklists)
                ChecklistCard(key: Key('home.list.${list['id']}'), list: list),
              if (data.tasks.isNotEmpty) ...[
                const SizedBox(height: Gap.s),
                SectionHeader(
                  l.homeTasks(data.tasks.length),
                  trailing: data.tasks.length > 3
                      ? TextButton(
                          key: const Key('home.allTasks'),
                          onPressed: () => _openTask(null),
                          child: Text(l.seeAll),
                        )
                      : null,
                ),
                for (final task in data.tasks.take(3))
                  TaskRow(
                    key: Key('home.task.${task['id']}'),
                    task: task,
                    onTap: () => _openTask(task['id'] as String),
                  ),
              ],
              MonthTrackerCard(key: ValueKey('home.month.$_loads')),
              const SizedBox(height: Gap.s),
              SectionHeader(l.upcomingShifts),
              if (!data.scheduleKnown)
                if (_detailsLoading)
                  const Padding(
                    padding: EdgeInsets.all(Gap.m),
                    child: LinearProgressIndicator(),
                  )
                else
                  TextButton(onPressed: _refresh, child: Text(l.retry))
              else if (data.upcoming.isEmpty)
                EmptyState(message: l.noUpcomingShifts, compact: true)
              else
                for (final day in data.upcoming)
                  SurfaceCard(
                    padding: const EdgeInsets.symmetric(vertical: Gap.m),
                    child: Row(
                      children: [
                        Expanded(
                          child: Text(
                            formatDate(locale, day.date),
                            style: theme.textTheme.titleSmall,
                          ),
                        ),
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
      ],
    );
  }

  /// Today's shift and the hours worked so far, on the day ruler.
  Widget _sky(
    BuildContext context,
    DateTime now,
    Dashboard dashboard,
    String shiftText,
  ) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final muted = theme.colorScheme.onSurfaceVariant;
    final locale = Localizations.localeOf(context).toLanguageTag();
    final today = dashboard.todaySchedule;
    final last = _lastResult;
    final punches =
        [
          ...dashboard.recentPunches,
          if (last != null)
            PunchSummary(
              type: last.type,
              status: last.status,
              timestamp: last.timestamp,
            ),
        ].where(
          (p) =>
              p.status == PunchStatus.accepted &&
              p.timestamp != null &&
              DateUtils.isSameDay(p.timestamp!.toLocal(), now),
        );
    final ins = [
      for (final p in punches)
        if (p.type == PunchType.clockIn) p.timestamp!.toLocal(),
    ]..sort();
    final outs = [
      for (final p in punches)
        if (p.type == PunchType.clockOut) p.timestamp!.toLocal(),
    ]..sort();
    final started = ins.firstOrNull;
    final ended = outs.lastOrNull;
    // Back in after a break: still on the clock.
    final clockOut = ended != null && ended.isAfter(ins.lastOrNull ?? ended)
        ? ended
        : null;
    // Time at work so far, breaks between two punches left out.
    var minutes = 0;
    for (final (i, start) in ins.indexed) {
      final next = i + 1 < ins.length ? ins[i + 1] : null;
      final out = outs
          .where((o) => o.isAfter(start) && (next == null || o.isBefore(next)))
          .firstOrNull;
      if (out == null && next != null) continue;
      minutes += math.max(0, (out ?? now).difference(start).inMinutes);
    }
    return DaySky(
      now: now,
      semanticLabel: shiftText,
      shiftStart: today?.expectedStart?.toLocal(),
      shiftEnd: today?.expectedEnd?.toLocal(),
      clockIn: started,
      clockOut: clockOut,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          FittedBox(
            fit: BoxFit.scaleDown,
            child: Text(
              formatTime(locale, now),
              maxLines: 1,
              style: theme.textTheme.displayLarge,
            ),
          ),
          FittedBox(
            fit: BoxFit.scaleDown,
            child: Text(
              formatDate(locale, now),
              maxLines: 1,
              style: theme.textTheme.bodyLarge?.copyWith(color: muted),
            ),
          ),
          if (started != null)
            FittedBox(
              fit: BoxFit.scaleDown,
              child: Text(
                l.homeWorked(l.hoursAndMinutes(minutes ~/ 60, minutes % 60)),
                key: const Key('home.worked'),
                maxLines: 1,
                style: theme.textTheme.labelLarge?.copyWith(
                  color: BrandTheme.of(context).now,
                ),
              ),
            ),
        ],
      ),
    );
  }

  String _scheduleLine(AppLocalizations l, String locale, ScheduleDay day) {
    if (day.status == 'OFF') return l.scheduleOff;
    if (day.status == 'LEAVE') return l.scheduleLeave;
    final time = l.shiftTime(
      formatTime(locale, day.expectedStart),
      formatTime(locale, day.expectedEnd),
    );
    return [time, day.shiftName].whereType<String>().join(l.comma);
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
              PunchType.clockIn => l.homePunchIn(time),
              PunchType.clockOut => l.homePunchOut(time),
              _ => l.lastPunchAt(time),
            };
      final at = punch.timestamp;
      return at == null ? detail : '$detail، ${formatDate(locale, at)}';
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
    return SurfaceCard(
      padding: const EdgeInsets.symmetric(vertical: Gap.xs),
      child: Column(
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
                Icon(icon, size: 48, color: color),
                const SizedBox(height: Gap.m),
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
        borderRadius: BorderRadius.circular(Radii.m),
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
        final amber = BrandTheme.of(context).warning;
        return Padding(
          padding: const EdgeInsets.only(bottom: Gap.m),
          child: Container(
            key: const Key('home.faceCheckNotice'),
            padding: const EdgeInsets.all(Gap.m + 2),
            decoration: BoxDecoration(
              color: BrandTheme.of(context).warningContainer,
              borderRadius: BorderRadius.circular(Radii.m),
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(Icons.face_retouching_natural, color: amber),
                const SizedBox(width: Gap.m),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        l.faceCheckRequiredTitle,
                        style: theme.textTheme.titleSmall?.copyWith(
                          color: amber,
                          fontWeight: FontWeight.w700,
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
          borderRadius: BorderRadius.circular(Radii.m),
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
        borderRadius: BorderRadius.circular(Radii.m),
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
                    fontWeight: FontWeight.w700,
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
        color: BrandTheme.of(context).warningContainer,
        borderRadius: BorderRadius.circular(Radii.m),
      ),
      child: Row(
        children: [
          Icon(Icons.cloud_off, color: BrandTheme.of(context).warning),
          const SizedBox(width: Gap.m),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (offline)
                  Text(
                    l.offlineBannerTitle,
                    style: theme.textTheme.titleSmall?.copyWith(
                      fontWeight: FontWeight.w700,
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
