# Keep the Flutter plugins the staff app depends on under their real names,
# so release builds pass scripts/verify-staff-apk-plugins.py and plugin
# registration never depends on R8 renaming.
-keep class com.it_nomads.fluttersecurestorage.** { *; }
-keep class com.baseflow.geolocator.** { *; }
-keep class io.flutter.plugins.sharedpreferences.** { *; }
-keep class io.flutter.plugins.firebase.** { *; }
# Medical-certificate upload: camera/gallery and PDF pickers.
-keep class io.flutter.plugins.imagepicker.** { *; }
-keep class com.mr.flutter.plugin.filepicker.** { *; }
