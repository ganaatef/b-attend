import 'package:material_ui/material_ui.dart';

import '../api/saved_answers.dart';
import '../../l10n/app_localizations.dart';
import '../api/models.dart';
import 'app_scope.dart';
import 'fx.dart';
import 'history_screen.dart';
import 'messages.dart';
import 'theme.dart';
import 'widgets.dart';

/// The employee's month: totals (days, lateness, absences, hours) and a
/// day-by-day list, with month paging and a link to the latest punches.
class AttendanceScreen extends StatefulWidget {
  const AttendanceScreen({super.key});

  @override
  State<AttendanceScreen> createState() => _AttendanceScreenState();
}

class _AttendanceScreenState extends State<AttendanceScreen> {
  late DateTime _month = DateTime(DateTime.now().year, DateTime.now().month);
  Future<MonthSummary>? _future;

  bool get _isCurrentMonth {
    final now = DateTime.now();
    return _month.year == now.year && _month.month == now.month;
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= savedFirst(
      () => AppScope.of(context).api.monthSummary(_month),
      () => _future,
      (fresh) {
        if (mounted) setState(() => _future = fresh);
      },
    );
  }

  void _load() {
    setState(() {
      _future = AppScope.of(context).api.monthSummary(_month);
    });
  }

  void _shift(int months) {
    _month = DateTime(_month.year, _month.month + months);
    _load();
  }

  Future<void> _refresh() async {
    _load();
    try {
      await _future;
    } on Object {
      // Shown by the FutureBuilder.
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    return FutureBuilder<MonthSummary>(
      future: _future,
      builder: (context, snapshot) => RefreshIndicator(
        onRefresh: _refresh,
        child: AsyncBody<MonthSummary>(
          snapshot: snapshot,
          onRetry: _refresh,
          errorText: (error) => errorMessage(l, error),
          builder: (summary) => ListView(
            padding: pagePadding(context),
            children: [
              MonthPager(
                label: formatMonth(locale, _month),
                onPrevious: () => _shift(-1),
                onNext: _isCurrentMonth ? null : () => _shift(1),
              ),
              const SizedBox(height: Gap.m),
              _TotalsGrid(totals: summary.totals),
              const SizedBox(height: Gap.s),
              Align(
                alignment: AlignmentDirectional.centerStart,
                child: TextButton.icon(
                  key: const Key('attendance.recentPunches'),
                  onPressed: () => Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) => Scaffold(
                        appBar: AppBar(title: Text(l.recentPunchesButton)),
                        body: const HistoryScreen(),
                      ),
                    ),
                  ),
                  icon: const Icon(Icons.history),
                  label: Text(l.recentPunchesButton),
                ),
              ),
              const SizedBox(height: Gap.s),
              SectionHeader(l.daysTitle),
              if (summary.days.isEmpty)
                EmptyState(message: l.noDaysThisMonth, compact: true)
              else
                for (final day in summary.days.reversed)
                  _DayCard(day: day, locale: locale),
            ],
          ),
        ),
      ),
    );
  }
}

/// "‹ December 2026 ›" header shared by the month screens.
class MonthPager extends StatelessWidget {
  const MonthPager({
    super.key,
    required this.label,
    required this.onPrevious,
    this.onNext,
  });

  final String label;
  final VoidCallback onPrevious;
  final VoidCallback? onNext;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    return SurfaceCard(
      padding: const EdgeInsets.symmetric(horizontal: Gap.xs, vertical: Gap.xs),
      margin: EdgeInsets.zero,
      child: Row(
        children: [
          IconButton(
            tooltip: l.prevMonth,
            onPressed: onPrevious,
            icon: const Icon(Icons.chevron_left),
          ),
          Expanded(
            child: Text(
              label,
              textAlign: TextAlign.center,
              style: theme.textTheme.titleMedium?.copyWith(
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
          IconButton(
            tooltip: l.nextMonth,
            onPressed: onNext,
            icon: const Icon(Icons.chevron_right),
          ),
        ],
      ),
    );
  }
}

String hoursText(AppLocalizations l, int minutes) {
  final hours = minutes / 60;
  final text = hours == hours.roundToDouble()
      ? hours.toInt().toString()
      : hours.toStringAsFixed(1);
  return l.hoursValue(text);
}

class _TotalsGrid extends StatelessWidget {
  const _TotalsGrid({required this.totals});

  final MonthTotals totals;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final tiles = <_Stat>[
      _Stat(l.statDaysWorked, '${totals.daysWorked}', null),
      _Stat(l.statHours, hoursText(l, totals.workedMinutes), null),
      _Stat(
        l.statLate,
        '${totals.lateDays}',
        const Color(0xFFD97706),
        hint: totals.lateDays > 0
            ? l.lateTimes(totals.lateDays, totals.lateMinutes)
            : null,
      ),
      _Stat(l.statAbsent, '${totals.absentDays}', const Color(0xFFDC2626)),
      _Stat(l.statOvertime, hoursText(l, totals.overtimeMinutes), null),
      _Stat(
        l.statEarlyLeave,
        '${totals.earlyLeaveDays}',
        null,
        hint: totals.earlyLeaveDays > 0
            ? l.minutesValue(totals.earlyLeaveMinutes)
            : null,
      ),
      if (totals.leaveDays > 0)
        _Stat(l.statLeaveDays, '${totals.leaveDays}', null),
      if (totals.missingClockOut > 0)
        _Stat(
          l.statMissingOut,
          '${totals.missingClockOut}',
          const Color(0xFFB91C1C),
        ),
    ];
    return LayoutBuilder(
      builder: (context, constraints) {
        final width = (constraints.maxWidth - Gap.m) / 2;
        return Wrap(
          spacing: Gap.m,
          runSpacing: Gap.m,
          children: [
            for (final tile in tiles)
              SizedBox(
                width: width,
                child: _StatTile(stat: tile),
              ),
          ],
        );
      },
    );
  }
}

class _Stat {
  const _Stat(this.label, this.value, this.color, {this.hint});
  final String label;
  final String value;
  final Color? color;
  final String? hint;
}

class _StatTile extends StatelessWidget {
  const _StatTile({required this.stat});

