import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

/// B-Attend brand tokens, shared with the web app (src/app/globals.css).
abstract final class BrandColors {
  /// Deep navy: text on light surfaces and the darkest gradient stop.
  static const navy = Color(0xFF0B2545);

  /// The "ink" behind hero areas (login, dark mode).
  static const ink = Color(0xFF050D20);
  static const ink2 = Color(0xFF0B1530);

  /// Primary blue (white text on it is 5.7:1).
  static const blue = Color(0xFF1565C0);
  static const blueDeep = Color(0xFF0B4A8F);

  /// Lighter end of the primary gradient (white text on it is 4.6:1).
  static const blueBright = Color(0xFF0277BD);

  /// Glow colours, used only for light and shadow, never behind text.
  static const glowBlue = Color(0xFF1E88E5);
  static const glowCyan = Color(0xFF22D3EE);
  static const glowTeal = Color(0xFF2DD4BF);

  /// Light page background and the map tint.
  static const mist = Color(0xFFF3F5F9);
  static const mapTint = Color(0xFFE8F1FB);

  /// Dark-mode surfaces.
  static const night = Color(0xFF0A172F);
  static const nightCard = Color(0xFF0F1E3D);
  static const nightRaised = Color(0xFF16264A);
}

/// Colours and decorations the ColorScheme has no slot for.
@immutable
class BrandTheme extends ThemeExtension<BrandTheme> {
  const BrandTheme({
    required this.success,
    required this.onSuccessContainer,
    required this.successContainer,
    required this.warning,
    required this.warningContainer,
    required this.onWarningContainer,
    required this.cardShadow,
    required this.liftShadow,
    required this.cardBorder,
    required this.glassFill,
    required this.glassBorder,
    required this.map,
    required this.mapLines,
  });

  static const light = BrandTheme(
    success: Color(0xFF15803D),
    successContainer: Color(0xFFDCFCE7),
    onSuccessContainer: Color(0xFF14532D),
    warning: Color(0xFFB45309),
    warningContainer: Color(0xFFFEF3C7),
    onWarningContainer: Color(0xFF78350F),
    cardShadow: [
      BoxShadow(color: Color(0x0D0B2545), blurRadius: 2, offset: Offset(0, 1)),
      BoxShadow(
        color: Color(0x1F0B2545),
        blurRadius: 20,
        spreadRadius: -14,
        offset: Offset(0, 8),
      ),
    ],
    liftShadow: [
      BoxShadow(color: Color(0x0D0B2545), blurRadius: 4, offset: Offset(0, 2)),
      BoxShadow(
        color: Color(0x520B2545),
        blurRadius: 44,
        spreadRadius: -20,
        offset: Offset(0, 22),
      ),
    ],
    cardBorder: Color(0xFFE3EAF4),
    glassFill: Color(0xF5FFFFFF),
    glassBorder: Color(0x99FFFFFF),
    map: BrandColors.mapTint,
    mapLines: Color(0x0F0B2545),
  );

  static const dark = BrandTheme(
    success: Color(0xFF4ADE80),
    successContainer: Color(0xFF0F3B26),
    onSuccessContainer: Color(0xFFBBF7D0),
    warning: Color(0xFFFBBF24),
    warningContainer: Color(0xFF3D2A07),
    onWarningContainer: Color(0xFFFDE68A),
    cardShadow: [
      BoxShadow(color: Color(0x4D000000), blurRadius: 2, offset: Offset(0, 1)),
      BoxShadow(
        color: Color(0xB3000000),
        blurRadius: 32,
        spreadRadius: -18,
        offset: Offset(0, 12),
      ),
    ],
    liftShadow: [
      BoxShadow(color: Color(0x4D000000), blurRadius: 4, offset: Offset(0, 2)),
      BoxShadow(
        color: Color(0xCC000000),
        blurRadius: 48,
        spreadRadius: -20,
        offset: Offset(0, 24),
      ),
    ],
    cardBorder: Color(0x14FFFFFF),
    glassFill: Color(0xEB0F1E3D),
    glassBorder: Color(0x1AFFFFFF),
    map: Color(0xFF102544),
    mapLines: Color(0x12FFFFFF),
  );

  /// Text and icons for accepted / approved.
  final Color success;
  final Color successContainer;
  final Color onSuccessContainer;

  /// Text and icons for pending / needs review.
  final Color warning;
  final Color warningContainer;
  final Color onWarningContainer;

  /// Soft two-layer shadows, like --shadow-card and --shadow-lift on the web.
  final List<BoxShadow> cardShadow;
  final List<BoxShadow> liftShadow;
  final Color cardBorder;

  /// Frosted card over the ink background (login).
  final Color glassFill;
  final Color glassBorder;

