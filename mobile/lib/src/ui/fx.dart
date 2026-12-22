import 'package:material_ui/material_ui.dart';

import 'theme.dart';

/// One ruled entry on a page: no box, no shadow, a hairline under it. Text
/// lines up with the page's headings. [accent] draws a bar at the start.
class SurfaceCard extends StatelessWidget {
  const SurfaceCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(Gap.l),
    this.margin = EdgeInsets.zero,
    this.onTap,
    this.accent,
  });

  final Widget child;

  /// Only the vertical part is used: entries run the full column.
  final EdgeInsetsGeometry padding;
  final EdgeInsetsGeometry margin;
  final VoidCallback? onTap;
  final Color? accent;

  @override
  Widget build(BuildContext context) {
    final inset = padding.resolve(Directionality.of(context));
    Widget content = Padding(
      padding: EdgeInsets.only(top: inset.top, bottom: inset.bottom),
      child: child,
    );
    if (accent != null) {
      content = IntrinsicHeight(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Container(width: 3, color: accent),
            const SizedBox(width: Gap.m),
            Expanded(child: content),
          ],
        ),
      );
    }
    return Padding(
      padding: margin,
      child: DecoratedBox(
        decoration: BoxDecoration(
          border: Border(
            bottom: BorderSide(color: BrandTheme.of(context).rule),
          ),
        ),
        child: Material(
          type: MaterialType.transparency,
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

/// A group's title. The rule under it starts the list.
class SectionHeader extends StatelessWidget {
  const SectionHeader(this.title, {super.key, this.trailing});

  final String title;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.only(top: Gap.l, bottom: Gap.s),
    decoration: BoxDecoration(
      border: Border(
        bottom: BorderSide(
          color: Theme.of(context).colorScheme.onSurface,
          width: 1.5,
        ),
      ),
    ),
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
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.symmetric(vertical: compact ? Gap.m : Gap.xxl),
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
