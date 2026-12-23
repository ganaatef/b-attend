import 'dart:async';
import 'dart:math' as math;

import 'package:intl/intl.dart' show DateFormat;
import 'package:material_ui/material_ui.dart';

import 'theme.dart';

/// Where the employee was against the branch geofence. Only the server
/// knows this, from a punch; before one there is nothing to show.
enum GeofenceStatus { unknown, inside, outside }

/// The day as a ruler: an hour per tick, the shift as an open band, the hours
/// worked filled in, and a needle at the present minute. It reads in the
/// direction of the language, like the rest of the page.
class DayRuler extends StatelessWidget {
  const DayRuler({
    super.key,
    required this.now,
    required this.semanticLabel,
    this.shiftStart,
    this.shiftEnd,
    this.clockIn,
    this.clockOut,
  });

  final DateTime now;
  final DateTime? shiftStart;
  final DateTime? shiftEnd;
  final DateTime? clockIn;

  /// Null while still on the clock: the band runs up to [now].
  final DateTime? clockOut;

  /// Read by screen readers in place of the drawing.
  final String semanticLabel;

  /// First and last hour drawn: the whole day without a shift, otherwise the
  /// shift and what was worked with an hour either side.
  static (DateTime, DateTime) window({
    required DateTime now,
    DateTime? shiftStart,
    DateTime? shiftEnd,
    DateTime? clockIn,
    DateTime? clockOut,
  }) {
    final midnight = DateTime(now.year, now.month, now.day);
    if (shiftStart == null && clockIn == null) {
      return (midnight, midnight.add(const Duration(hours: 24)));
    }
    final marks = [now, ?shiftStart, ?shiftEnd, ?clockIn, ?clockOut]..sort();
    final first = marks.first.subtract(const Duration(hours: 1));
    final last = marks.last.add(const Duration(hours: 1));
    return (
      DateTime(first.year, first.month, first.day, first.hour),
      DateTime(last.year, last.month, last.day, last.hour + 1),
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final (from, to) = window(
      now: now,
      shiftStart: shiftStart,
      shiftEnd: shiftEnd,
      clockIn: clockIn,
      clockOut: clockOut,
    );
    return Semantics(
      key: const Key('home.ruler'),
      image: true,
      label: semanticLabel,
      child: SizedBox(
        height: 46 + MediaQuery.textScalerOf(context).scale(18),
        width: double.infinity,
        child: CustomPaint(
          painter: _DayRulerPainter(
            from: from,
            to: to,
            now: now,
            shift: shiftStart == null || shiftEnd == null
                ? null
                : (shiftStart!, shiftEnd!),
            worked: clockIn == null ? null : (clockIn!, clockOut ?? now),
            rtl: Directionality.of(context) == TextDirection.rtl,
            hour: DateFormat.j(
              Localizations.localeOf(context).toLanguageTag(),
            ).format,
            label: theme.textTheme.labelSmall!.copyWith(
              color: scheme.onSurfaceVariant,
            ),
            scaler: MediaQuery.textScalerOf(context),
            tick: scheme.outline,
            band: scheme.surfaceContainerHighest,
            ink: scheme.onSurface,
            needle: BrandTheme.of(context).now,
          ),
        ),
      ),
    );
  }
}

class _DayRulerPainter extends CustomPainter {
  const _DayRulerPainter({
    required this.from,
    required this.to,
    required this.now,
    required this.shift,
    required this.worked,
    required this.rtl,
    required this.hour,
    required this.label,
    required this.scaler,
    required this.tick,
    required this.band,
    required this.ink,
    required this.needle,
  });

  final DateTime from;
  final DateTime to;
  final DateTime now;
  final (DateTime, DateTime)? shift;
  final (DateTime, DateTime)? worked;
  final bool rtl;
  final String Function(DateTime) hour;
  final TextStyle label;
  final TextScaler scaler;
  final Color tick;
  final Color band;
  final Color ink;
  final Color needle;

  static const _top = 6.0;
  static const _bar = 22.0;
  static const _base = _top + _bar + 12;

  @override
  void paint(Canvas canvas, Size size) {
    final total = to.difference(from).inMinutes;
    double x(DateTime at) {
      final part = (at.difference(from).inMinutes / total).clamp(0.0, 1.0);
      return size.width * (rtl ? 1 - part : part);
    }

    void bar((DateTime, DateTime) span, Color color) {
      final a = x(span.$1);
      final b = x(span.$2);
      canvas.drawRRect(
        RRect.fromLTRBR(
          math.min(a, b),
          _top,
          math.max(a, b),
          _top + _bar,
          const Radius.circular(6),
        ),
        Paint()..color = color,
      );
    }

    if (shift != null) bar(shift!, band);
    if (worked != null) bar(worked!, ink);

    final hours = to.difference(from).inHours;
    final every = hours > 16
        ? 6
        : hours > 8
        ? 3
        : 2;
    final paint = Paint()
      ..color = tick
      ..strokeWidth = 1;
    for (var i = 0; i <= hours; i++) {
      final at = from.add(Duration(hours: i));
      final major = at.hour % every == 0;
      final dx = x(at).clamp(0.5, size.width - 0.5);
      canvas.drawLine(
        Offset(dx, _base - (major ? 9 : 5)),
        Offset(dx, _base),
        paint,
      );
      if (!major) continue;
      final text = TextPainter(
        text: TextSpan(text: hour(at), style: label),
        textDirection: rtl ? TextDirection.rtl : TextDirection.ltr,
        textScaler: scaler,
      )..layout();
      text.paint(
        canvas,
        Offset(
          (dx - text.width / 2).clamp(0.0, size.width - text.width),
          _base + 3,
        ),
      );
    }
    canvas.drawLine(Offset(0, _base), Offset(size.width, _base), paint);
    final dx = x(now);
    canvas.drawRRect(
      RRect.fromLTRBR(dx - 1.5, 0, dx + 1.5, _base, const Radius.circular(2)),
      Paint()..color = needle,
    );
    canvas.drawCircle(Offset(dx, 4), 5, Paint()..color = needle);
  }

