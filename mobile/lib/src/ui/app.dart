import 'dart:async';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../api/saved_answers.dart';
import '../push/push_service.dart';
import '../../l10n/app_localizations.dart';
import '../api/battend_api.dart';
import '../auth/auth_controller.dart';
import '../clock/clock_service.dart';
import '../locale_controller.dart';
import 'app_scope.dart';
import 'fx.dart';
import 'attendance_screen.dart';
import 'home_screen.dart';
import 'manager_screens.dart';
import 'notebook_screen.dart';
import 'team_screens.dart';
import 'my_documents_screen.dart';
import 'tasks_screen.dart';
import 'salary_screen.dart';
import '../reminders/reminders.dart';
import '../api/staff_extras.dart';
import 'login_screen.dart';
import 'legal_links.dart';
import 'messages.dart';
import 'profile_screen.dart';
import 'records_screens.dart';
import 'requests_hub.dart';
import 'schedule_screen.dart';
import 'theme.dart';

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
        localizationsDelegates: const [
          AppLocalizations.delegate,
          ...GlobalMaterialLocalizations.delegates,
        ],
        theme: _light,
        darkTheme: _dark,
        home: switch (scope.auth.status) {
          AuthStatus.unknown => const Scaffold(
            body: Center(child: CircularProgressIndicator()),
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
  // Only visited tabs have a mounted screen. Revisiting refreshes that tab,
  // not every offstage page.
  final Set<Key> _visitedTabs = {};
  final Map<Key, int> _tabRevisions = {};
  int _revision(Key tab) => _tabRevisions[tab] ?? 0;

  /// What this person manages; null until known, then the Team tab appears.
  ManagerSummary? _manager;
  Object? _managerError;

  @override
  void initState() {
    super.initState();
    PushService.opened.addListener(_openPush);
    PushService.arrived.addListener(_showPush);
    // The tap that started the app came before this screen.
    WidgetsBinding.instance.addPostFrameCallback((_) => _openPush());
  }

  @override
  void dispose() {
    PushService.opened.removeListener(_openPush);
    PushService.arrived.removeListener(_showPush);
    super.dispose();
  }

  void _openPush() {
    final route = PushService.opened.value;
    if (route == null || !mounted) return;
    PushService.opened.value = null;
    unawaited(_goPush(route));
  }

  Future<void> _goPush(String route) async {
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) =>
            route == 'inbox' ? const TeamInboxScreen() : const UpdatesScreen(),
      ),
    );
    if (mounted) await _loadManager();
  }

  void _showPush() {
    final note = PushService.arrived.value;
    if (note == null || !mounted) return;
    PushService.arrived.value = null;
    if (note.route == 'inbox') unawaited(_loadManager());
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        duration: const Duration(seconds: 6),
        content: Text(
          [note.title, note.body].where((t) => t.isNotEmpty).join('\n'),
        ),
        action: SnackBarAction(
          label: AppLocalizations.of(context).updateOpen,
          onPressed: () => unawaited(_goPush(note.route)),
        ),
      ),
    );
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_manager == null) unawaited(_loadManager());
    // Also carries the notebook's weekly alerts forward a few more weeks.
    final locale = Localizations.localeOf(context);
    final owner = AppScope.of(context).auth.userId;
    if (owner != null) {
      unawaited(
        Reminders.instance.open(owner).then<void>((_) async {
          if (mounted && owner == AppScope.of(context).auth.userId) {
            await Reminders.instance.sync(locale);
          }
        }),
      );
    }
  }

  /// An owner or HR login with no employee record: no clock-in, no "my" pages.
  bool get _managerOnly =>
      AppScope.of(context).auth.session?.managerOnly ?? false;

  Future<void> _loadManager() async {
    if (_managerError != null) setState(() => _managerError = null);
    final api = AppScope.of(context).api;
    void show(ManagerSummary summary) {
      if (!mounted) return;
      setState(() {
        // The tab is second: keep the open page open when it appears.
        if (!_managerOnly &&
            _manager?.isManager != true &&
            summary.isManager &&
            _index > 0) {
          _index++;
        }
        _manager = summary;
      });
    }

    try {
      final fresh = api.managerSummary()..ignore();
      if (_manager == null) {
        try {
          show(await loadSaved(api.managerSummary));
        } on Object {
          // First time on this phone.
        }
      }
      show(await fresh);
    } on Object catch (error) {
      // Offline or an older server: the employee's own tabs still work. A
      // manager-only login has just the team, so it shows the error.
      if (mounted) setState(() => _managerError = error);
    }
  }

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
    final manager = _manager;
    final managerOnly = _managerOnly;
    final team = manager != null && manager.isManager;
    final waiting = team ? manager.pending + manager.tasksToReview : 0;
    final pages = <(Key, IconData, IconData, String, Widget)>[
      if (!managerOnly)
        (
          const Key('nav.home'),
          Icons.home_outlined,
          Icons.home,
          l.navHome,
          const HomeScreen(),
        ),
      if (managerOnly && !team)
        (
          const Key('nav.team'),
          Icons.groups_outlined,
          Icons.groups,
          managerOnly ? l.navHome : l.navTeam,
          _TeamPending(
            message: _managerError != null
                ? errorMessage(l, _managerError!)
                : manager != null
                ? l.noTeamYet
                : null,
            onRetry: _loadManager,
          ),
        ),
      if (team)
        (
          const Key('nav.team'),
          Icons.groups_outlined,
          Icons.groups,
          managerOnly ? l.navHome : l.navTeam,
          TeamHubScreen(
            key: ValueKey('team${_revision(const Key('nav.team'))}'),
            summary: manager,
            onChanged: _loadManager,
          ),
        ),
      if (!managerOnly) ...[
        (
          const Key('nav.requests'),
          Icons.event_note_outlined,
          Icons.event_note,
          l.navMyRequests,
          RequestsHub(
            key: ValueKey('requests${_revision(const Key('nav.requests'))}'),
          ),
        ),
        (
          const Key('nav.schedule'),
          Icons.calendar_month_outlined,
          Icons.calendar_month,
          l.navSchedule,
          ScheduleScreen(
            key: ValueKey('schedule${_revision(const Key('nav.schedule'))}'),
          ),
        ),
      ],
      (
        const Key('nav.more'),
        Icons.menu,
        Icons.menu,
        l.navMore,
        MoreScreen(onSignOut: _confirmSignOut),
      ),
    ];
    final index = _index.clamp(0, pages.length - 1);
    Widget icon(int i, IconData data) =>
        pages[i].$1 == const Key('nav.team') && waiting > 0
        ? Badge.count(count: waiting, child: Icon(data))
        : Icon(data);
    // The home page opens with the midnight panel, and its bar is part of it.
    final night = pages[index].$1 == const Key('nav.home');
    return Scaffold(
      appBar: AppBar(
        backgroundColor: night ? BrandColors.night : null,
        foregroundColor: night ? BrandColors.chalk : null,
        titleTextStyle: night
            ? Theme.of(
                context,
              ).textTheme.headlineSmall?.copyWith(color: BrandColors.chalk)
            : null,
        systemOverlayStyle: night ? SystemUiOverlayStyle.light : null,
        title: Text(pages[index].$4),
        actions: [
          IconButton(
            key: const Key('appbar.updates'),
            tooltip: l.updatesTitle,
            icon: const Icon(Icons.notifications_none),
            onPressed: () => Navigator.of(context).push(
              MaterialPageRoute<void>(builder: (_) => const UpdatesScreen()),
            ),
          ),
          const SizedBox(width: Gap.s),
        ],
      ),
      body: IndexedStack(
        index: index,
        children: [
          for (final (i, page) in pages.indexed)
            KeyedSubtree(
              key: page.$1,
              child: i == index || _visitedTabs.contains(page.$1)
                  ? page.$5
                  : const SizedBox.shrink(),
            ),
        ],
      ),
      bottomNavigationBar: DecoratedBox(
        decoration: BoxDecoration(
          border: Border(top: BorderSide(color: BrandTheme.of(context).rule)),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const WebNotificationsOffer(),
            NavigationBar(
              selectedIndex: index,
              animationDuration: AppMotion.reduced(context)
                  ? Duration.zero
                  : AppMotion.emphasized,
              onDestinationSelected: (next) => setState(() {
                if (next != index) {
                  final tab = pages[next].$1;
                  _visitedTabs
                    ..add(pages[index].$1)
                    ..add(tab);
                  if (tab != const Key('nav.home')) {
                    _tabRevisions[tab] = _revision(tab) + 1;
                    unawaited(_loadManager());
                  }
                }
                _index = next;
              }),
              destinations: [
                for (final (i, page) in pages.indexed)
                  NavigationDestination(
                    key: page.$1,
                    icon: icon(i, page.$2),
                    selectedIcon: icon(i, page.$3),
                    label: page.$4,
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

/// The team tab before its content is known.
class _TeamPending extends StatelessWidget {
  const _TeamPending({required this.message, required this.onRetry});

  /// Null while loading.
  final String? message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    if (message == null) {
      return const Center(child: CircularProgressIndicator());
    }
    return ListView(
      padding: pagePadding(context, top: Gap.xl),
      children: [
        Text(message!, textAlign: TextAlign.center),
        const SizedBox(height: Gap.l),
        Center(
          child: OutlinedButton(
            onPressed: onRetry,
            child: Text(AppLocalizations.of(context).retry),
          ),
        ),
      ],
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
    final managerOnly = AppScope.of(context).auth.session?.managerOnly ?? false;
    void go(Widget screen) => Navigator.of(
      context,
    ).push(MaterialPageRoute<void>(builder: (_) => screen));
    Widget group(
      String? title,
      List<(Key, IconData, String, VoidCallback)> items,
    ) => Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (title != null) ...[SectionHeader(title)],
        SurfaceCard(
          padding: EdgeInsets.zero,
          child: Column(
            children: [
              for (final (index, item) in items.indexed) ...[
                if (index > 0) const Divider(height: 1),
                ListTile(
                  key: item.$1,
                  leading: IconTile(item.$2),
                  title: Text(
                    item.$3,
                    style: const TextStyle(fontWeight: FontWeight.w600),
                  ),
                  trailing: const Icon(Icons.chevron_right, size: 20),
                  onTap: item.$4,
                ),
              ],
            ],
          ),
        ),
      ],
    );
    return ListView(
      padding: pagePadding(context, top: Gap.m),
      children: [
        group(l.moreWork, [
          (
            const Key('more.tasks'),
            Icons.task_alt,
            l.myTasksTitle,
            () => go(const MyTasksScreen()),
          ),
          (
            const Key('more.notebook'),
            Icons.edit_note,
            l.notebookTitle,
            () => go(const NotebookScreen()),
          ),
          if (!managerOnly) ...[
            (
              const Key('more.attendance'),
              Icons.insights_outlined,
              l.moreAttendance,
              () => _open(context, l.moreAttendance, const AttendanceScreen()),
            ),
            (
              const Key('more.salary'),
              Icons.payments_outlined,
              l.salaryTitle,
              () => go(const SalaryScreen()),
            ),
          ],
        ]),
        group(l.moreCompany, [
          if (!managerOnly) ...[
            (
              const Key('more.documents'),
              Icons.folder_outlined,
              l.myDocumentsTitle,
              () => go(const MyDocumentsScreen()),
            ),
            (
              const Key('more.rules'),
              Icons.menu_book_outlined,
              l.rulesTitle,
              () => go(const CompanyRulesScreen()),
            ),
          ],
          (
            const Key('more.updates'),
            Icons.notifications_none,
            l.updatesTitle,
            () => go(const UpdatesScreen()),
          ),
        ]),
        group(l.moreSettings, [
          (
            const Key('more.account'),
            Icons.person_outline,
            l.moreAccount,
            () => _open(
              context,
              l.moreAccount,
              ProfileScreen(onSignOut: onSignOut),
            ),
          ),
          (
            const Key('more.language'),
            Icons.translate,
            l.switchLanguage,
            () => AppScope.of(context).locale.toggle(),
          ),
          (const Key('more.signOut'), Icons.logout, l.signOut, onSignOut),
        ]),
        const SizedBox(height: Gap.l),
        const LegalLinks(),
      ],
    );
  }
}
