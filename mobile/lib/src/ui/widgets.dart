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

/// Full-width primary button with a minimum 56dp height: the blue
/// gradient with a soft glow, like the web's primary buttons.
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
        child: GradientButton(
          onPressed: busy ? null : onPressed,
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (busy)
                const SizedBox(
                  width: 20,
                  height: 20,
                  child: CircularProgressIndicator(
                    strokeWidth: 2.5,
                    color: Colors.white,
                  ),
                )
              else
                Icon(icon ?? Icons.arrow_forward, size: 22),
              const SizedBox(width: Gap.s),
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
        border: Border.all(color: scheme.error.withValues(alpha: 0.25)),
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

/// A request's status as a small tinted pill with a leading dot.
class StatusChip extends StatelessWidget {
  const StatusChip({super.key, required this.label, required this.color});

  final String label;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsetsDirectional.fromSTEB(8, 4, 10, 4),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: color.withValues(alpha: 0.35)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 7,
            height: 7,
            decoration: BoxDecoration(color: color, shape: BoxShape.circle),
          ),
          const SizedBox(width: 6),
          Flexible(
            child: Text(
              label,
              style: Theme.of(context).textTheme.labelMedium?.copyWith(
                color: color,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ],
      ),
    );
  }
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

class _Loading extends StatelessWidget {
  const _Loading();

  @override
  Widget build(BuildContext context) {
    return const Center(
      child: SizedBox(
        width: 32,
        height: 32,
        child: CircularProgressIndicator(strokeWidth: 3),
      ),
    );
  }
}
