package app.battend.staff

import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine

class MainActivity : FlutterActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        PlayIntegrityChannel(applicationContext).attach(flutterEngine.dartExecutor.binaryMessenger)
    }
}