  @override
  bool shouldRepaint(_DayRulerPainter old) =>
      old.from != from ||
      old.to != to ||
      old.now != now ||
      old.shift != shift ||
      old.worked != worked ||
      old.rtl != rtl ||
      old.ink != ink ||
      old.label != label;
}

/// "Inside / outside the branch area"; neutral until a punch tells us.
class GeofencePill extends StatelessWidget {
  const GeofencePill({super.key, required this.status, required this.label});

  final GeofenceStatus status;
  final String label;

  @override
  Widget build(BuildContext context) {
    final brand = BrandTheme.of(context);
    final (icon, color) = switch (status) {
      GeofenceStatus.inside => (Icons.check, brand.success),
      GeofenceStatus.outside => (Icons.wrong_location_outlined, brand.warning),
      GeofenceStatus.unknown => (
        Icons.place_outlined,
        Theme.of(context).colorScheme.onSurfaceVariant,
      ),
    };
    return Row(
      key: Key('geofence.${status.name}'),
      children: [
        Icon(icon, size: 18, color: color),
        const SizedBox(width: Gap.s),
        Expanded(
          child: Text(
            label,
            style: Theme.of(
              context,
            ).textTheme.bodyMedium?.copyWith(color: color),
          ),
        ),
      ],
    );
  }
}

/// Rebuilds with the phone's time on every minute.
class EveryMinute extends StatefulWidget {
  const EveryMinute({super.key, required this.builder});

  final Widget Function(BuildContext context, DateTime now) builder;

  @override
  State<EveryMinute> createState() => _EveryMinuteState();
}

class _EveryMinuteState extends State<EveryMinute> {
  Timer? _timer;
  DateTime _now = DateTime.now();

  @override
  void initState() {
    super.initState();
    _schedule();
  }

  void _schedule() {
    final now = DateTime.now();
    final next = DateTime(
      now.year,
      now.month,
      now.day,
      now.hour,
      now.minute + 1,
    );
    _timer = Timer(next.difference(now), () {
      if (!mounted) return;
      setState(() => _now = DateTime.now());
      _schedule();
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => widget.builder(context, _now);
}

/// The clock-in / clock-out button, on the midnight panel. In is brass; out
/// is white, so the two never look alike.
class ClockActionButton extends StatelessWidget {
  const ClockActionButton({
    super.key,
    required this.clockedIn,
    required this.busy,
    required this.label,
    required this.busyLabel,
    required this.onPressed,
  });

  final bool clockedIn;
  final bool busy;
  final String label;

  /// Shown beside the spinner while the punch is being sent.
  final String busyLabel;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final ground = clockedIn ? Colors.white : BrandColors.brass;
    const text = BrandColors.night;
    return MergeSemantics(
      child: Semantics(
        button: true,
        enabled: !busy,
        child: AnimatedContainer(
          key: const Key('clock.button'),
          duration: AppMotion.reduced(context)
              ? Duration.zero
              : AppMotion.standard,
          curve: AppMotion.standardCurve,
          constraints: const BoxConstraints(minHeight: 76),
          clipBehavior: Clip.antiAlias,
          decoration: BoxDecoration(
            color: ground,
            borderRadius: BorderRadius.circular(Radii.l),
          ),
          child: Material(
            type: MaterialType.transparency,
            child: InkWell(
              onTap: busy ? null : onPressed,
              child: Container(
                constraints: const BoxConstraints(minHeight: 76),
                alignment: Alignment.center,
                padding: const EdgeInsets.all(Gap.l),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    if (busy)
                      const SizedBox(
                        width: 26,
                        height: 26,
                        child: CircularProgressIndicator(
                          strokeWidth: 3,
                          color: text,
                        ),
                      )
                    else
                      Icon(
                        clockedIn ? Icons.logout : Icons.fingerprint,
                        size: 30,
                        color: text,
                      ),
                    const SizedBox(width: Gap.m),
                    Flexible(
                      child: Text(
                        busy ? busyLabel : label,
                        textAlign: TextAlign.center,
                        style: Theme.of(
                          context,
                        ).textTheme.headlineSmall?.copyWith(color: text),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
