import 'dart:async';
import 'dart:math' as math;

import 'package:intl/intl.dart' show DateFormat;
import 'package:material_ui/material_ui.dart';

import 'theme.dart';

/// Where the employee was against the branch geofence. Only the server
/// knows this, from a punch; before one there is nothing to show.
enum GeofenceStatus { unknown, inside, outside }

/// The day as the sky sees it: the sun (or the moon) crosses an arc from the
/// start of the shift to its end, and what was worked glows behind it. Without
/// a shift the arc is the whole day, from midnight to midnight.
class DaySky extends StatelessWidget {
  const DaySky({
    super.key,
    required this.now,
    required this.semanticLabel,
    required this.child,
    this.shiftStart,
    this.shiftEnd,
    this.clockIn,
    this.clockOut,
  });

  final DateTime now;
  final DateTime? shiftStart;
  final DateTime? shiftEnd;
  final DateTime? clockIn;

  /// Null while still on the clock: the glow runs up to [now].
  final DateTime? clockOut;

  /// Read by screen readers in place of the drawing.
  final String semanticLabel;

  /// The time and date, inside the arc.
  final Widget child;

  /// Where the arc begins and ends.
  static (DateTime, DateTime) window({
    required DateTime now,
    DateTime? shiftStart,
    DateTime? shiftEnd,
    DateTime? clockIn,
    DateTime? clockOut,
  }) {
    if (shiftStart == null || shiftEnd == null) {
      final midnight = DateTime(now.year, now.month, now.day);
      return (midnight, DateTime(now.year, now.month, now.day + 1));
    }
    var from = shiftStart;
    var to = shiftEnd;
    if (clockIn != null && clockIn.isBefore(from)) from = clockIn;
    final last = clockOut ?? (clockIn == null ? null : now);
    if (last != null && last.isAfter(to)) to = last;
    return (from, to);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final locale = Localizations.localeOf(context).toLanguageTag();
    final (from, to) = window(
      now: now,
      shiftStart: shiftStart,
      shiftEnd: shiftEnd,
      clockIn: clockIn,
      clockOut: clockOut,
    );
    final ends = theme.textTheme.labelMedium?.copyWith(
      color: scheme.onSurfaceVariant,
    );
    return Column(
      children: [
        LayoutBuilder(
          builder: (context, box) {
            final width = math.min(box.maxWidth, 420.0);
            return Center(
              child: SizedBox(
                width: width,
                height: width * 0.54,
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    Semantics(
                      key: const Key('home.sky'),
                      image: true,
                      label: semanticLabel,
                      child: TweenAnimationBuilder<double>(
                        tween: Tween(begin: 0, end: 1),
                        duration: AppMotion.reduced(context)
                            ? Duration.zero
                            : const Duration(milliseconds: 1100),
                        curve: Curves.easeOutCubic,
                        builder: (context, reveal, _) => CustomPaint(
                          painter: _DaySkyPainter(
                            from: from,
                            to: to,
                            now: now,
                            worked: clockIn == null
                                ? null
                                : (clockIn!, clockOut ?? now),
                            reveal: reveal,
                            rtl:
                                Directionality.of(context) == TextDirection.rtl,
                            track: scheme.outline,
                            glow: BrandTheme.of(context).now,
                            moon: scheme.onSurface,
                            ground: BrandColors.night,
                          ),
                        ),
                      ),
                    ),
                    Align(
                      alignment: Alignment.bottomCenter,
                      child: SizedBox(width: width * 0.66, child: child),
                    ),
                  ],
                ),
              ),
            );
          },
        ),
        const SizedBox(height: Gap.s),
        ExcludeSemantics(
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(DateFormat.jm(locale).format(from), style: ends),
                  Text(DateFormat.jm(locale).format(to), style: ends),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }
}

class _DaySkyPainter extends CustomPainter {
  const _DaySkyPainter({
    required this.from,
    required this.to,
    required this.now,
    required this.worked,
    required this.reveal,
    required this.rtl,
    required this.track,
    required this.glow,
    required this.moon,
    required this.ground,
  });

  final DateTime from;
  final DateTime to;
  final DateTime now;
  final (DateTime, DateTime)? worked;

  /// 0 to 1 while the arc is first drawn.
  final double reveal;
  final bool rtl;
  final Color track;
  final Color glow;
  final Color moon;
  final Color ground;

