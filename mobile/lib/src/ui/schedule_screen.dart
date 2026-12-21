import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import 'overtime_swaps.dart';
import '../api/models.dart';
import 'app_scope.dart';
import 'attendance_screen.dart' show MonthPager;
import 'fx.dart';
import 'messages.dart';
import 'theme.dart';
import 'widgets.dart';

/// A month of the employee's shifts, today highlighted.
class ScheduleScreen extends StatefulWidget {
  const ScheduleScreen({super.key});

  @override
  State<ScheduleScreen> createState() => _ScheduleScreenState();
}

class _ScheduleScreenState extends State<ScheduleScreen> {
  late DateTime _month = DateTime(DateTime.now().year, DateTime.now().month);
  Future<List<ScheduleDay>>? _future;

  Future<List<ScheduleDay>> _fetch() {
    final first = DateTime(_month.year, _month.month);
    final last = DateTime(_month.year, _month.month + 1, 0);
    return AppScope.of(context).api.scheduleRange(first, last);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= _fetch();
  }

  void _shift(int months) {
    setState(() {
      _month = DateTime(_month.year, _month.month + months);
      _future = _fetch();
    });
  }

  Future<void> _refresh() async {
    setState(() => _future = _fetch());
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
    final now = DateTime.now();
    return FutureBuilder<List<ScheduleDay>>(
      future: _future,
      builder: (context, snapshot) => RefreshIndicator(
        onRefresh: _refresh,
        child: AsyncBody<List<ScheduleDay>>(
          snapshot: snapshot,
          onRetry: _refresh,
          errorText: (error) => errorMessage(l, error),
          builder: (days) => ListView(
            padding: pagePadding(context),
            children: [
              MonthPager(
                label: formatMonth(locale, _month),
                onPrevious: () => _shift(-1),
                onNext: () => _shift(1),
              ),
              const SizedBox(height: Gap.l),
              if (days.isEmpty)
                EmptyState(
                  icon: Icons.event_note_outlined,
                  message: l.noShiftsThisMonth,
                )
              else
                for (final (index, day) in days.indexed)
                  FadeSlideIn(
                    index: index.clamp(0, 6),
                    child: _ShiftCard(
                      day: day,
                      locale: locale,
                      isToday:
                          day.date != null &&
                          day.date!.year == now.year &&
                          day.date!.month == now.month &&
                          day.date!.day == now.day,
                    ),
                  ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ShiftCard extends StatelessWidget {
  const _ShiftCard({
    required this.day,
    required this.locale,
    required this.isToday,
  });

  final ScheduleDay day;
  final String locale;
  final bool isToday;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final off = day.status == 'OFF';
    final leave = day.status == 'LEAVE';
    final color = off || leave ? const Color(0xFF0891B2) : scheme.primary;
    // Schedule dates are UTC midnight of the tenant day; read the date part.
    final date = day.date == null
        ? null
        : DateTime(
            day.date!.toUtc().year,
            day.date!.toUtc().month,
            day.date!.toUtc().day,
          );
    final title = off
        ? l.shiftOff
        : leave
        ? l.shiftLeave
        : '${formatTime(locale, day.expectedStart)} – ${formatTime(locale, day.expectedEnd)}';
    final subtitle = [
      if (day.shiftName != null && !off && !leave) day.shiftName!,
      if (day.branchName != null && !off && !leave) day.branchName!,
    ].join(' · ');
    return SurfaceCard(
      accent: isToday ? BrandColors.glowBlue : null,
      padding: const EdgeInsets.symmetric(horizontal: Gap.m, vertical: Gap.m),
      margin: const EdgeInsets.only(bottom: Gap.s + 2),
      child: Row(
        children: [
          Container(
            width: 54,
            padding: const EdgeInsets.symmetric(vertical: Gap.s),
            decoration: BoxDecoration(
              color: color.withValues(alpha: isToday ? 0.16 : 0.08),
              borderRadius: BorderRadius.circular(Radii.m),
            ),
            child: Column(
              children: [
                Text(
                  date == null ? '—' : '${date.day}',
                  style: theme.textTheme.titleLarge?.copyWith(
                    fontWeight: FontWeight.w800,
                    color: color,
                  ),
                ),
                Text(
                  date == null ? '' : formatWeekday(locale, date),
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: color,
                    fontWeight: FontWeight.w600,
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
                Row(
                  children: [
                    Flexible(
                      child: Text(
                        title,
                        style: theme.textTheme.titleMedium?.copyWith(
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                    if (isToday) ...[
                      const SizedBox(width: Gap.s),
                      StatusChip(label: l.today, color: BrandColors.glowBlue),
                    ],
                  ],
                ),
                if (subtitle.isNotEmpty) ...[
                  const SizedBox(height: 2),
                  Text(
                    subtitle,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: scheme.onSurfaceVariant,
                    ),
                  ),
                ],
              ],
            ),
          ),
          if (!off &&
              !leave &&
              day.id != null &&
              (day.expectedStart?.isAfter(DateTime.now()) ?? false))
            IconButton(
              key: Key('schedule.swap.${day.id}'),
              tooltip: l.swapAskButton,
              icon: const Icon(Icons.swap_horiz),
              onPressed: () => startShiftSwap(context, day),
            ),
        ],
      ),
    );
  }
}
