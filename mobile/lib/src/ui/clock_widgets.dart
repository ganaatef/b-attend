import 'dart:async';
import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

import 'fx.dart';
import 'messages.dart';
import 'theme.dart';

/// Where the employee was against the branch geofence. Only the server
/// knows this, from a punch; before one there is nothing to show.
enum GeofenceStatus { unknown, inside, outside }

/// Runs a [AppMotion.pulseCount]-times pulse on [controller] unless the
/// system asks for reduced motion. Never loops forever, so screens settle.
void _startPulse(BuildContext context, AnimationController controller) {
  if (AppMotion.reduced(context)) {
    controller.value = 0;
    return;
  }
  controller
    ..value = 0
    ..repeat(count: AppMotion.pulseCount);
}

/// A drawn map (no tiles) with the branch geofence, the branch pin and,
/// when a punch told us, where the employee was.
class GeofenceMap extends StatefulWidget {
  const GeofenceMap({
    super.key,
    required this.status,
    required this.semanticLabel,
  });

  final GeofenceStatus status;

  /// Read by screen readers in place of the drawing.
  final String semanticLabel;

  @override
  State<GeofenceMap> createState() => _GeofenceMapState();
}

class _GeofenceMapState extends State<GeofenceMap>
    with SingleTickerProviderStateMixin {
  late final AnimationController _pulse = AnimationController(
    vsync: this,
    duration: AppMotion.pulse,
  );
  bool _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!_started) {
      _started = true;
      _startPulse(context, _pulse);
    } else if (AppMotion.reduced(context) && _pulse.isAnimating) {
      _pulse
        ..stop()
        ..value = 0;
    }
  }

  @override
  void didUpdateWidget(GeofenceMap oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.status != widget.status) _startPulse(context, _pulse);
  }

  @override
  void dispose() {
    _pulse.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final brand = BrandTheme.of(context);
    final scheme = Theme.of(context).colorScheme;
    final dark = Theme.of(context).brightness == Brightness.dark;
    final dotColor = switch (widget.status) {
      GeofenceStatus.outside => brand.warning,
      _ => BrandColors.glowBlue,
    };
    return Semantics(
      key: Key('geofence.${widget.status.name}'),
      image: true,
      label: widget.semanticLabel,
      child: ExcludeSemantics(
        child: ClipRRect(
          borderRadius: BorderRadius.circular(18),
          child: DecoratedBox(
            decoration: BoxDecoration(
              color: brand.map,
              border: Border.all(color: brand.cardBorder),
              borderRadius: BorderRadius.circular(18),
            ),
            child: LayoutBuilder(
              builder: (context, constraints) {
                final size = constraints.biggest;
                final radius = math.min(size.width, size.height) * 0.36;
                return Stack(
                  fit: StackFit.expand,
                  children: [
                    CustomPaint(
                      painter: _StreetsPainter(
                        grid: brand.mapLines,
                        road: dark
                            ? const Color(0x24FFFFFF)
                            : const Color(0xE6FFFFFF),
                        park: dark
                            ? const Color(0x3334D399)
                            : const Color(0xB3A7F3D0),
                        water: dark
                            ? const Color(0x3338BDF8)
                            : const Color(0xCCBAE6FD),
                      ),
                    ),
                    RepaintBoundary(
                      child: CustomPaint(
                        painter: _GeofencePainter(
                          pulse: _pulse,
                          radius: radius,
                          color: scheme.primary,
                        ),
                      ),
                    ),
                    if (widget.status != GeofenceStatus.unknown)
                      Center(
                        child: Transform.translate(
                          offset: widget.status == GeofenceStatus.inside
                              ? Offset(radius * 0.45, radius * 0.4)
                              : Offset(radius * 1.1, radius * 0.75),
                          child: _UserDot(
                            key: const Key('geofence.you'),
                            color: dotColor,
                          ),
                        ),
                      ),
                    const Align(
                      alignment: Alignment(0, -0.18),
                      child: _BranchPin(),
                    ),
                  ],
                );
              },
            ),
          ),
        ),
      ),
    );
  }
}

