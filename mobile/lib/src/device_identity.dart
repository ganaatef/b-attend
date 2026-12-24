import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:uuid/uuid.dart';

/// Which phone this is, so the server can keep one phone per employee.
class DeviceIdentity {
  const DeviceIdentity({this.id, this.name});

  final String? id;
  final String? name;

  static const _channel = MethodChannel('app.battend.staff/device');

  /// Empty when the platform cannot tell; the server then decides.
  static Future<DeviceIdentity> load() async {
    if (kIsWeb) return _browser();
    try {
      final map = await _channel.invokeMapMethod<String, String?>('identity');
      final id = map?['id'];
      return DeviceIdentity(
        id: id == null || id.length < 8 ? null : 'android:$id',
        name: map?['name'],
      );
    } on Object {
      return const DeviceIdentity();
    }
  }

  /// The iPhone (Home Screen) version: a browser has no phone id, so it keeps
  /// one of its own. "web:" tells the server it is weaker than a phone's.
  static Future<DeviceIdentity> _browser() async {
    final name = defaultTargetPlatform == TargetPlatform.iOS
        ? 'iPhone'
        : 'Browser';
    try {
      final prefs = await SharedPreferences.getInstance();
      var id = prefs.getString('device_id');
      if (id == null) {
        id = 'web:${const Uuid().v4()}';
        await prefs.setString('device_id', id);
      }
      return DeviceIdentity(id: id, name: name);
    } on Object {
      return DeviceIdentity(name: name);
    }
  }

  Map<String, String> get headers => {
    'x-device-id': ?id,
    // Header values are ASCII only; some phone names are not.
    if (name case final name?) 'x-device-name': Uri.encodeComponent(name),
  };
}
