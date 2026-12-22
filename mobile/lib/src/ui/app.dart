import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import '../api/battend_api.dart';
import '../auth/auth_controller.dart';
import '../clock/clock_service.dart';
import '../locale_controller.dart';
import 'app_scope.dart';
import 'fx.dart';
import 'attendance_screen.dart';
import 'home_screen.dart';
import 'closing_screens.dart';
import 'manager_screens.dart';
import 'my_documents_screen.dart';
import 'tasks_screen.dart';
import 'salary_screen.dart';
import '../api/staff_extras.dart';
import 'login_screen.dart';
import 'profile_screen.dart';
import 'records_screens.dart';
import 'requests_hub.dart';
import 'schedule_screen.dart';
import 'theme.dart';
import 'widgets.dart';

class BAttendApp extends StatelessWidget {
  const BAttendApp({
    super.key,
    required this.api,
    required this.auth,
    required this.clock,
    required this.locale,
  });

  final BAttendApi api;
  final AuthController auth;
  final ClockService clock;
  final LocaleController locale;

  @override
  Widget build(BuildContext context) => AppScope(
    api: api,
    auth: auth,
    clock: clock,
    locale: locale,
    child: const _LocalizedApp(),
  );
}

class _LocalizedApp extends StatelessWidget {
  const _LocalizedApp();

  // Built once: a new ThemeData on every rebuild would make MaterialApp
  // animate between two equal themes.
  static final _light = buildAppTheme(Brightness.light);
  static final _dark = buildAppTheme(Brightness.dark);

  @override
  Widget build(BuildContext context) {
    final scope = AppScope.of(context);
    return ListenableBuilder(
      listenable: Listenable.merge([scope.locale, scope.auth]),
      builder: (context, _) => MaterialApp(
        onGenerateTitle: (context) => AppLocalizations.of(context).appTitle,
        debugShowCheckedModeBanner: false,
        locale: scope.locale.locale,
        supportedLocales: LocaleController.supported,
        // Includes the Cupertino delegate: without it Arabic has no
        // CupertinoLocalizations and Flutter reports the locale as unsupported.
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        theme: _light,
        darkTheme: _dark,
        home: switch (scope.auth.status) {
          AuthStatus.unknown => const Scaffold(
            body: AuroraBackground(
              child: Center(
                child: CircularProgressIndicator(color: Colors.white),
              ),
            ),
          ),
          AuthStatus.signedOut => const LoginScreen(),
          AuthStatus.signedIn => const MainShell(),
        },
      ),
    );
  }
}

class MainShell extends StatefulWidget {
  const MainShell({super.key});

  @override
  State<MainShell> createState() => _MainShellState();
}

class _MainShellState extends State<MainShell> {
  int _index = 0;
  // Bumped when a tab is opened so Attendance/Schedule/Requests/Account reload
  // fresh data.
  int _reloadKey = 0;

  Future<void> _confirmSignOut() async {
    final l = AppLocalizations.of(context);
    final auth = AppScope.of(context).auth;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        content: Text(l.signOutConfirm),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: Text(l.cancel),
          ),
          FilledButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: Text(l.signOut),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    // Close pages opened from More (e.g. Account) before leaving.
    Navigator.of(context).popUntil((route) => route.isFirst);
    await auth.signOut();
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final titles = [l.navHome, l.navMyRequests, l.navSchedule, l.navMore];
    return Scaffold(
      appBar: AppBar(
        title: AnimatedSwitcher(
          duration: AppMotion.reduced(context)
              ? Duration.zero
              : AppMotion.standard,
          child: Text(titles[_index], key: ValueKey(_index)),
        ),
        actions: [
          IconButton(
            key: const Key('appbar.updates'),
            tooltip: l.updatesTitle,
            icon: const Icon(Icons.notifications_none),
            onPressed: () => Navigator.of(context).push(
              MaterialPageRoute<void>(builder: (_) => const UpdatesScreen()),
            ),
          ),
          const LanguageButton(),
        ],
      ),
      body: IndexedStack(
        index: _index,
        children: [
          const HomeScreen(),
          RequestsHub(key: ValueKey('requests$_reloadKey')),
          ScheduleScreen(key: ValueKey('schedule$_reloadKey')),
          MoreScreen(onSignOut: _confirmSignOut),
        ],
      ),
      bottomNavigationBar: _NavBarFrame(
        child: NavigationBar(
          selectedIndex: _index,
          animationDuration: AppMotion.reduced(context)
              ? Duration.zero
              : AppMotion.emphasized,
          onDestinationSelected: (index) => setState(() {
            if (index != _index && index != 0) _reloadKey++;
            _index = index;
          }),
          destinations: [
            NavigationDestination(
              key: const Key('nav.home'),
              icon: const Icon(Icons.home_outlined),
              selectedIcon: const Icon(Icons.home),
              label: l.navHome,
            ),
            NavigationDestination(
              key: const Key('nav.requests'),
              icon: const Icon(Icons.event_note_outlined),
              selectedIcon: const Icon(Icons.event_note),
              label: l.navMyRequests,
            ),
            NavigationDestination(
              key: const Key('nav.schedule'),
              icon: const Icon(Icons.calendar_month_outlined),
              selectedIcon: const Icon(Icons.calendar_month),
              label: l.navSchedule,
            ),
            NavigationDestination(
              key: const Key('nav.more'),
              icon: const Icon(Icons.menu),
              label: l.navMore,
            ),
          ],
        ),
      ),
    );
  }
}

