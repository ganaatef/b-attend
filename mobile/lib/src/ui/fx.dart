import 'package:material_ui/material_ui.dart';

import 'theme.dart';

/// Ink background with a soft aurora glow, like the web hero (`.ba-ink` and
/// `.ba-aurora`). Static: the glow is drawn once and never animates.
class AuroraBackground extends StatelessWidget {
  const AuroraBackground({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [BrandColors.ink2, BrandColors.ink],
        ),
      ),
      child: Stack(
        fit: StackFit.expand,
        children: [
          const IgnorePointer(child: _AuroraGlow()),
          child,
        ],
      ),
    );
  }
}

class _AuroraGlow extends StatelessWidget {
  const _AuroraGlow();

  @override
  Widget build(BuildContext context) {
    Widget blob(AlignmentGeometry at, Color color, double opacity) => Align(
      alignment: at,
      child: FractionallySizedBox(
        widthFactor: 1.1,
        heightFactor: 0.6,
        child: DecoratedBox(
          decoration: BoxDecoration(
            gradient: RadialGradient(
              colors: [
                color.withValues(alpha: opacity),
                color.withValues(alpha: 0),
              ],
            ),
          ),
        ),
      ),
    );
    return Stack(
      fit: StackFit.expand,
      children: [
        blob(
          const AlignmentDirectional(-1.1, -1.15),
          BrandColors.glowBlue,
          0.55,
        ),
        blob(const AlignmentDirectional(1.2, -0.35), BrandColors.glowCyan, 0.3),
        blob(const AlignmentDirectional(0.2, 1.3), BrandColors.glowTeal, 0.2),
        // Faint grid, faded out towards the edges.
        ShaderMask(
          shaderCallback: (bounds) => RadialGradient(
            center: const Alignment(0, -0.3),
            radius: 0.8,
            colors: [Colors.white, Colors.white.withValues(alpha: 0)],
          ).createShader(bounds),
          child: const CustomPaint(
            painter: GridPainter(color: Color(0x0FFFFFFF), cell: 28),
          ),
        ),
      ],
    );
  }
}

/// Thin square grid, as on the web's `.ba-grid` and `.ba-map`.
class GridPainter extends CustomPainter {
  const GridPainter({required this.color, this.cell = 18});

  final Color color;
  final double cell;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..strokeWidth = 1;
    for (var x = 0.0; x <= size.width; x += cell) {
      canvas.drawLine(Offset(x, 0), Offset(x, size.height), paint);
    }
    for (var y = 0.0; y <= size.height; y += cell) {
      canvas.drawLine(Offset(0, y), Offset(size.width, y), paint);
    }
  }

  @override
  bool shouldRepaint(GridPainter oldDelegate) =>
      oldDelegate.color != color || oldDelegate.cell != cell;
}

/// Frosted card that floats over the ink background (`.ba-glass-card`).
class GlassCard extends StatelessWidget {
  const GlassCard({super.key, required this.child, this.padding});

  final Widget child;
  final EdgeInsetsGeometry? padding;

  @override
  Widget build(BuildContext context) {
    final brand = BrandTheme.of(context);
    return Container(
      padding: padding ?? const EdgeInsets.all(Gap.xl),
      decoration: BoxDecoration(
        color: brand.glassFill,
        borderRadius: BorderRadius.circular(Radii.xl),
        border: Border.all(color: brand.glassBorder),
        boxShadow: const [
          BoxShadow(color: Color(0x141E88E5), spreadRadius: 1),
          BoxShadow(
            color: Color(0xBF020817),
            blurRadius: 80,
            spreadRadius: -32,
            offset: Offset(0, 40),
          ),
          BoxShadow(
            color: Color(0x591E88E5),
            blurRadius: 60,
            spreadRadius: -10,
          ),
        ],
      ),
      child: child,
    );
  }
}