  /// Same sky every night: x, y and size, as parts of the panel.
  static const _stars = [
    (0.07, 0.10, 1.2),
    (0.16, 0.30, 0.8),
    (0.24, 0.05, 1.0),
    (0.34, 0.36, 0.7),
    (0.42, 0.22, 1.1),
    (0.55, 0.30, 0.8),
    (0.63, 0.20, 1.3),
    (0.70, 0.40, 0.7),
    (0.78, 0.04, 0.9),
    (0.88, 0.16, 1.2),
    (0.95, 0.34, 0.8),
    (0.02, 0.46, 0.9),
  ];

  bool get _daylight => now.hour >= 6 && now.hour < 18;

  @override
  void paint(Canvas canvas, Size size) {
    const edge = 16.0;
    final radius = Size(size.width / 2 - edge, size.height - edge - 6);
    final centre = Offset(size.width / 2, size.height - 6);
    final oval = Rect.fromCenter(
      center: centre,
      width: radius.width * 2,
      height: radius.height * 2,
    );
    final total = math.max(1, to.difference(from).inSeconds);
    double part(DateTime at) =>
        (at.difference(from).inSeconds / total).clamp(0.0, 1.0);
    // 0 is the start of the day: on the right in Arabic.
    Offset at(double t) {
      final angle = math.pi * (rtl ? t : 1 - t);
      return centre +
          Offset(
            math.cos(angle) * radius.width,
            -math.sin(angle) * radius.height,
          );
    }

    if (!_daylight) {
      for (final (x, y, r) in _stars) {
        canvas.drawCircle(
          Offset(x * size.width, y * size.height),
          r,
          Paint()..color = moon.withValues(alpha: 0.55 * reveal),
        );
      }
    }

    // The way ahead: a dot for every step.
    const steps = 48;
    for (var i = 0; i <= steps; i++) {
      canvas.drawCircle(
        at(i / steps),
        i % 12 == 0 ? 2.2 : 1.2,
        Paint()..color = track.withValues(alpha: i % 12 == 0 ? 0.95 : 0.6),
      );
    }

    // What was worked.
    final span = worked;
    if (span != null) {
      final a = part(span.$1);
      final b = a + (part(span.$2) - a) * reveal;
      final sweep = math.max(0.004, b - a) * math.pi;
      final startAngle = rtl ? -a * math.pi : math.pi + a * math.pi;
      final signed = rtl ? -sweep : sweep;
      for (final (width, alpha) in const [(18.0, 0.16), (7.0, 1.0)]) {
        canvas.drawArc(
          oval,
          startAngle,
          signed,
          false,
          Paint()
            ..style = PaintingStyle.stroke
            ..strokeCap = StrokeCap.round
            ..strokeWidth = width
            ..color = glow.withValues(alpha: alpha),
        );
      }
    }

    final spot = at(part(now) * (worked == null ? reveal : 1));
    final light = _daylight ? glow : moon;
    canvas.drawCircle(
      spot,
      34,
      Paint()
        ..shader = RadialGradient(
          colors: [
            light.withValues(alpha: 0.38 * reveal),
            light.withValues(alpha: 0),
          ],
        ).createShader(Rect.fromCircle(center: spot, radius: 34)),
    );
    if (_daylight) {
      final ray = Paint()
        ..color = light
        ..strokeWidth = 2
        ..strokeCap = StrokeCap.round;
      for (var i = 0; i < 8; i++) {
        final way = Offset.fromDirection(i * math.pi / 4);
        canvas.drawLine(spot + way * 12, spot + way * 15, ray);
      }
      canvas.drawCircle(spot, 8.5, Paint()..color = light);
    } else {
      // Nothing shows through the dark side.
      canvas.drawCircle(spot, 10.5, Paint()..color = ground);
      final disc = Path()..addOval(Rect.fromCircle(center: spot, radius: 11));
      final bite = Path()
        ..addOval(
          Rect.fromCircle(center: spot + const Offset(5.5, -4), radius: 9.5),
        );
      canvas.drawPath(
        Path.combine(PathOperation.difference, disc, bite),
        Paint()..color = light,
      );
    }
  }

  @override
  bool shouldRepaint(_DaySkyPainter old) =>
      old.from != from ||
      old.to != to ||
      old.now != now ||
      old.worked != worked ||
      old.reveal != reveal ||
      old.rtl != rtl ||
      old.glow != glow ||
      old.moon != moon ||
      old.ground != ground;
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
