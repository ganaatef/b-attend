/// Notifications for the iPhone (Home Screen) version, through the browser.
/// Does nothing in the Android build.
library;

export 'web_push_stub.dart' if (dart.library.js_interop) 'web_push_js.dart';