/// Elevated card for app pages (`.ba-surface`): white, hairline border and
/// a soft layered shadow.
class SurfaceCard extends StatelessWidget {
  const SurfaceCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(Gap.l),
    this.margin = const EdgeInsets.only(bottom: Gap.m),
    this.onTap,
    this.accent,
  });

  final Widget child;
  final EdgeInsetsGeometry padding;
  final EdgeInsetsGeometry margin;
  final VoidCallback? onTap;

  /// Optional colour for a thin bar on the card's start edge.
  final Color? accent;

  @override
  Widget build(BuildContext context) {
    final brand = BrandTheme.of(context);
    final scheme = Theme.of(context).colorScheme;
    final radius = BorderRadius.circular(Radii.l);
    Widget content = Padding(padding: padding, child: child);
    if (accent != null) {
      content = IntrinsicHeight(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Container(width: 4, color: accent),
            Expanded(child: content),
          ],
        ),
      );
    }
    return Padding(
      padding: margin,
      child: DecoratedBox(
        decoration: BoxDecoration(
          borderRadius: radius,
          boxShadow: brand.cardShadow,
        ),
        child: Material(
          color: scheme.surfaceContainerLow,
          shape: RoundedRectangleBorder(
            borderRadius: radius,
            side: BorderSide(color: brand.cardBorder),
          ),
          clipBehavior: Clip.antiAlias,
          child: onTap == null
              ? content
              : InkWell(onTap: onTap, child: content),
        ),
      ),
    );
  }
}

/// Shrinks its child a little while pressed. No motion when reduced.
class PressScale extends StatefulWidget {
  const PressScale({super.key, required this.child, this.enabled = true});

  final Widget child;
  final bool enabled;

  @override
  State<PressScale> createState() => _PressScaleState();
}

class _PressScaleState extends State<PressScale> {
  bool _down = false;

  void _set(bool down) {
    if (_down != down && mounted) setState(() => _down = down);
  }

  @override
  Widget build(BuildContext context) {
    final still = AppMotion.reduced(context) || !widget.enabled;
    return Listener(
      onPointerDown: (_) => _set(true),
      onPointerUp: (_) => _set(false),
      onPointerCancel: (_) => _set(false),
      child: AnimatedScale(
        scale: _down && !still ? 0.97 : 1,
        duration: still ? Duration.zero : AppMotion.fast,
        curve: AppMotion.standardCurve,
        child: widget.child,
      ),
    );
  }
}

/// Fades and slides its child in once, when first built. [index] staggers
/// items of a list. With reduced motion the child just appears.
class FadeSlideIn extends StatelessWidget {
  const FadeSlideIn({super.key, required this.child, this.index = 0});

  final Widget child;
  final int index;

  @override
  Widget build(BuildContext context) {
    if (AppMotion.reduced(context)) return child;
    final steps = index.clamp(0, 8);
    final delay = AppMotion.stagger * steps;
    final total = AppMotion.emphasized + delay;
    final start = delay.inMicroseconds / total.inMicroseconds;
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: 1),
      duration: total,
      curve: Interval(start, 1, curve: AppMotion.enterCurve),
      builder: (context, t, child) => Opacity(
        opacity: t,
        child: Transform.translate(
          offset: Offset(0, 14 * (1 - t)),
          child: child,
        ),
      ),
      child: child,
    );
  }
}

/// Gradient primary button with a blue glow (`.ba-btn-glow`).
class GradientButton extends StatelessWidget {
  const GradientButton({
    super.key,
    required this.onPressed,
    required this.child,
    this.gradient = BrandTheme.primaryGradient,
    this.glow = BrandColors.glowBlue,
    this.minHeight = 56,
    this.radius = Radii.m,
    this.textStyle,
  });

  final VoidCallback? onPressed;
  final Widget child;
  final Gradient gradient;
  final Color glow;
  final double minHeight;
  final double radius;
  final TextStyle? textStyle;