class _BranchPin extends StatelessWidget {
  const _BranchPin();

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          width: 30,
          height: 30,
          decoration: BoxDecoration(
            color: BrandColors.navy,
            shape: BoxShape.circle,
            border: Border.all(color: Colors.white, width: 2),
            boxShadow: [
              BoxShadow(
                color: BrandColors.navy.withValues(alpha: 0.4),
                blurRadius: 10,
                offset: const Offset(0, 4),
              ),
            ],
          ),
          child: const Icon(Icons.storefront, size: 16, color: Colors.white),
        ),
        Transform.translate(
          offset: const Offset(0, -3),
          child: Transform.rotate(
            angle: math.pi / 4,
            child: Container(width: 8, height: 8, color: BrandColors.navy),
          ),
        ),
      ],
    );
  }
}

class _UserDot extends StatelessWidget {
  const _UserDot({super.key, required this.color});

  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 14,
      height: 14,
      decoration: BoxDecoration(
        color: color,
        shape: BoxShape.circle,
        border: Border.all(color: Colors.white, width: 2.5),
        boxShadow: [
          BoxShadow(
            color: color.withValues(alpha: 0.5),
            blurRadius: 8,
            spreadRadius: 2,
          ),
        ],
      ),
    );
  }
}

/// Roads, a park and a pond on a faint grid, like the web's `.ba-map`.
class _StreetsPainter extends CustomPainter {
  const _StreetsPainter({
    required this.grid,
    required this.road,
    required this.park,
    required this.water,
  });

  final Color grid;
  final Color road;
  final Color park;
  final Color water;

  @override
  void paint(Canvas canvas, Size size) {
    GridPainter(color: grid, cell: 16).paint(canvas, size);
    final w = size.width;
    final h = size.height;
    final blocks = Paint()..color = park;
    canvas.drawRRect(
      RRect.fromLTRBR(
        w * 0.06,
        h * 0.06,
        w * 0.3,
        h * 0.24,
        const Radius.circular(6),
      ),
      blocks,
    );
    canvas.drawRRect(
      RRect.fromLTRBR(
        w * 0.7,
        h * 0.78,
        w * 0.94,
        h * 0.93,
        const Radius.circular(6),
      ),
      Paint()..color = water,
    );
    final roads = Paint()
      ..color = road
      ..strokeCap = StrokeCap.round;
    canvas.drawLine(
      Offset(-w * 0.1, h * 0.42),
      Offset(w * 1.1, h * 0.2),
      roads..strokeWidth = 9,
    );
    canvas.drawLine(
      Offset(w * 0.62, -h * 0.1),
      Offset(w * 0.4, h * 1.1),
      roads..strokeWidth = 8,
    );
    canvas.drawLine(
      Offset(-w * 0.1, h * 0.8),
      Offset(w * 1.1, h * 0.92),
      roads..strokeWidth = 5,
    );
  }

  @override
  bool shouldRepaint(_StreetsPainter oldDelegate) =>
      oldDelegate.grid != grid ||
      oldDelegate.road != road ||
      oldDelegate.park != park ||
      oldDelegate.water != water;
}

/// The geofence: a tinted disc with a dashed edge and two expanding rings.
class _GeofencePainter extends CustomPainter {
  _GeofencePainter({
    required this.pulse,
    required this.radius,
    required this.color,
  }) : super(repaint: pulse);