/// Attendance, account, updates and language behind one tab.
class MoreScreen extends StatelessWidget {
  const MoreScreen({super.key, required this.onSignOut});

  final Future<void> Function() onSignOut;

  void _open(BuildContext context, String title, Widget child) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => Scaffold(
          appBar: AppBar(title: Text(title)),
          body: child,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    Widget item(Key key, IconData icon, String label, VoidCallback onTap) =>
        SurfaceCard(
          key: key,
          margin: const EdgeInsets.only(bottom: Gap.s),
          padding: EdgeInsets.zero,
          onTap: onTap,
          child: ListTile(
            leading: Icon(icon),
            title: Text(
              label,
              style: const TextStyle(fontWeight: FontWeight.w700),
            ),
            trailing: const Icon(Icons.chevron_right),
          ),
        );
    return ListView(
      padding: pagePadding(context),
      children: [
        FutureBuilder<ManagerSummary>(
          future: AppScope.of(context).api.managerSummary(),
          builder: (context, snapshot) {
            final summary = snapshot.data;
            if (summary == null || !summary.isManager) {
              return const SizedBox.shrink();
            }
            return Column(
              children: [
                item(
                  const Key('more.teamInbox'),
                  Icons.inbox_outlined,
                  summary.pending > 0
                      ? l.teamInboxCount(summary.pending)
                      : l.teamInbox,
                  () => Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) => const TeamInboxScreen(),
                    ),
                  ),
                ),
                if (summary.can['overtime'] ?? false)
                  item(
                    const Key('more.closing'),
                    Icons.fact_check_outlined,
                    l.closingTitle,
                    () => Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => const ClosingScreen(),
                      ),
                    ),
                  ),
                if (summary.can['tasks'] ?? false)
                  item(
                    const Key('more.teamTasks'),
                    Icons.assignment_turned_in_outlined,
                    summary.tasksToReview > 0
                        ? l.teamTasksCount(summary.tasksToReview)
                        : l.teamTasksTitle,
                    () => Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => const TeamTasksScreen(),
                      ),
                    ),
                  ),
                if (summary.can['employees'] ?? false)
                  item(
                    const Key('more.team'),
                    Icons.people_outline,
                    l.teamEmployees,
                    () => Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => const TeamScreen(),
                      ),
                    ),
                  ),
                const SizedBox(height: Gap.m),
              ],
            );
          },
        ),
        item(
          const Key('more.tasks'),
          Icons.task_alt,
          l.myTasksTitle,
          () => Navigator.of(context).push(
            MaterialPageRoute<void>(builder: (_) => const MyTasksScreen()),
          ),
        ),
        item(
          const Key('more.salary'),
          Icons.payments_outlined,
          l.salaryTitle,
          () => Navigator.of(
            context,
          ).push(MaterialPageRoute<void>(builder: (_) => const SalaryScreen())),
        ),
        item(
          const Key('more.documents'),
          Icons.folder_outlined,
          l.myDocumentsTitle,
          () => Navigator.of(context).push(
            MaterialPageRoute<void>(builder: (_) => const MyDocumentsScreen()),
          ),
        ),
        item(
          const Key('more.attendance'),
          Icons.insights_outlined,
          l.moreAttendance,
          () => _open(context, l.moreAttendance, const AttendanceScreen()),
        ),
        item(
          const Key('more.account'),
          Icons.person_outline,
          l.moreAccount,
          () => _open(
            context,
            l.moreAccount,
            ProfileScreen(onSignOut: onSignOut),
          ),
        ),
        item(
          const Key('more.updates'),
          Icons.notifications_none,
          l.moreUpdates,
          () => Navigator.of(context).push(
            MaterialPageRoute<void>(builder: (_) => const UpdatesScreen()),
          ),
        ),
        item(
          const Key('more.language'),
          Icons.translate,
          l.switchLanguage,
          () => AppScope.of(context).locale.toggle(),
        ),
        item(const Key('more.signOut'), Icons.logout, l.signOut, onSignOut),
      ],
    );
  }
}

/// Hairline and soft shadow above the bottom navigation bar.
class _NavBarFrame extends StatelessWidget {
  const _NavBarFrame({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    final brand = BrandTheme.of(context);
    return DecoratedBox(
      decoration: BoxDecoration(
        border: Border(top: BorderSide(color: brand.cardBorder)),
        boxShadow: [
          BoxShadow(
            color: Theme.of(context).colorScheme.shadow.withValues(alpha: 0.06),
            blurRadius: 24,
            offset: const Offset(0, -6),
          ),
        ],
      ),
      child: child,
    );
  }
}
