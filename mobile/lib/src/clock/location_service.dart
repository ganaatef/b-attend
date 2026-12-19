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

/// Picks the best fix from a short burst of high-accuracy GPS updates.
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

  LocationSettings _settings() {
    if (Platform.isAndroid) {
      return AndroidSettings(
        accuracy: LocationAccuracy.best,
        distanceFilter: 0,
        intervalDuration: const Duration(seconds: 1),
        // Fused provider (Google Play services) for fast, accurate fixes.
        // Android propagates the mock flag to fused locations as well.
        forceLocationManager: false,
      );
    }
    return const LocationSettings(
      accuracy: LocationAccuracy.best,
      distanceFilter: 0,
    );
  }

  Future<LocationFix> _sample() async {
    final completer = Completer<LocationFix>();
    Position? best;
    var anyMocked = false;
    StreamSubscription<Position>? subscription;
    Timer? windowTimer;
    Timer? hardTimer;

    LocationFix toFix(Position position) => LocationFix(
      latitude: position.latitude,
      longitude: position.longitude,
      accuracyMeters: position.accuracy,
      isMocked: anyMocked || position.isMocked,
      timestamp: position.timestamp,
    );

    void finish() {
      if (completer.isCompleted) return;
      windowTimer?.cancel();
      hardTimer?.cancel();
      unawaited(subscription?.cancel());
      final position = best;
      if (position == null) {
        completer.completeError(
          const LocationException(LocationFailure.timeout),
        );
      } else {
        completer.complete(toFix(position));
      }
    }

    subscription = Geolocator.getPositionStream(locationSettings: _settings())
        .listen(
          (position) {
            if (position.isMocked) {
              anyMocked = true;
              best = position;
              finish();
              return;
            }
            if (best == null || position.accuracy < best!.accuracy) {
              best = position;
            }
            if (position.accuracy <= goodEnoughMeters) {
              finish();
            } else {
              // Got something; give GPS the rest of the window to improve.
              windowTimer ??= Timer(window, finish);
            }
          },
          onError: (Object error) {
            if (error is LocationServiceDisabledException) {
              if (!completer.isCompleted) {
                windowTimer?.cancel();
                hardTimer?.cancel();
                unawaited(subscription?.cancel());
                completer.completeError(
                  const LocationException(LocationFailure.serviceDisabled),
                );
              }
              return;
            }
            finish();
          },
        );
    hardTimer = Timer(hardTimeout, finish);
    return completer.future;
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
