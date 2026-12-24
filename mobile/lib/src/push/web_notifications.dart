import 'package:flutter/foundation.dart';

import '../reminders/reminders.dart';
import 'web_push.dart';

enum WebPushStatus { unsupported, off, on, denied }

/// Notifications and timed alerts on iPhone. Both come from the server, since
/// a Home Screen app cannot wake itself; for the alerts the server is told
/// only their times, never what they say.
class WebNotifications extends ChangeNotifier {
  WebNotifications._();
  static final WebNotifications instance = WebNotifications._();

  Future<String?> Function()? _key;
  Future<void> Function(String token)? _register;
  Future<void> Function(String token, List<int> times)? _sendTimes;

  String? _publicKey;
  String? _token;
  List<int> _times = const [];
  List<int>? _sent;
  bool _later = false;

  WebPushStatus get status => !kIsWeb
      ? WebPushStatus.unsupported
      : _token != null
      ? WebPushStatus.on
      : switch (webPushState()) {
          'default' || 'granted' => WebPushStatus.off,
          'denied' => WebPushStatus.denied,
          _ => WebPushStatus.unsupported,
        };

  /// Worth asking for on the main screen. Allowed before: it turns itself on.
  bool get offer => kIsWeb && !_later && webPushState() == 'default';

  void later() {
    _later = true;
    notifyListeners();
  }

  /// After sign-in. Turns on by itself where it was allowed before.
  Future<void> start({
    required Future<String?> Function() key,
    required Future<void> Function(String token) register,
    required Future<void> Function(String token, List<int> times) sendTimes,
  }) async {
    if (!kIsWeb) return;
    _key = key;
    _register = register;
    _sendTimes = sendTimes;
    try {
      // Known before the tap: the browser asks only right after one.
      _publicKey ??= await key();
    } on Object {
      // Offline: tried again at the tap.
    }
    if (webPushState() == 'granted') await turnOn();
  }

  /// True when notifications are on.
  Future<bool> turnOn() async {
    try {
      final key = _publicKey ??= await _key?.call();
      if (key == null) return false;
      final token = await webPushSubscribe(key);
      if (token == null) return false;
      await _register?.call(token);
      _token = token;
      _sent = null;
      await _send();
      return true;
    } on Object {
      return false;
    } finally {
      notifyListeners();
    }
  }

  /// Replaces every alert. The texts stay on this phone.
  Future<void> replace(List<Alert> alerts, String json) async {
    if (!kIsWeb) return;
    try {
      await webSaveAlerts(json);
      _times = {for (final a in alerts) a.at.millisecondsSinceEpoch}.toList();
      await _send();
    } on Object {
      // Offline: sent the next time the home screen loads.
    }
  }

  Future<void> _send() async {
    final token = _token;
    if (token == null || listEquals(_sent, _times)) return;
    final times = _times;
    await _sendTimes?.call(token, times);
    _sent = times;
  }

  /// Signed out: this phone gets nothing more.
  Future<void> stop() async {
    if (!kIsWeb) return;
    _token = null;
    _sent = null;
    _times = const [];
    notifyListeners();
    try {
      await webPushUnsubscribe();
    } on Object {
      // Nothing was on.
    }
  }
}
