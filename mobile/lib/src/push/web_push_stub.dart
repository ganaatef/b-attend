/// `unsupported`, `default` (not asked yet), `granted` or `denied`.
String webPushState() => 'unsupported';

Future<String?> webPushSubscribe(String key) async => null;
Future<void> webPushUnsubscribe() async {}
Future<void> webSaveAlerts(String json) async {}
void webPushOnOpen(void Function(String route) open) {}
