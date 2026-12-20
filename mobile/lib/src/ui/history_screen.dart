import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import '../api/models.dart';
import 'app_scope.dart';
import 'fx.dart';
import 'messages.dart';
import 'theme.dart';
import 'widgets.dart';

/// Recent punches (the API returns the latest 10 with the dashboard).
class HistoryScreen extends StatefulWidget {
  const HistoryScreen({super.key});

  @override
  State<HistoryScreen> createState() => _HistoryScreenState();
}

class _HistoryScreenState extends State<HistoryScreen> {
  Future<Dashboard>? _future;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= AppScope.of(context).api.dashboard();
  }

  Future<void> _refresh() async {
    final future = AppScope.of(context).api.dashboard();
    setState(() {
      _future = future;
    });
    try {
      await future;
    } on Object {
      // Shown by the FutureBuilder.
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    return FutureBuilder<Dashboard>(
      future: _future,
      builder: (context, snapshot) => RefreshIndicator(
        onRefresh: _refresh,
        child: AsyncBody<Dashboard>(
          snapshot: snapshot,
          onRetry: _refresh,
          errorText: (error) => errorMessage(l, error),
          builder: (dashboard) {
            final punches = dashboard.recentPunches;
            return ListView(
              padding: pagePadding(context),
              children: [
                SectionHeader(l.historyTitle, icon: Icons.history),
                if (punches.isEmpty)
                  EmptyState(icon: Icons.fingerprint, message: l.noPunches)
                else
                  for (final (index, punch) in punches.indexed)
                    FadeSlideIn(
                      index: index,
                      child: _PunchCard(punch: punch, locale: locale),
                    ),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _PunchCard extends StatelessWidget {
  const _PunchCard({required this.punch, required this.locale});

  final PunchSummary punch;
  final String locale;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final isIn = punch.type == PunchType.clockIn;
    final tint = isIn ? scheme.primary : const Color(0xFFC2410C);
    final iconColor = isIn
        ? scheme.primary
        : (theme.brightness == Brightness.dark
              ? const Color(0xFFFDBA74)
              : const Color(0xFFC2410C));
    return SurfaceCard(
      padding: const EdgeInsets.symmetric(horizontal: Gap.m, vertical: 14),
      margin: const EdgeInsets.only(bottom: Gap.s + 2),
      child: Row(
        children: [
          Container(
            width: 44,
            height: 44,
            decoration: BoxDecoration(
              color: tint.withValues(alpha: 0.12),
              borderRadius: BorderRadius.circular(Radii.m),
            ),
            child: Icon(isIn ? Icons.login : Icons.logout, color: iconColor),
          ),
          const SizedBox(width: Gap.m),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  isIn ? l.punchClockIn : l.punchClockOut,
                  style: theme.textTheme.titleSmall,
                ),
                const SizedBox(height: 2),
                Text(
                  formatDateTime(locale, punch.timestamp),
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: scheme.onSurfaceVariant,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: Gap.s),
          _StatusChip(status: punch.status),
        ],
      ),
    );
  }
}

class _StatusChip extends StatelessWidget {
  const _StatusChip({required this.status});
  final String status;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final color = switch (status) {
      PunchStatus.accepted => approvedColor(context),
      PunchStatus.rejected => Theme.of(context).colorScheme.error,
      _ => pendingColor(context),
    };
    return StatusChip(label: punchStatusLabel(l, status), color: color);
  }
}
