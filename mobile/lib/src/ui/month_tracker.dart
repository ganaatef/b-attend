import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import '../api/staff_extras.dart';
import 'app_scope.dart';
import 'fx.dart';
import 'messages.dart';
import 'theme.dart';

/// "Follow your month" (تابع شهرك): eight counters for this month. Each tile
/// opens what is behind it. Amounts appear only when the company shows pay.
/// "26 نوفمبر": a day of the payroll period.
String periodDay(BuildContext context, DateTime day) => DateFormat(
  'd MMMM',
  Localizations.localeOf(context).toLanguageTag(),
).format(day);

class MonthTrackerCard extends StatefulWidget {
  const MonthTrackerCard({super.key});

  @override
  State<MonthTrackerCard> createState() => _MonthTrackerCardState();
}

class _MonthTrackerCardState extends State<MonthTrackerCard> {
  Future<MonthTracker>? _future;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= AppScope.of(context).api.monthTracker();
  }

  void reload() =>
      setState(() => _future = AppScope.of(context).api.monthTracker());

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return FutureBuilder<MonthTracker>(
      future: _future,
      builder: (context, snapshot) {
        final data = snapshot.data;
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            SectionHeader(l.monthTitle, icon: Icons.insights_outlined),
            if (data?.from != null && data?.to != null)
              Padding(
                padding: const EdgeInsets.only(bottom: Gap.s),
                child: Text(
                  l.periodRange(
                    periodDay(context, data!.from!),
                    periodDay(context, data.to!),
                  ),
                  style: Theme.of(context).textTheme.bodySmall,
                ),
              ),
            if (snapshot.hasError)
              TextButton(onPressed: reload, child: Text(l.retry))
            else if (data == null)
              const Padding(
                padding: EdgeInsets.all(Gap.l),
                child: Center(child: CircularProgressIndicator()),
              )
            else
              _Grid(data: data),
            if (data?.expectedNet != null) ...[
              const SizedBox(height: Gap.s),
              SurfaceCard(
                key: const Key('month.expectedPay'),
                margin: EdgeInsets.zero,
                padding: const EdgeInsets.all(Gap.m),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      l.monthExpectedPay(
                        formatMoney(l, data!.expectedNet!, data.currency),
                      ),
                      style: Theme.of(context).textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    if ((data.incentives ?? 0) > 0)
                      Text(
                        l.monthIncentives(
                          formatMoney(l, data.incentives!, data.currency),
                        ),
                        style: TextStyle(color: BrandTheme.of(context).success),
                      ),
                  ],
                ),
              ),
            ],
          ],
        );
      },
    );
  }
}

class _Tile {
  const _Tile(
    this.key,
    this.icon,
    this.label,
    this.value,
    this.color,
    this.details,
  );
  final String key;
  final IconData icon;
  final String label;
  final String value;
  final Color color;
  final List<String> details;
}

class _Grid extends StatelessWidget {
  const _Grid({required this.data});
  final MonthTracker data;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final scheme = Theme.of(context).colorScheme;
    final brand = BrandTheme.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    String hours(int minutes) {
      final h = minutes / 60;
      return h == h.roundToDouble()
          ? h.toStringAsFixed(0)
          : h.toStringAsFixed(1);
    }

    final penaltyLines = data.penalties.map((p) {
      final what = p.source == 'WARNING'
          ? l.trigger_WARNING
          : switch (p.trigger) {
              'LATE' => l.penaltyLateMinutes(p.minutes),
              'EARLY_LEAVE' => l.trigger_EARLY_LEAVE,
              'ABSENT' => l.trigger_ABSENT,
              'MISSING_CLOCK_OUT' => l.trigger_MISSING_CLOCK_OUT,
              _ => p.trigger ?? '',
            };
      final parts = <String>[
        if (p.date != null) formatDate(locale, p.date),
        what,
        if (p.occurrence != null && p.source != 'WARNING')
          l.penaltyTime(p.occurrence!),
        if (p.warningOnly) l.penaltyWarning,
        if (p.amount != null && p.amount! > 0)
          formatMoney(l, p.amount!, data.currency),
        if (p.reason != null) p.reason!,
      ];
      return parts.join(' · ');
    }).toList();