  final _Stat stat;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    // Colour only when there is something to look at.
    final quiet = RegExp(r'^0(\s|$)').hasMatch(stat.value);
    return SurfaceCard(
      padding: const EdgeInsets.symmetric(vertical: Gap.m),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            stat.label,
            style: theme.textTheme.bodySmall?.copyWith(
              color: scheme.onSurfaceVariant,
            ),
          ),
          Text(
            stat.value,
            style: theme.textTheme.headlineSmall?.copyWith(
              color: quiet
                  ? scheme.onSurfaceVariant
                  : stat.color == null
                  ? null
                  : readable(context, stat.color!),
            ),
          ),
          if (stat.hint != null)
            Text(
              stat.hint!,
              style: theme.textTheme.bodySmall?.copyWith(
                color: scheme.onSurfaceVariant,
              ),
            ),
        ],
      ),
    );
  }
}

String dayStatusLabel(AppLocalizations l, String status) => switch (status) {
  'ON_TIME' => l.dayOn_ON_TIME,
  'LATE' => l.dayOn_LATE,
  'ABSENT' => l.dayOn_ABSENT,
  'EARLY_LEAVE' => l.dayOn_EARLY_LEAVE,
  'LATE_AND_EARLY_LEAVE' => l.dayOn_LATE_AND_EARLY_LEAVE,
  'OVERTIME' => l.dayOn_OVERTIME,
  'MISSING_CLOCK_OUT' => l.dayOn_MISSING_CLOCK_OUT,
  'OUTSIDE_GEOFENCE' => l.dayOn_OUTSIDE_GEOFENCE,
  'NO_SCHEDULE' => l.dayOn_NO_SCHEDULE,
  'PENDING_APPROVAL' => l.dayOn_PENDING_APPROVAL,
  'OFF' => l.dayOn_OFF,
  'LEAVE' => l.dayOn_LEAVE,
  'REST_DAY_WORK' => l.dayOn_REST_DAY_WORK,
  'HOLIDAY' => l.dayOn_HOLIDAY,
  'HOLIDAY_WORK' => l.dayOn_HOLIDAY_WORK,
  _ => status,
};

Color dayStatusColor(String status) => switch (status) {
  'ON_TIME' || 'OVERTIME' => const Color(0xFF15803D),
  'LATE' || 'EARLY_LEAVE' || 'LATE_AND_EARLY_LEAVE' => const Color(0xFFD97706),
  'ABSENT' ||
  'MISSING_CLOCK_OUT' ||
  'OUTSIDE_GEOFENCE' => const Color(0xFFDC2626),
  'LEAVE' || 'HOLIDAY' || 'OFF' => const Color(0xFF0891B2),
  _ => const Color(0xFF64748B),
};

class _DayCard extends StatelessWidget {
  const _DayCard({required this.day, required this.locale});

  final AttendanceDayRecord day;
  final String locale;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final color = dayStatusColor(day.status);
    final details = <String>[
      if (day.clockIn != null || day.clockOut != null)
        '${formatTime(locale, day.clockIn)} ← ${formatTime(locale, day.clockOut)}',
      if (day.workedMinutes > 0) hoursText(l, day.workedMinutes),
      if (day.lateMinutes > 0)
        '${l.statLate} ${l.minutesValue(day.lateMinutes)}',
      if (day.overtimeMinutes > 0)
        '${l.statOvertime} ${l.minutesValue(day.overtimeMinutes)}',
    ];
    return SurfaceCard(
      accent: color,
      padding: const EdgeInsets.symmetric(horizontal: Gap.m, vertical: Gap.m),
      child: Row(
        children: [
          SizedBox(
            width: 52,
            child: Column(
              children: [
                Text(
                  '${day.date.day}',
                  style: theme.textTheme.titleLarge?.copyWith(
                    fontWeight: FontWeight.w700,
                  ),
                ),
                Text(
                  formatWeekday(locale, day.date),
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: scheme.onSurfaceVariant,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: Gap.m),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Wrap(
                  spacing: Gap.s,
                  runSpacing: Gap.xs,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    StatusChip(
                      label: dayStatusLabel(l, day.status),
                      color: color,
                    ),
                    if (day.outsideShift)
                      StatusChip(
                        label: l.outsideShift,
                        color: BrandTheme.of(context).warning,
                      ),
                    if (day.pendingReview)
                      StatusChip(
                        label: l.pendingReview,
                        color: const Color(0xFF64748B),
                      ),
                  ],
                ),
                if (details.isNotEmpty) ...[
                  const SizedBox(height: Gap.xs + 2),
                  Text(
                    details.join(l.comma),
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: scheme.onSurfaceVariant,
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}
