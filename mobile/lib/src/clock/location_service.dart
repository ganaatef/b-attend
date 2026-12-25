import 'dart:async';

import 'package:flutter/foundation.dart';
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
  ///
  /// [onFix] hears every better fix while GPS is still improving, and the
  /// search stops at the first one that is [enough].
  Future<LocationFix> currentFix({
    void Function(LocationFix fix)? onFix,
    bool Function(LocationFix fix)? enough,
  });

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
    this.window = const Duration(seconds: 4),
    this.hardTimeout = const Duration(seconds: 12),
  });

  final double goodEnoughMeters;
  final Duration window;
  final Duration hardTimeout;

  @override
  Future<LocationFix> currentFix({
    void Function(LocationFix fix)? onFix,
    bool Function(LocationFix fix)? enough,
  }) async {
    if (!await Geolocator.isLocationServiceEnabled().timeout(
      const Duration(seconds: 3),
      onTimeout: () => throw const LocationException(LocationFailure.timeout),
    )) {
      throw const LocationException(LocationFailure.serviceDisabled);
    }

    var permission = await Geolocator.checkPermission().timeout(
      const Duration(seconds: 3),
      onTimeout: () => throw const LocationException(LocationFailure.timeout),
    );
    if (permission == LocationPermission.denied) {
      permission = await Geolocator.requestPermission().timeout(
        const Duration(seconds: 15),
        onTimeout: () => throw const LocationException(LocationFailure.timeout),
      );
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
      if (await Geolocator.getLocationAccuracy().timeout(
            const Duration(seconds: 2),
            onTimeout: () =>
                throw const LocationException(LocationFailure.timeout),
          ) ==
          LocationAccuracyStatus.reduced) {
        throw const LocationException(LocationFailure.reducedAccuracy);
      }
    } on LocationException {
      rethrow;
    } on Object {
      // Not supported on this platform/version; continue.
    }

    return _sample(onFix, enough);
  }

  LocationSettings _settings(
    Duration timeLimit, [
    LocationAccuracy accuracy = LocationAccuracy.best,
  ]) {
    if ((!kIsWeb && defaultTargetPlatform == TargetPlatform.android)) {
      return AndroidSettings(
        accuracy: accuracy,
        distanceFilter: 0,
        timeLimit: timeLimit,
        // Fused provider (Google Play services) for fast, accurate fixes.
        // Android propagates the mock flag to fused locations as well.
        forceLocationManager: false,
      );
    }
    return LocationSettings(
      accuracy: accuracy,
      distanceFilter: 0,
      timeLimit: timeLimit,
    );
  }

  static LocationFix _fix(Position p, {bool mocked = false}) => LocationFix(
    latitude: p.latitude,
    longitude: p.longitude,
    accuracyMeters: p.accuracy,
    isMocked: mocked || p.isMocked,
    timestamp: p.timestamp,
  );

  /// Fresh single fixes, one after another, keeping the most accurate.
  ///
  /// Single requests (getCurrentPosition) are used rather than a position
  /// stream: on Android geolocator's stream only runs through its location
  /// service, which the app removes from the manifest because it never tracks
  /// location in the background. Without the service a stream stays silent.
  ///
  /// Indoors GPS can take many seconds, so the phone's position of the last
  /// minute and a Wi-Fi/network fix are used as well, whichever comes first.
  Future<LocationFix> _sample(
    void Function(LocationFix fix)? onFix,
    bool Function(LocationFix fix)? enough,
  ) async {
    final hardDeadline = DateTime.now().add(hardTimeout);
    DateTime? windowDeadline;
    Position? best;
    var anyMocked = false;
    final done = Completer<void>();

    void offer(Position position) {
      if (done.isCompleted) return;
      if (position.isMocked) {
        anyMocked = true;
        best = position;
        done.complete();
        return;
      }
      final known = best;
      if (known == null || position.accuracy < known.accuracy) {
        best = position;
        final fix = _fix(position);
        onFix?.call(fix);
        if (position.accuracy <= goodEnoughMeters ||
            (enough?.call(fix) ?? false)) {
          done.complete();
        }
      }
      // Got something; give GPS the rest of the window to improve.
      windowDeadline ??= DateTime.now().add(window);
    }

    try {
      final last = await Geolocator.getLastKnownPosition().timeout(
        const Duration(seconds: 1),
        onTimeout: () => null,
      );
      if (last != null &&
          !last.isMocked &&
          DateTime.now().difference(last.timestamp).abs() <=
              const Duration(minutes: 1)) {
        offer(last);
      }
    } on Object {
      // Not kept on this phone.
    }

    if (!done.isCompleted) {
      const quick = Duration(seconds: 6);
      unawaited(
        Geolocator.getCurrentPosition(
          locationSettings: _settings(quick, LocationAccuracy.medium),
        ).then(offer, onError: (Object _) {}),
      );
    }

    while (!done.isCompleted) {
      final end = windowDeadline;
      final deadline = end != null && end.isBefore(hardDeadline)
          ? end
          : hardDeadline;
      final remaining = deadline.difference(DateTime.now());
      if (remaining <= const Duration(milliseconds: 500)) break;
      try {
        final next = Geolocator.getCurrentPosition(
          locationSettings: _settings(remaining),
        ).then(offer)..ignore();
        await Future.any([next, done.future]).timeout(remaining);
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
    if (!done.isCompleted) done.complete();
    if (position == null) {
      throw const LocationException(LocationFailure.timeout);
    }
    return _fix(position, mocked: anyMocked);
  }

  @override
  Future<void> openSettings(LocationFailure failure) async {
    if (kIsWeb) return; // A browser cannot open the phone's settings.
    if (failure == LocationFailure.serviceDisabled) {
      await Geolocator.openLocationSettings();
    } else {
      await Geolocator.openAppSettings();
    }
  }
}
