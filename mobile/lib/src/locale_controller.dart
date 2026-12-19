import 'package:flutter/widgets.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Arabic first; the employee can switch to English and the choice is kept.
class LocaleController extends ChangeNotifier {
  LocaleController({Locale initial = arabic}) : _locale = initial;

  static const Locale arabic = Locale('ar');
  static const Locale english = Locale('en');
  static const List<Locale> supported = [arabic, english];
  static const String _prefKey = 'battend.locale';

  Locale _locale;
  Locale get locale => _locale;
  bool get isArabic => _locale.languageCode == 'ar';

  static Future<LocaleController> load() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final code = prefs.getString(_prefKey);
      return LocaleController(initial: code == 'en' ? english : arabic);
    } on Object {
      return LocaleController();
    }
  }

  Future<void> toggle() => setLocale(isArabic ? english : arabic);

  Future<void> setLocale(Locale locale) async {
    if (locale == _locale) return;
    _locale = locale;
    notifyListeners();
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_prefKey, locale.languageCode);
    } on Object {
      // Preference persistence is best effort.
    }
  }
}