  /// The drawn map behind the geofence.
  final Color map;
  final Color mapLines;

  /// Primary action: navy to bright blue. White text passes AA on every stop.
  static const LinearGradient primaryGradient = LinearGradient(
    begin: AlignmentDirectional.topStart,
    end: AlignmentDirectional.bottomEnd,
    colors: [BrandColors.blueDeep, BrandColors.blue, BrandColors.blueBright],
  );

  /// Clock-out: warm, so the two actions never look alike.
  static const LinearGradient clockOutGradient = LinearGradient(
    begin: AlignmentDirectional.topStart,
    end: AlignmentDirectional.bottomEnd,
    colors: [Color(0xFF9A3412), Color(0xFFC2410C), Color(0xFFB45309)],
  );

  static BrandTheme of(BuildContext context) =>
      Theme.of(context).extension<BrandTheme>() ??
      (Theme.of(context).brightness == Brightness.dark ? dark : light);

  @override
  BrandTheme copyWith() => this;

  @override
  BrandTheme lerp(BrandTheme? other, double t) {
    if (other == null) return this;
    Color c(Color a, Color b) => Color.lerp(a, b, t)!;
    return BrandTheme(
      success: c(success, other.success),
      successContainer: c(successContainer, other.successContainer),
      onSuccessContainer: c(onSuccessContainer, other.onSuccessContainer),
      warning: c(warning, other.warning),
      warningContainer: c(warningContainer, other.warningContainer),
      onWarningContainer: c(onWarningContainer, other.onWarningContainer),
      cardShadow: BoxShadow.lerpList(cardShadow, other.cardShadow, t)!,
      liftShadow: BoxShadow.lerpList(liftShadow, other.liftShadow, t)!,
      cardBorder: c(cardBorder, other.cardBorder),
      glassFill: c(glassFill, other.glassFill),
      glassBorder: c(glassBorder, other.glassBorder),
      map: c(map, other.map),
      mapLines: c(mapLines, other.mapLines),
    );
  }
}

/// Motion tokens. Everything is short and eased; nothing loops forever.
abstract final class AppMotion {
  static const Duration fast = Durations.short3;
  static const Duration standard = Durations.medium2;
  static const Duration emphasized = Durations.long1;
  static const Curve standardCurve = Easing.standard;
  static const Curve enterCurve = Easing.emphasizedDecelerate;

  /// A small overshoot, for the verdict badge popping in.
  static const Curve pop = Curves.easeOutBack;

  /// One breath of the clock button / geofence ring.
  static const Duration pulse = Duration(milliseconds: 2400);

  /// The pulse plays this many times, then rests: it draws the eye when the
  /// screen opens or the state changes without running down the battery.
  static const int pulseCount = 3;

  /// Delay between list items as they fade in.
  static const Duration stagger = Duration(milliseconds: 60);

  /// True when the system asks for no motion (reduce motion, or a screen
  /// reader / switch access is navigating).
  static bool reduced(BuildContext context) =>
      MediaQuery.maybeDisableAnimationsOf(context) == true ||
      MediaQuery.maybeAccessibleNavigationOf(context) == true;
}

/// Spacing scale.
abstract final class Gap {
  static const double xs = 4;
  static const double s = 8;
  static const double m = 12;
  static const double l = 16;
  static const double xl = 20;
  static const double xxl = 28;
  static const double page = 20;
}

/// Corner radii.
abstract final class Radii {
  static const double s = 10;
  static const double m = 14;
  static const double l = 16;
  static const double xl = 24;
}

const String fontFamily = 'Cairo';