  @override
  Widget build(BuildContext context) {
    final enabled = onPressed != null;
    final shape = BorderRadius.circular(radius);
    final style = (textStyle ?? Theme.of(context).textTheme.titleMedium)
        ?.copyWith(color: Colors.white);
    return PressScale(
      enabled: enabled,
      child: AnimatedOpacity(
        opacity: enabled ? 1 : 0.72,
        duration: AppMotion.fast,
        child: DecoratedBox(
          decoration: BoxDecoration(
            borderRadius: shape,
            boxShadow: [
              BoxShadow(
                color: glow.withValues(alpha: enabled ? 0.55 : 0.2),
                blurRadius: 28,
                spreadRadius: -8,
                offset: const Offset(0, 10),
              ),
            ],
          ),
          child: Material(
            type: MaterialType.transparency,
            child: Ink(
              decoration: BoxDecoration(
                gradient: gradient,
                borderRadius: shape,
                border: Border.all(color: const Color(0x33FFFFFF)),
              ),
              child: InkWell(
                onTap: onPressed,
                borderRadius: shape,
                splashColor: Colors.white24,
                highlightColor: Colors.white10,
                child: ConstrainedBox(
                  constraints: BoxConstraints(minHeight: minHeight),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: Gap.l,
                      vertical: Gap.s,
                    ),
                    child: Center(
                      widthFactor: 1,
                      child: IconTheme.merge(
                        data: const IconThemeData(color: Colors.white),
                        child: DefaultTextStyle.merge(
                          style: style,
                          textAlign: TextAlign.center,
                          child: child,
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Small rounded label with an optional icon, tinted by [color].
class Pill extends StatelessWidget {
  const Pill({
    super.key,
    required this.label,
    this.icon,
    this.color,
    this.background,
  });

  final String label;
  final IconData? icon;
  final Color? color;
  final Color? background;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final fg = color ?? scheme.onSurfaceVariant;
    return Container(
      padding: const EdgeInsetsDirectional.fromSTEB(10, 5, 12, 5),
      decoration: BoxDecoration(
        color: background ?? fg.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            Icon(icon, size: 16, color: fg),
            const SizedBox(width: 6),
          ],
          Flexible(
            child: Text(
              label,
              style: Theme.of(context).textTheme.labelMedium?.copyWith(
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

/// Section title above a group of cards.
class SectionHeader extends StatelessWidget {
  const SectionHeader(this.title, {super.key, this.icon});

  final String title;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsetsDirectional.only(
        top: Gap.s,
        bottom: Gap.m,
        start: 2,
      ),
      child: Row(
        children: [
          if (icon != null) ...[
            Icon(icon, size: 20, color: theme.colorScheme.primary),
            const SizedBox(width: Gap.s),
          ],
          Expanded(
            child: Semantics(
              header: true,
              child: Text(title, style: theme.textTheme.titleMedium),
            ),
          ),
        ],
      ),
    );
  }
}

/// Friendly empty state: a tinted icon badge and a line of text.
class EmptyState extends StatelessWidget {
  const EmptyState({
    super.key,
    required this.icon,
    required this.message,
    this.compact = false,
  });

  final IconData icon;
  final String message;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final size = compact ? 56.0 : 76.0;
    return Padding(
      padding: EdgeInsets.symmetric(vertical: compact ? Gap.l : Gap.xxl),
      child: Column(
        children: [
          Container(
            width: size,
            height: size,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [
                  scheme.primary.withValues(alpha: 0.16),
                  BrandColors.glowCyan.withValues(alpha: 0.12),
                ],
              ),
              border: Border.all(color: scheme.primary.withValues(alpha: 0.18)),
            ),
            child: Icon(icon, size: size * 0.45, color: scheme.primary),
          ),
          const SizedBox(height: Gap.m),
          Text(
            message,
            textAlign: TextAlign.center,
            style: theme.textTheme.bodyLarge?.copyWith(
              color: scheme.onSurfaceVariant,
            ),
          ),
        ],
      ),
    );
  }
}

/// Horizontal padding that keeps content in a readable column on tablets.
EdgeInsetsDirectional pagePadding(
  BuildContext context, {
  double top = Gap.l,
  double bottom = Gap.xxl,
}) {
  final width = MediaQuery.sizeOf(context).width;
  final side = width > 600 ? (width - 560) / 2 : Gap.page;
  return EdgeInsetsDirectional.fromSTEB(side, top, side, bottom);
}
