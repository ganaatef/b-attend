import 'dart:async';
import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

/// The last answer of every page, so a page opens at once with what it showed
/// before while the fresh answer is on its way.
///
/// Everything is kept in memory; only the everyday pages are also written to
/// the phone. Pay is never written. All of it belongs to one login and is
/// dropped when another one signs in or this one signs out.
class SavedAnswers {
  SavedAnswers({required this.owner});

  /// The signed-in login's id; null when signed out.
  final String? Function() owner;

  static const _key = 'saved_answers_v1';
  static const _maxChars = 200000;
  static const _maxEntries = 120;

  static const _onPhone = [
    '/api/mobile/dashboard',
    '/api/mobile/schedule',
    '/api/mobile/missions',
    '/api/mobile/tasks',
    '/api/mobile/requests',
    '/api/mobile/manager/today',
    '/api/mobile/manager/inbox',
    '/api/mobile/manager/week',
    '/api/mobile/manager/tasks?',
  ];

  final Map<String, String> _answers = {};
  String? _owner;
  Timer? _write;

  static bool _keepOnPhone(String key) =>
      key == '/api/mobile/manager' ||
      _onPhone.any((path) => key == path || key.startsWith(path));

  Future<void> load() async {
    try {
      final raw = (await SharedPreferences.getInstance()).getString(_key);
      if (raw == null) return;
      final json = jsonDecode(raw);
      if (json is! Map || json['owner'] is! String || json['a'] is! Map) return;
      _owner = json['owner'] as String;
      (json['a'] as Map).forEach((key, value) {
        if (key is String && value is String) _answers[key] = value;
      });
    } on Object {
      // Pages simply wait for the server.
    }
  }

  /// False when nobody is signed in. Another login's answers are dropped.
  bool _mine() {
    final now = owner();
    if (now == null) return false;
    if (now != _owner) {
      _answers.clear();
      _owner = now;
    }
    return true;
  }

  void put(String key, String body) {
    if (!_mine() || body.length > _maxChars) return;
    _answers
      ..remove(key)
      ..[key] = body;
    if (_answers.length > _maxEntries) _answers.remove(_answers.keys.first);
    if (_keepOnPhone(key)) {
      _write ??= Timer(const Duration(seconds: 2), () => unawaited(_save()));
    }
  }

  Map<String, dynamic>? read(String key) {
    if (!_mine()) return null;
    final body = _answers[key];
    if (body == null) return null;
    final value = jsonDecode(body);
    return value is Map<String, dynamic> ? value : null;
  }

  Future<void> _save() async {
    _write = null;
    if (!_mine()) return;
    try {
      await (await SharedPreferences.getInstance()).setString(
        _key,
        jsonEncode({
          'owner': _owner,
          'a': {
            for (final entry in _answers.entries)
              if (_keepOnPhone(entry.key)) entry.key: entry.value,
          },
        }),
      );
    } on Object {
      // Only a convenience.
    }
  }

  Future<void> clear() async {
    _write?.cancel();
    _write = null;
    _answers.clear();
    _owner = null;
    try {
      await (await SharedPreferences.getInstance()).remove(_key);
    } on Object {
      // The owner check keeps another login from reading it.
    }
  }
}

const _savedOnly = #battendSavedOnly;

/// Whether the running load may only use saved answers.
bool get savedAnswersOnly => Zone.current[_savedOnly] == true;

/// Runs a page's usual [load] on saved answers alone; fails when one is missing.
Future<T> loadSaved<T>(Future<T> Function() load) =>
    runZoned(() async => load(), zoneValues: {_savedOnly: true});

/// Opens a page with its saved content, then [show]s the fresh one.
///
/// [current] is the future the page shows now: if the person reloaded or
/// moved to another month meanwhile, the answer that comes late is ignored.
Future<T> savedFirst<T>(
  Future<T> Function() load,
  Future<T>? Function() current,
  void Function(Future<T> fresh) show,
) {
  final fresh = load()..ignore();
  late final Future<T> opened;
  Future<T> open() async {
    final T saved;
    try {
      saved = await loadSaved(load);
    } on Object {
      return fresh;
    }
    unawaited(
      fresh.then(
        (value) {
          if (identical(current(), opened)) show(Future.value(value));
        },
        // No answer: what was saved stays on screen.
        onError: (Object _) {},
      ),
    );
    return saved;
  }

  return opened = open();
}
