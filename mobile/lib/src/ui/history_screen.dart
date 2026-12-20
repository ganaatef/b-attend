import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import '../api/models.dart';
import 'app_scope.dart';
import 'messages.dart';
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
            if (punches.isEmpty) {
              return ListView(
                padding: const EdgeInsets.all(24),
                children: [Center(child: Text(l.noPunches))],
              );
            }
            return ListView.separated(
              padding: const EdgeInsets.symmetric(vertical: 8),
              itemCount: punches.length + 1,
              separatorBuilder: (_, index) => index == 0
                  ? const SizedBox.shrink()
                  : const Divider(height: 1),
              itemBuilder: (context, index) {
                if (index == 0) {
                  return Padding(
                    padding: const EdgeInsets.fromLTRB(20, 8, 20, 8),
                    child: Text(
                      l.historyTitle,
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                  );
                }
                final punch = punches[index - 1];
                final isIn = punch.type == PunchType.clockIn;
                return ListTile(
                  minVerticalPadding: 12,
                  leading: Icon(
                    isIn ? Icons.login : Icons.logout,
                    color: isIn
                        ? Colors.teal.shade700
                        : Colors.deepOrange.shade700,
                  ),
                  title: Text(isIn ? l.punchClockIn : l.punchClockOut),
                  subtitle: Text(formatDateTime(locale, punch.timestamp)),
                  trailing: _StatusChip(status: punch.status),
                );
              },
            );
          },
        ),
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
      PunchStatus.accepted => Colors.green.shade700,
      PunchStatus.rejected => Theme.of(context).colorScheme.error,
      _ => Colors.amber.shade800,
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(16),
      ),
      child: Text(
        punchStatusLabel(l, status),
        style: TextStyle(color: color, fontWeight: FontWeight.w600),
      ),
    );
  }
}
