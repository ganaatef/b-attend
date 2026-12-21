import 'dart:async';
import 'dart:io' show Platform;

import 'package:geolocator/geolocator.dart';

class LocationFix {
  const LocationFix({
    required this.latitude,
    required this.longitude,
    required this.accuracyMeters,
    required this.isMocked,
    this.timestamp,
  });

  final double latitude;
  final double longitude;
  final double accuracyMeters;

  /// Android's own flag for this fix (Location.isMock / isFromMockProvider).
  final bool isMocked;
  final DateTime? timestamp;
}

enum LocationFailure {
  serviceDisabled,
  permissionDenied,
  permissionDeniedForever,
  reducedAccuracy,
  timeout,
}

class LocationException implements Exception {
  const LocationException(this.failure);
  final LocationFailure failure;

  /// Whether opening the app/location settings can fix it.
  bool get needsSettings =>
      failure == LocationFailure.permissionDeniedForever ||
      failure == LocationFailure.reducedAccuracy ||
      failure == LocationFailure.serviceDisabled;

  @override
  String toString() => 'LocationException($failure)';
}

abstract class LocationService {
  /// A fresh, high-accuracy fix. Throws [LocationException].
  Future<LocationFix> currentFix();

  Future<void> openSettings(LocationFailure failure);
}

/// Picks the best fix from a short burst of high-accuracy GPS fixes.
///
/// If any update in the burst is flagged as mocked, the returned fix is
/// flagged as mocked too, so a spoofing app can't slip one genuine-looking
/// sample past the check.
class GeolocatorLocationService implements LocationService {
  GeolocatorLocationService({
    this.goodEnoughMeters = 20,
    this.window = const Duration(seconds: 12),
    this.hardTimeout = const Duration(seconds: 30),
  });

  final double goodEnoughMeters;
  final Duration window;
  final Duration hardTimeout;

  @override
  Future<LocationFix> currentFix() async {
    if (!await Geolocator.isLocationServiceEnabled()) {
      throw const LocationException(LocationFailure.serviceDisabled);
    }

    var permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) {
      permission = await Geolocator.requestPermission();
    }
    if (permission == LocationPermission.deniedForever) {
      throw const LocationException(LocationFailure.permissionDeniedForever);
    }
    if (permission == LocationPermission.denied ||
        permission == LocationPermission.unableToDetermine) {
      throw const LocationException(LocationFailure.permissionDenied);
    }

    // Android 12+ lets users grant only "approximate" location (~2 km),
    // which is useless for a branch geofence.
    try {
      if (await Geolocator.getLocationAccuracy() ==
          LocationAccuracyStatus.reduced) {
        throw const LocationException(LocationFailure.reducedAccuracy);
      }
    } on LocationException {
      rethrow;
    } on Object {
      // Not supported on this platform/version; continue.
    }

    return _sample();
  }

  LocationSettings _settings(Duration timeLimit) {
    if (Platform.isAndroid) {
      return AndroidSettings(
        accuracy: LocationAccuracy.best,
        distanceFilter: 0,
        timeLimit: timeLimit,
        // Fused provider (Google Play services) for fast, accurate fixes.
        // Android propagates the mock flag to fused locations as well.
        forceLocationManager: false,
      );
    }
    return LocationSettings(
      accuracy: LocationAccuracy.best,
      distanceFilter: 0,
      timeLimit: timeLimit,
    );
  }

  /// Fresh single fixes, one after another, keeping the most accurate.
  ///
  /// Single requests (getCurrentPosition) are used rather than a position
  /// stream: on Android geolocator's stream only runs through its location
  /// service, which the app removes from the manifest because it never tracks
  /// location in the background. Without the service a stream stays silent.
  Future<LocationFix> _sample() async {
    final started = DateTime.now();
    final hardDeadline = started.add(hardTimeout);
    DateTime? windowDeadline;
    Position? best;
    var anyMocked = false;

    while (true) {
      final now = DateTime.now();
      final deadline =
          windowDeadline != null && windowDeadline.isBefore(hardDeadline)
          ? windowDeadline
          : hardDeadline;
      final remaining = deadline.difference(now);
      if (remaining <= const Duration(milliseconds: 500)) break;
      try {
        final position = await Geolocator.getCurrentPosition(
          locationSettings: _settings(remaining),
        );
        if (position.isMocked) {
          anyMocked = true;
          best = position;
          break;
        }
        if (best == null || position.accuracy < best.accuracy) best = position;
        if (position.accuracy <= goodEnoughMeters) break;
        // Got something; give GPS the rest of the window to improve.
        windowDeadline ??= DateTime.now().add(window);
      } on LocationServiceDisabledException {
        throw const LocationException(LocationFailure.serviceDisabled);
      } on PermissionDeniedException {
        throw const LocationException(LocationFailure.permissionDenied);
      } on TimeoutException {
        break;
      } on Object {
        // A transient provider error: try again until the deadline.
        await Future<void>.delayed(const Duration(milliseconds: 500));
      }
    }

    final position = best;
    if (position == null) {
      throw const LocationException(LocationFailure.timeout);
    }
    return LocationFix(
      latitude: position.latitude,
      longitude: position.longitude,
      accuracyMeters: position.accuracy,
      isMocked: anyMocked || position.isMocked,
      timestamp: position.timestamp,
    );
  }

  @override
  Future<void> openSettings(LocationFailure failure) async {
    if (failure == LocationFailure.serviceDisabled) {
      await Geolocator.openLocationSettings();
    } else {
      await Geolocator.openAppSettings();
    }
  }
}
