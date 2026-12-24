import 'dart:js_interop';

/// `window.teamlano` in web/index.html.
@JS('teamlano')
external _Page get _page;

extension type _Page(JSObject _) implements JSObject {
  external String state();
  external JSPromise<JSString?> subscribe(String key);
  external JSPromise<JSAny?> unsubscribe();
  external JSPromise<JSAny?> saveAlerts(String json);
  external void onOpen(JSFunction open);
}

/// `unsupported`, `default` (not asked yet), `granted` or `denied`.
String webPushState() => _page.state();

/// Asks for permission if needed, so call it from a tap the first time.
/// The subscription to register, or null when refused.
Future<String?> webPushSubscribe(String key) async =>
    (await _page.subscribe(key).toDart)?.toDart;

Future<void> webPushUnsubscribe() => _page.unsubscribe().toDart;

/// Keeps what each alert says on this phone, for web/sw.js to show.
Future<void> webSaveAlerts(String json) => _page.saveAlerts(json).toDart;

/// A tapped notification: `inbox` or `updates`.
void webPushOnOpen(void Function(String route) open) =>
    _page.onOpen(((JSString route) => open(route.toDart)).toJS);
