import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import 'theme.dart';

/// A white sheet lying on the page. [accent] draws a bar at the start.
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

  /// Only the vertical part is used: the sides are the same on every sheet.
  final EdgeInsetsGeometry padding;
  final EdgeInsetsGeometry margin;
  final VoidCallback? onTap;
  final Color? accent;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final inset = padding.resolve(Directionality.of(context));
    Widget content = Padding(
      padding: EdgeInsets.fromLTRB(Gap.l, inset.top, Gap.l, inset.bottom),
      child: child,
    );
    if (accent != null) {
      content = DecoratedBox(
        decoration: BoxDecoration(
          border: BorderDirectional(
            start: BorderSide(color: accent!, width: 4),
          ),
        ),
        child: content,
      );
    }
    final shape = BorderRadius.circular(Radii.l);
    return Padding(
      padding: margin,
      child: DecoratedBox(
        decoration: BoxDecoration(
          borderRadius: shape,
          boxShadow: sheetShadow(context),
        ),
        child: Material(
          color: scheme.surfaceContainerLow,
          borderRadius: shape,
          clipBehavior: Clip.antiAlias,
          child: ListTileTheme.merge(
            contentPadding: EdgeInsets.zero,
            child: onTap == null
                ? content
                : InkWell(onTap: onTap, child: content),
          ),
        ),
      ),
    );
  }
}

/// The soft navy shadow that lifts a sheet off the page; none at night.
List<BoxShadow> sheetShadow(BuildContext context) =>
    Theme.of(context).brightness == Brightness.dark
    ? const []
    : const [
        BoxShadow(
          color: Color(0x0A10233B),
          blurRadius: 2,
          offset: Offset(0, 1),
        ),
        BoxShadow(
          color: Color(0x0F10233B),
          blurRadius: 24,
          offset: Offset(0, 8),
        ),
      ];

final _nightTheme = buildAppTheme(Brightness.dark);

/// The midnight panel that opens a main page. What is inside uses the night
/// colours in both modes.
class NightPanel extends StatelessWidget {
  const NightPanel({
    super.key,
    required this.child,
    required this.padding,
    required this.borderRadius,
  });

  final Widget child;
  final EdgeInsetsGeometry padding;
  final BorderRadius borderRadius;

  @override
  Widget build(BuildContext context) => Theme(
    data: _nightTheme,
    // White status bar icons where the panel runs under them.
    child: AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Material(
        color: BrandColors.night,
        borderRadius: borderRadius,
        textStyle: _nightTheme.textTheme.bodyMedium,
        child: Padding(padding: padding, child: child),
      ),
    ),
  );
}

/// An icon in a small tinted square.
class IconTile extends StatelessWidget {
  const IconTile(this.icon, {super.key});

  final IconData icon;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Container(
      width: 42,
      height: 42,
      decoration: BoxDecoration(
        color: scheme.primaryContainer,
        borderRadius: BorderRadius.circular(Radii.m),
      ),
      child: Icon(icon, size: 22, color: scheme.onPrimaryContainer),
    );
  }
}

/// The page's one main action: a solid block with its words in the middle.
class SolidButton extends StatelessWidget {
  const SolidButton({super.key, required this.onPressed, required this.child});

  final VoidCallback? onPressed;
  final Widget child;

  @override
  Widget build(BuildContext context) => FilledButton(
    style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(54)),
    onPressed: onPressed,
    child: child,
  );
}

/// A short coloured word or two, with an optional icon: a state or a count.
class Pill extends StatelessWidget {
  const Pill({super.key, required this.label, this.icon, this.color});

  final String label;
  final IconData? icon;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final fg = color ?? scheme.onSurfaceVariant;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (icon != null) ...[
          Icon(icon, size: 16, color: fg),
          const SizedBox(width: Gap.xs),
        ],
        Flexible(
          child: Text(
            label,
            style: Theme.of(context).textTheme.labelMedium?.copyWith(
              color: fg,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
      ],
    );
  }
}

/// A group's title.
class SectionHeader extends StatelessWidget {
  const SectionHeader(this.title, {super.key, this.trailing});

  final String title;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: Gap.m, bottom: Gap.m),
    child: Row(
      children: [
        Expanded(
          child: Semantics(
            header: true,
            child: Text(title, style: Theme.of(context).textTheme.titleLarge),
          ),
        ),
        ?trailing,
      ],
    ),
  );
}

/// Nothing here yet: says so in a sentence and, where there is one, offers
/// the way to add the first.
class EmptyState extends StatelessWidget {
  const EmptyState({
    super.key,
    required this.message,
    this.compact = false,
    this.action,
  });

  final String message;
  final bool compact;
  final Widget? action;

  @override
  Widget build(BuildContext context) => SurfaceCard(
    padding: EdgeInsets.symmetric(vertical: compact ? Gap.l : Gap.xxl),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          message,
          style: Theme.of(context).textTheme.bodyLarge?.copyWith(
            color: Theme.of(context).colorScheme.onSurfaceVariant,
          ),
        ),
        if (action != null) ...[const SizedBox(height: Gap.m), action!],
      ],
    ),
  );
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
