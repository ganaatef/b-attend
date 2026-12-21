import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import 'advances_screen.dart';
import 'missions_screen.dart';
import 'overtime_swaps.dart';
import 'requests_screen.dart';

/// Leave, missions and salary advances under one tab.
class RequestsHub extends StatelessWidget {
  const RequestsHub({super.key});

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final scheme = Theme.of(context).colorScheme;
    return DefaultTabController(
      length: 5,
      child: Column(
        children: [
          Material(
            color: scheme.surface,
            child: TabBar(
              isScrollable: true,
              tabAlignment: TabAlignment.start,
              labelStyle: Theme.of(
                context,
              ).textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w700),
              tabs: [
                Tab(
                  key: const Key('requests.tab.leave'),
                  text: l.requestsLeave,
                ),
                Tab(key: const Key('nav.missions'), text: l.navMissions),
                Tab(key: const Key('nav.overtime'), text: l.overtimeTab),
                Tab(key: const Key('nav.swaps'), text: l.swapsTab),
                Tab(key: const Key('nav.advances'), text: l.navAdvances),
              ],
            ),
          ),
          const Expanded(
            child: TabBarView(
              children: [
                RequestsScreen(),
                MissionsScreen(),
                OvertimeScreen(),
                SwapsScreen(),
                AdvancesScreen(),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