  final Animation<double> pulse;
  final double radius;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final center = size.center(Offset.zero);
    // Two rings half a period apart; nothing drawn when the pulse rests.
    if (pulse.value > 0 && pulse.value < 1) {
      for (final phase in const [0.0, 0.5]) {
        final t = (pulse.value + phase) % 1;
        final ring = Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2
          ..color = color.withValues(alpha: 0.5 * (1 - t));
        canvas.drawCircle(center, radius * (0.7 + 0.6 * t), ring);
      }
    }
    canvas.drawCircle(
      center,
      radius,
      Paint()..color = color.withValues(alpha: 0.1),
    );
    final edge = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2
      ..color = color.withValues(alpha: 0.7);
    const dashes = 28;
    const sweep = 2 * math.pi / dashes;
    for (var i = 0; i < dashes; i++) {
      canvas.drawArc(
        Rect.fromCircle(center: center, radius: radius),
        i * sweep,
        sweep * 0.55,
        false,
        edge,
      );
    }
  }

  @override
  bool shouldRepaint(_GeofencePainter oldDelegate) =>
      oldDelegate.radius != radius || oldDelegate.color != color;
}

/// "Inside / outside the branch area" under the map; neutral until a punch
/// tells us.
class GeofencePill extends StatelessWidget {
  const GeofencePill({super.key, required this.status, required this.label});

  final GeofenceStatus status;
  final String label;

