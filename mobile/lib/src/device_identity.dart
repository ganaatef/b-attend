import 'package:flutter/services.dart';

/// Which phone this is, so the server can keep one phone per employee.
class DeviceIdentity {
  const DeviceIdentity({this.id, this.name});

  final String? id;
  final String? name;

  static const _channel = MethodChannel('app.battend.staff/device');

  /// Empty when the platform cannot tell; the server then decides.
  static Future<DeviceIdentity> load() async {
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

  Map<String, String> get headers => {
    'x-device-id': ?id,
    // Header values are ASCII only; some phone names are not.
    if (name case final name?) 'x-device-name': Uri.encodeComponent(name),
  };
}
