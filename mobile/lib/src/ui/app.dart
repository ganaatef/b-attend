import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import '../api/battend_api.dart';
import '../auth/auth_controller.dart';
import '../clock/clock_service.dart';
import '../locale_controller.dart';
import 'advances_screen.dart';
import 'app_scope.dart';
import 'fx.dart';
import 'history_screen.dart';
import 'home_screen.dart';
import 'login_screen.dart';
import 'missions_screen.dart';
import 'requests_screen.dart';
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
  // Bumped when a tab is opened so History/Requests/Missions/Advances reload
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
    if (confirmed == true) await auth.signOut();
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final titles = [
      l.navHome,
      l.navHistory,
      l.navRequests,
      l.navMissions,
      l.navAdvances,
    ];
    return Scaffold(
      appBar: AppBar(
        title: AnimatedSwitcher(
          duration: AppMotion.reduced(context)
              ? Duration.zero
              : AppMotion.standard,
          child: Text(titles[_index], key: ValueKey(_index)),
        ),
        actions: [
          const LanguageButton(),
          IconButton(
            key: const Key('signOut'),
            tooltip: l.signOut,
            onPressed: _confirmSignOut,
            icon: const Icon(Icons.logout),
          ),
        ],
      ),
      body: IndexedStack(
        index: _index,
        children: [
          const HomeScreen(),
          HistoryScreen(key: ValueKey('history$_reloadKey')),
          RequestsScreen(key: ValueKey('requests$_reloadKey')),
          MissionsScreen(key: ValueKey('missions$_reloadKey')),
          AdvancesScreen(key: ValueKey('advances$_reloadKey')),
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
              icon: const Icon(Icons.fingerprint),
              label: l.navHome,
            ),
            NavigationDestination(
              icon: const Icon(Icons.history),
              label: l.navHistory,
            ),
            NavigationDestination(
              icon: const Icon(Icons.event_note_outlined),
              selectedIcon: const Icon(Icons.event_note),
              label: l.navRequests,
            ),
            NavigationDestination(
              key: const Key('nav.missions'),
              icon: const Icon(Icons.business_center_outlined),
              selectedIcon: const Icon(Icons.business_center),
              label: l.navMissions,
            ),
            NavigationDestination(
              key: const Key('nav.advances'),
              icon: const Icon(Icons.payments_outlined),
              selectedIcon: const Icon(Icons.payments),
              label: l.navAdvances,
            ),
          ],
        ),
      ),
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