  @override
  Widget build(BuildContext context) {
    final brand = BrandTheme.of(context);
    final scheme = Theme.of(context).colorScheme;
    final (icon, fg, bg) = switch (status) {
      GeofenceStatus.inside => (
        Icons.check_circle,
        brand.onSuccessContainer,
        brand.successContainer,
      ),
      GeofenceStatus.outside => (
        Icons.wrong_location,
        brand.onWarningContainer,
        brand.warningContainer,
      ),
      GeofenceStatus.unknown => (
        Icons.my_location,
        scheme.onPrimaryContainer,
        scheme.primaryContainer,
      ),
    };
    return AnimatedContainer(
      key: const Key('geofence.pill'),
      duration: AppMotion.reduced(context) ? Duration.zero : AppMotion.standard,
      curve: AppMotion.standardCurve,
      padding: const EdgeInsetsDirectional.fromSTEB(10, 8, 12, 8),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(Radii.m),
      ),
      child: Row(
        children: [
          Icon(icon, size: 18, color: fg),
          const SizedBox(width: Gap.s),
          Expanded(
            child: Text(
              label,
              style: Theme.of(context).textTheme.labelLarge?.copyWith(
                color: fg,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// The phone's time, updated on the minute.
class LiveClock extends StatefulWidget {
  const LiveClock({super.key, this.style});

  final TextStyle? style;

  @override
  State<LiveClock> createState() => _LiveClockState();
}

class _LiveClockState extends State<LiveClock> {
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
  Widget build(BuildContext context) {
    final locale = Localizations.localeOf(context).toLanguageTag();
    return FittedBox(
      fit: BoxFit.scaleDown,
      alignment: AlignmentDirectional.centerStart,
      child: Text(formatTime(locale, _now), style: widget.style, maxLines: 1),
    );
  }
}

/// The big clock-in / clock-out button: brand gradient, glow, a few soft
/// pulses when it appears or changes state, and a press scale.
class ClockActionButton extends StatefulWidget {
  const ClockActionButton({
    super.key,
    required this.clockedIn,
    required this.busy,
    required this.label,
    required this.onPressed,
  });

  final bool clockedIn;
  final bool busy;
  final String label;
  final VoidCallback onPressed;

  @override
  State<ClockActionButton> createState() => _ClockActionButtonState();
}

class _ClockActionButtonState extends State<ClockActionButton>
    with SingleTickerProviderStateMixin {
  late final AnimationController _pulse = AnimationController(
    vsync: this,
    duration: AppMotion.pulse,
  );
  bool _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!_started) {
      _started = true;
      _startPulse(context, _pulse);
    } else if (AppMotion.reduced(context) && _pulse.isAnimating) {
      _pulse
        ..stop()
        ..value = 0;
    }
  }

  @override
  void didUpdateWidget(ClockActionButton oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.busy && _pulse.isAnimating) {
      _pulse
        ..stop()
        ..value = 0;
    } else if (oldWidget.clockedIn != widget.clockedIn ||
        (oldWidget.busy && !widget.busy)) {
      _startPulse(context, _pulse);
    }
  }

  @override
  void dispose() {
    _pulse.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final reduced = AppMotion.reduced(context);
    final duration = reduced ? Duration.zero : AppMotion.emphasized;
    final glow = widget.clockedIn
        ? const Color(0xFFEA580C)
        : BrandColors.glowBlue;
    final gradient = widget.clockedIn
        ? BrandTheme.clockOutGradient
        : BrandTheme.primaryGradient;
    final radius = BorderRadius.circular(Radii.xl);
    final textStyle = Theme.of(context).textTheme.headlineSmall?.copyWith(
      color: Colors.white,
      fontWeight: FontWeight.w800,
    );

    final content = AnimatedSwitcher(
      duration: duration,
      switchInCurve: AppMotion.enterCurve,
      transitionBuilder: (child, animation) => FadeTransition(
        opacity: animation,
        child: ScaleTransition(
          scale: Tween<double>(begin: 0.85, end: 1).animate(animation),
          child: child,
        ),
      ),
      child: widget.busy
          ? const SizedBox(
              key: ValueKey('busy'),
              width: 30,
              height: 30,
              child: CircularProgressIndicator(
                strokeWidth: 3,
                color: Colors.white,
              ),
            )
          : Row(
              key: ValueKey(widget.clockedIn),
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(
                  widget.clockedIn ? Icons.logout : Icons.fingerprint,
                  size: 34,
                  color: Colors.white,
                ),
                const SizedBox(width: Gap.m),
                Flexible(
                  child: Text(
                    widget.label,
                    textAlign: TextAlign.center,
                    style: textStyle,
                  ),
                ),
              ],
            ),
    );

    return Stack(
      clipBehavior: Clip.none,
      children: [
        Positioned.fill(
          child: IgnorePointer(
            child: _PulseRings(pulse: _pulse, color: glow, radius: Radii.xl),
          ),
        ),
        PressScale(
          enabled: !widget.busy,
          child: MergeSemantics(
            child: Semantics(
              button: true,
              enabled: !widget.busy,
              child: AnimatedContainer(
                key: const Key('clock.button'),
                duration: duration,
                curve: AppMotion.standardCurve,
                constraints: const BoxConstraints(minHeight: 96),
                decoration: BoxDecoration(
                  gradient: gradient,
                  borderRadius: radius,
                  border: Border.all(color: const Color(0x33FFFFFF)),
                  boxShadow: [
                    BoxShadow(
                      color: glow.withValues(alpha: widget.busy ? 0.25 : 0.55),
                      blurRadius: 32,
                      spreadRadius: -6,
                      offset: const Offset(0, 12),
                    ),
                  ],
                ),
                child: Material(
                  type: MaterialType.transparency,
                  child: InkWell(
                    borderRadius: radius,
                    splashColor: Colors.white24,
                    highlightColor: Colors.white10,
                    onTap: widget.busy ? null : widget.onPressed,
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(minHeight: 96),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: Gap.xl,
                          vertical: Gap.l,
                        ),
                        child: Center(child: content),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }
}

/// Soft rounded rings that grow out of the clock button and fade.
class _PulseRings extends StatelessWidget {
  const _PulseRings({
    required this.pulse,
    required this.color,
    required this.radius,
  });

  final Animation<double> pulse;
  final Color color;
  final double radius;

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: pulse,
      builder: (context, _) {
        final v = pulse.value;
        if (v <= 0 || v >= 1) return const SizedBox.shrink();
        return Stack(
          clipBehavior: Clip.none,
          fit: StackFit.expand,
          children: [
            for (final phase in const [0.0, 0.5])
              Builder(
                builder: (context) {
                  final t = (v + phase) % 1;
                  return Transform.scale(
                    scaleX: 1 + 0.06 * t,
                    scaleY: 1 + 0.28 * t,
                    child: DecoratedBox(
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(radius),
                        border: Border.all(
                          color: color.withValues(alpha: 0.45 * (1 - t)),
                          width: 2,
                        ),
                      ),
                    ),
                  );
                },
              ),
          ],
        );
      },
    );
  }
}
