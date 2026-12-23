import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import 'app_scope.dart';
import 'fx.dart';
import 'theme.dart';

/// Switches between Arabic and English. Shows the other language's name.
class LanguageButton extends StatelessWidget {
  const LanguageButton({super.key, this.color});

  /// Text colour, e.g. white over the login screen's dark background.
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return TextButton.icon(
      key: const Key('language.toggle'),
      style: color == null
          ? null
          : TextButton.styleFrom(foregroundColor: color),
      onPressed: () => AppScope.of(context).locale.toggle(),
      icon: const Icon(Icons.translate),
      label: Text(l.switchLanguage),
    );
  }
}

/// Full-width primary button, at least 54dp high.
class BigButton extends StatelessWidget {
  const BigButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.busy = false,
    this.icon,
  });

  final String label;
  final VoidCallback? onPressed;
  final bool busy;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    return MergeSemantics(
      child: Semantics(
        button: true,
        enabled: !busy && onPressed != null,
        child: SolidButton(
          onPressed: busy ? null : onPressed,
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (busy)
                const SizedBox(
                  width: 20,
                  height: 20,
                  child: CircularProgressIndicator(strokeWidth: 2.5),
                )
              else if (icon != null)
                Icon(icon, size: 20),
              if (busy || icon != null) const SizedBox(width: Gap.s),
              Flexible(child: Text(label)),
            ],
          ),
        ),
      ),
    );
  }
}

class ErrorBanner extends StatelessWidget {
  const ErrorBanner({super.key, required this.message, this.action});

  final String message;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Container(
      padding: const EdgeInsetsDirectional.fromSTEB(14, 14, 14, 10),
      decoration: BoxDecoration(
        color: scheme.errorContainer,
        borderRadius: BorderRadius.circular(Radii.m),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(Icons.error_outline, color: scheme.onErrorContainer),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  message,
                  style: TextStyle(
                    color: scheme.onErrorContainer,
                    fontWeight: FontWeight.w500,
                  ),
                ),
              ),
            ],
          ),
          if (action != null)
            Align(alignment: AlignmentDirectional.centerEnd, child: action)
          else
            const SizedBox(height: 4),
        ],
      ),
    );
  }
}

/// A state in a word, on a tint of its colour.
class StatusChip extends StatelessWidget {
  const StatusChip({super.key, required this.label, required this.color});

  final String label;
  final Color color;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
    decoration: BoxDecoration(
      color: readable(context, color).withValues(alpha: 0.11),
      borderRadius: BorderRadius.circular(Radii.s),
    ),
    child: Text(
      label,
      style: Theme.of(context).textTheme.labelMedium?.copyWith(
        color: readable(context, color),
        fontWeight: FontWeight.w700,
      ),
    ),
  );
}

/// Lightens a state colour picked for paper so it still reads at night.
Color readable(BuildContext context, Color color) {
  if (Theme.of(context).brightness == Brightness.light) return color;
  final hsl = HSLColor.fromColor(color);
  return hsl.lightness >= 0.62
      ? color
      : hsl
            .withLightness(0.7)
            .withSaturation(math.min(hsl.saturation, 0.6))
            .toColor();
}

/// Status colours shared by the requests screens; AA in both themes.
Color approvedColor(BuildContext context) => BrandTheme.of(context).success;

Color pendingColor(BuildContext context) => BrandTheme.of(context).warning;

/// Generic loading / error / content switcher for a Future.
class AsyncBody<T> extends StatelessWidget {
  const AsyncBody({
    super.key,
    required this.snapshot,
    required this.builder,
    required this.onRetry,
    required this.errorText,
  });

  final AsyncSnapshot<T> snapshot;
  final Widget Function(T data) builder;
  final VoidCallback onRetry;
  final String Function(Object error) errorText;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    if (snapshot.hasData) return builder(snapshot.data as T);
    if (snapshot.hasError) {
      return ListView(
        padding: pagePadding(context, top: Gap.xl),
        children: [
          ErrorBanner(
            message: errorText(snapshot.error!),
            action: TextButton(onPressed: onRetry, child: Text(l.retry)),
          ),
        ],
      );
    }
    return const _Loading();
  }
}

/// The page's shape while its content is on the way.
class _Loading extends StatelessWidget {
  const _Loading();

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Semantics(
      label: MaterialLocalizations.of(context).refreshIndicatorSemanticLabel,
      child: ListView(
        physics: const NeverScrollableScrollPhysics(),
        padding: pagePadding(context, top: Gap.m),
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(2),
            child: LinearProgressIndicator(
              minHeight: 3,
              backgroundColor: scheme.surfaceContainerHighest,
            ),
          ),
          const SizedBox(height: Gap.l),
          for (final height in const [150.0, 84.0, 84.0, 84.0])
            Container(
              height: height,
              margin: const EdgeInsets.only(bottom: Gap.m),
              decoration: BoxDecoration(
                color: scheme.surfaceContainerLow,
                borderRadius: BorderRadius.circular(Radii.l),
              ),
            ),
        ],
      ),
    );
  }
}