    final tiles = [
      _Tile(
        'attendance',
        Icons.how_to_reg_outlined,
        l.monthAttendance,
        l.monthDays(data.attendanceDays),
        brand.success,
        [if (data.lateDays > 0) l.monthLateDays(data.lateDays)],
      ),
      _Tile(
        'absence',
        Icons.event_busy_outlined,
        l.monthAbsence,
        l.monthDays(data.absenceDays),
        scheme.error,
        data.absenceDates.map((d) => formatDate(locale, d)).toList(),
      ),
      _Tile(
        'penalties',
        Icons.gavel_outlined,
        l.monthPenalties,
        l.monthTimes(data.penalties.length),
        brand.warning,
        penaltyLines,
      ),
      _Tile(
        'deductions',
        Icons.money_off_outlined,
        l.monthDeductions,
        data.deductionAmount != null
            ? formatMoney(l, data.deductionAmount!, data.currency)
            : l.monthTimes(data.deductionCount),
        scheme.error,
        [if (!data.showMoney) l.monthMoneyHidden],
      ),
      if (data.overtimeTracked)
        _Tile(
          'overtime',
          Icons.more_time_outlined,
          l.monthOvertime,
          l.monthHours(hours(data.overtimeApproved)),
          scheme.primary,
          [
            l.monthApprovedOvertime(data.overtimeApproved),
            if (data.overtimePending > 0)
              l.monthPendingOvertime(data.overtimePending),
          ],
        ),
      _Tile(
        'rest',
        Icons.weekend_outlined,
        l.monthRestDays,
        l.monthDays(data.restDays),
        scheme.tertiary,
        const [],
      ),
      _Tile(
        'extra',
        Icons.add_circle_outline,
        l.monthExtraDays,
        l.monthDays(data.extraDays),
        brand.success,
        [
          if (data.extraDays > 0) l.monthExtraExplain,
          for (final item in data.extraItems)
            [
              formatDate(locale, item.date),
              item.holiday ? l.monthExtraHoliday : l.monthExtraRestDay,
              if (item.open) l.monthExtraOpen,
            ].join(' · '),
        ],
      ),
      _Tile(
        'permissions',
        Icons.access_time,
        l.monthPermissions,
        l.monthTimes(data.permissions),
        scheme.secondary,
        const [],
      ),
    ];

    // One quiet table: colour only where there is something to look at.
    Widget cell(_Tile tile) {
      final quiet = RegExp(r'^0(\s|$)').hasMatch(tile.value);
      final text = Theme.of(context).textTheme;
      return Expanded(
        child: Semantics(
          button: true,
          label: '${tile.label}: ${tile.value}',
          child: InkWell(
            key: Key('month.${tile.key}'),
            onTap: () => _details(context, tile),
            child: Padding(
              padding: const EdgeInsets.symmetric(
                horizontal: Gap.l,
                vertical: Gap.m,
              ),
              child: ExcludeSemantics(
                child: Row(
                  children: [
                    Icon(
                      tile.icon,
                      size: 22,
                      color: quiet ? scheme.outline : tile.color,
                    ),
                    const SizedBox(width: Gap.m),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            tile.label,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: text.bodySmall?.copyWith(
                              color: scheme.onSurfaceVariant,
                            ),
                          ),
                          Text(
                            tile.value,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: text.titleMedium?.copyWith(
                              height: 1.35,
                              color: quiet
                                  ? scheme.onSurfaceVariant
                                  : scheme.onSurface,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      );
    }

    return SurfaceCard(
      margin: EdgeInsets.zero,
      padding: const EdgeInsets.symmetric(vertical: Gap.xs),
      child: Column(
        children: [
          for (var i = 0; i < tiles.length; i += 2) ...[
            if (i > 0) const Divider(height: 1, indent: 16, endIndent: 16),
            Row(children: [cell(tiles[i]), cell(tiles[i + 1])]),
          ],
        ],
      ),
    );
  }

  void _details(BuildContext context, _Tile tile) {
    final l = AppLocalizations.of(context);
    showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      builder: (context) => SafeArea(
        child: ListView(
          shrinkWrap: true,
          padding: const EdgeInsets.fromLTRB(Gap.l, 0, Gap.l, Gap.l),
          children: [
            Text(
              '${tile.label}: ${tile.value}',
              style: Theme.of(
                context,
              ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: Gap.m),
            if (tile.details.isEmpty)
              Text(l.monthNothing)
            else
              for (final line in tile.details)
                Padding(
                  padding: const EdgeInsets.only(bottom: Gap.s),
                  child: Text(
                    line,
                    style: Theme.of(context).textTheme.bodyLarge,
                  ),
                ),
          ],
        ),
      ),
    );
  }
}