ThemeData buildAppTheme(Brightness brightness) {
  final dark = brightness == Brightness.dark;
  final brand = dark ? BrandTheme.dark : BrandTheme.light;
  final base = ColorScheme.fromSeed(
    seedColor: BrandColors.blue,
    brightness: brightness,
  );
  final scheme = dark
      ? base.copyWith(
          primary: const Color(0xFF7CC0FF),
          onPrimary: const Color(0xFF04122B),
          primaryContainer: const Color(0xFF11305A),
          onPrimaryContainer: const Color(0xFFD6E8FF),
          secondary: const Color(0xFF67E8F9),
          onSecondary: const Color(0xFF032530),
          secondaryContainer: const Color(0xFF123A52),
          onSecondaryContainer: const Color(0xFFCFF6FF),
          tertiary: BrandColors.glowTeal,
          surface: BrandColors.night,
          onSurface: const Color(0xFFF1F5FB),
          onSurfaceVariant: const Color(0xFFA9B6CC),
          surfaceContainerLowest: const Color(0xFF081329),
          surfaceContainerLow: BrandColors.nightCard,
          surfaceContainer: BrandColors.nightCard,
          surfaceContainerHigh: BrandColors.nightRaised,
          surfaceContainerHighest: const Color(0xFF1E2F52),
          outline: const Color(0xFF8A9AB5),
          outlineVariant: const Color(0xFF233659),
          error: const Color(0xFFF87171),
          onError: const Color(0xFF2A0606),
          errorContainer: const Color(0xFF4A1414),
          onErrorContainer: const Color(0xFFFECACA),
          inverseSurface: const Color(0xFFE6EEF8),
          onInverseSurface: BrandColors.navy,
          shadow: Colors.black,
        )
      : base.copyWith(
          primary: BrandColors.blue,
          onPrimary: Colors.white,
          primaryContainer: const Color(0xFFE3EFFC),
          onPrimaryContainer: BrandColors.navy,
          secondary: BrandColors.navy,
          onSecondary: Colors.white,
          secondaryContainer: const Color(0xFFE6F1FB),
          onSecondaryContainer: BrandColors.navy,
          tertiary: const Color(0xFF0E7490),
          surface: BrandColors.mist,
          onSurface: BrandColors.navy,
          onSurfaceVariant: const Color(0xFF4A5B78),
          surfaceContainerLowest: Colors.white,
          surfaceContainerLow: Colors.white,
          surfaceContainer: const Color(0xFFF0F4FA),
          surfaceContainerHigh: const Color(0xFFE9EFF7),
          surfaceContainerHighest: const Color(0xFFE2E8F0),
          outline: const Color(0xFF64748B),
          outlineVariant: const Color(0xFFDCE4EF),
          error: const Color(0xFFDC2626),
          onError: Colors.white,
          errorContainer: const Color(0xFFFEE2E2),
          onErrorContainer: const Color(0xFF7F1D1D),
          inverseSurface: BrandColors.navy,
          onInverseSurface: Colors.white,
          shadow: BrandColors.navy,
        );

  final typography = Typography.material2021(platform: TargetPlatform.android);
  final baseText = (dark ? typography.white : typography.black).apply(
    fontFamily: fontFamily,
    bodyColor: scheme.onSurface,
    displayColor: scheme.onSurface,
  );
  final text = baseText.copyWith(
    displaySmall: baseText.displaySmall?.copyWith(
      fontWeight: FontWeight.w800,
      letterSpacing: -0.5,
    ),
    headlineMedium: baseText.headlineMedium?.copyWith(
      fontWeight: FontWeight.w800,
      letterSpacing: -0.3,
    ),
    headlineSmall: baseText.headlineSmall?.copyWith(
      fontWeight: FontWeight.w700,
      letterSpacing: -0.2,
    ),
    titleLarge: baseText.titleLarge?.copyWith(fontWeight: FontWeight.w700),
    titleMedium: baseText.titleMedium?.copyWith(fontWeight: FontWeight.w700),
    titleSmall: baseText.titleSmall?.copyWith(fontWeight: FontWeight.w600),
    labelLarge: baseText.labelLarge?.copyWith(fontWeight: FontWeight.w700),
    bodyMedium: baseText.bodyMedium?.copyWith(height: 1.45),
    bodyLarge: baseText.bodyLarge?.copyWith(height: 1.45),
  );

  final buttonShape = RoundedRectangleBorder(
    borderRadius: BorderRadius.circular(Radii.m),
  );
  final fieldBorder = OutlineInputBorder(
    borderRadius: BorderRadius.circular(Radii.m),
    borderSide: BorderSide(color: scheme.outlineVariant),
  );

  return ThemeData(
    useMaterial3: true,
    fontFamily: fontFamily,
    colorScheme: scheme,
    brightness: brightness,
    scaffoldBackgroundColor: scheme.surface,
    textTheme: text,
    visualDensity: VisualDensity.standard,
    extensions: [brand],
    appBarTheme: AppBarTheme(
      // One navy band across the whole app; pages sit under it.
      backgroundColor: BrandColors.ink2,
      foregroundColor: Colors.white,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
      systemOverlayStyle: SystemUiOverlayStyle.light,
      titleTextStyle: text.titleLarge?.copyWith(
        fontWeight: FontWeight.w700,
        color: Colors.white,
      ),
    ),
    cardTheme: CardThemeData(
      elevation: 0,
      margin: const EdgeInsets.only(bottom: Gap.m),
      color: scheme.surfaceContainerLow,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(Radii.l),
        side: BorderSide(color: brand.cardBorder),
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: const Size(64, 52),
        shape: buttonShape,
        textStyle: text.labelLarge?.copyWith(fontSize: 16),
        padding: const EdgeInsets.symmetric(horizontal: 20),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: const Size(64, 52),
        shape: buttonShape,
        foregroundColor: scheme.primary,
        side: BorderSide(color: scheme.primary.withValues(alpha: 0.35)),
        textStyle: text.labelLarge,
        padding: const EdgeInsets.symmetric(horizontal: 16),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        minimumSize: const Size(48, 48),
        shape: buttonShape,
        textStyle: text.labelLarge,
      ),
    ),
    iconButtonTheme: IconButtonThemeData(
      style: IconButton.styleFrom(minimumSize: const Size(48, 48)),
    ),
    floatingActionButtonTheme: FloatingActionButtonThemeData(
      backgroundColor: scheme.primary,
      foregroundColor: scheme.onPrimary,
      elevation: 4,
      highlightElevation: 6,
      extendedTextStyle: text.labelLarge?.copyWith(fontSize: 15),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(Radii.l),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: dark ? BrandColors.nightRaised : const Color(0xFFF4F7FC),
      contentPadding: const EdgeInsetsDirectional.symmetric(
        horizontal: 16,
        vertical: 16,
      ),
      border: fieldBorder,
      enabledBorder: fieldBorder,
      focusedBorder: fieldBorder.copyWith(
        borderSide: BorderSide(color: scheme.primary, width: 2),
      ),
      errorBorder: fieldBorder.copyWith(
        borderSide: BorderSide(color: scheme.error),
      ),
      focusedErrorBorder: fieldBorder.copyWith(
        borderSide: BorderSide(color: scheme.error, width: 2),
      ),
      prefixIconColor: scheme.onSurfaceVariant,
      suffixIconColor: scheme.onSurfaceVariant,
    ),
    chipTheme: ChipThemeData(
      shape: const StadiumBorder(),
      side: BorderSide(color: brand.cardBorder),
      backgroundColor: scheme.surfaceContainerLow,
      labelStyle: text.labelMedium?.copyWith(fontWeight: FontWeight.w600),
    ),
    listTileTheme: ListTileThemeData(
      minTileHeight: 56,
      iconColor: scheme.onSurfaceVariant,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(Radii.l),
      ),
    ),
    tabBarTheme: const TabBarThemeData(
      // Tabs always sit on the navy band.
      labelColor: Colors.white,
      unselectedLabelColor: Color(0xFFA9B9D3),
      indicatorColor: BrandColors.glowCyan,
      indicatorSize: TabBarIndicatorSize.label,
      dividerColor: Colors.transparent,
    ),
    dividerTheme: DividerThemeData(color: scheme.outlineVariant, space: 1),
    navigationBarTheme: NavigationBarThemeData(
      height: 72,
      elevation: 0,
      backgroundColor: dark ? BrandColors.nightCard : Colors.white,
      surfaceTintColor: Colors.transparent,
      shadowColor: Colors.transparent,
      indicatorColor: dark ? const Color(0xFF1C3D6E) : const Color(0xFFDCEBFC),
      indicatorShape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(Radii.m),
      ),
      labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
      iconTheme: WidgetStateProperty.resolveWith(
        (states) => IconThemeData(
          size: 24,
          color: states.contains(WidgetState.selected)
              ? scheme.primary
              : scheme.onSurfaceVariant,
        ),
      ),
      labelTextStyle: WidgetStateProperty.resolveWith(
        (states) => text.labelSmall?.copyWith(
          fontSize: 11.5,
          fontWeight: states.contains(WidgetState.selected)
              ? FontWeight.w800
              : FontWeight.w500,
          color: states.contains(WidgetState.selected)
              ? scheme.primary
              : scheme.onSurfaceVariant,
        ),
      ),
    ),
    bottomSheetTheme: BottomSheetThemeData(
      backgroundColor: dark ? BrandColors.nightCard : Colors.white,
      surfaceTintColor: Colors.transparent,
      showDragHandle: true,
      dragHandleColor: scheme.outlineVariant,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(Radii.xl)),
      ),
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: dark ? BrandColors.nightCard : Colors.white,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(Radii.xl),
      ),
      titleTextStyle: text.titleLarge,
      contentTextStyle: text.bodyLarge,
    ),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      backgroundColor: dark ? const Color(0xFFE6EEF8) : BrandColors.navy,
      contentTextStyle: text.bodyMedium?.copyWith(
        color: dark ? BrandColors.navy : Colors.white,
      ),
      actionTextColor: dark ? BrandColors.blue : const Color(0xFF7CC0FF),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(Radii.m),
      ),
    ),
    progressIndicatorTheme: ProgressIndicatorThemeData(
      color: scheme.primary,
      refreshBackgroundColor: dark ? BrandColors.nightRaised : Colors.white,
    ),
    datePickerTheme: DatePickerThemeData(
      backgroundColor: dark ? BrandColors.nightCard : Colors.white,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(Radii.xl),
      ),
    ),
  );
}
