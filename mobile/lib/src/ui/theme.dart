import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

/// Midnight navy, white sheets on a cool ground, and brass. Brass marks "now"
/// and the clock-in button and nothing else; other colours only ever mean a
/// state (done, waiting, wrong).
abstract final class BrandColors {
  /// Ink and paper.
  static const ink = Color(0xFF10233B);
  static const paper = Color(0xFFEFF2F6);
  static const sheet = Color(0xFFFFFFFF);

  /// The same two at night.
  static const night = Color(0xFF0C1A2C);
  static const nightSheet = Color(0xFF16283F);
  static const chalk = Color(0xFFF4F6F9);

  /// Brass: 8.9:1 against midnight.
  static const brass = Color(0xFFE6B65C);
  static const brassDeep = Color(0xFF8A5B0B);
}

/// Colours the ColorScheme has no slot for.
@immutable
class BrandTheme extends ThemeExtension<BrandTheme> {
  const BrandTheme({
    required this.success,
    required this.onSuccessContainer,
    required this.successContainer,
    required this.warning,
    required this.warningContainer,
    required this.onWarningContainer,
    required this.rule,
    required this.now,
  });

  static const light = BrandTheme(
    success: Color(0xFF17703A),
    successContainer: Color(0xFFDDEFE2),
    onSuccessContainer: Color(0xFF0F4424),
    warning: Color(0xFF94560A),
    warningContainer: Color(0xFFF7E8CB),
    onWarningContainer: Color(0xFF5C3505),
    rule: Color(0xFFE4E8EE),
    now: BrandColors.brassDeep,
  );

  static const dark = BrandTheme(
    success: Color(0xFF7CCB95),
    successContainer: Color(0xFF1F3A29),
    onSuccessContainer: Color(0xFFC5E8D0),
    warning: Color(0xFFE5B567),
    warningContainer: Color(0xFF3D3019),
    onWarningContainer: Color(0xFFF3DDB3),
    rule: Color(0xFF263A54),
    now: BrandColors.brass,
  );

  /// Text and icons for accepted / approved.
  final Color success;
  final Color successContainer;
  final Color onSuccessContainer;

  /// Text and icons for pending / needs review.
  final Color warning;
  final Color warningContainer;
  final Color onWarningContainer;

  /// The ruled line between rows.
  final Color rule;

  /// "Now" on the day ruler, today in a list, something waiting.
  final Color now;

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
      rule: c(rule, other.rule),
      now: c(now, other.now),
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
  /// Fields and buttons, notices, sheets.
  static const double s = 10;
  static const double m = 14;
  static const double l = 20;
  static const double xl = 28;
}

const String fontFamily = 'IBM Plex Sans Arabic';

ThemeData buildAppTheme(Brightness brightness) {
  final dark = brightness == Brightness.dark;
  final brand = dark ? BrandTheme.dark : BrandTheme.light;
  final base = ColorScheme.fromSeed(
    seedColor: BrandColors.ink,
    brightness: brightness,
  );
  final scheme = dark
      ? base.copyWith(
          primary: BrandColors.chalk,
          onPrimary: BrandColors.ink,
          primaryContainer: const Color(0xFF223753),
          onPrimaryContainer: BrandColors.chalk,
          secondary: BrandColors.brass,
          onSecondary: BrandColors.ink,
          secondaryContainer: const Color(0xFF223753),
          onSecondaryContainer: BrandColors.chalk,
          tertiary: const Color(0xFFB3C0D0),
          onTertiary: BrandColors.ink,
          surface: BrandColors.night,
          onSurface: BrandColors.chalk,
          onSurfaceVariant: const Color(0xFFA5B3C5),
          surfaceContainerLowest: const Color(0xFF081322),
          surfaceContainerLow: BrandColors.nightSheet,
          surfaceContainer: BrandColors.nightSheet,
          surfaceContainerHigh: const Color(0xFF1C304A),
          surfaceContainerHighest: const Color(0xFF223753),
          outline: const Color(0xFF7C8DA3),
          outlineVariant: const Color(0xFF263A54),
          error: const Color(0xFFF08A7E),
          onError: const Color(0xFF35100B),
          errorContainer: const Color(0xFF432420),
          onErrorContainer: const Color(0xFFF7CFC9),
          inverseSurface: BrandColors.chalk,
          onInverseSurface: BrandColors.ink,
          shadow: Colors.black,
        )
      : base.copyWith(
          primary: BrandColors.ink,
          onPrimary: Colors.white,
          primaryContainer: const Color(0xFFE6ECF4),
          onPrimaryContainer: BrandColors.ink,
          secondary: BrandColors.brassDeep,
          onSecondary: Colors.white,
          secondaryContainer: const Color(0xFFE6ECF4),
          onSecondaryContainer: BrandColors.ink,
          tertiary: const Color(0xFF42566E),
          onTertiary: Colors.white,
          surface: BrandColors.paper,
          onSurface: BrandColors.ink,
          onSurfaceVariant: const Color(0xFF55657A),
          surfaceContainerLowest: Colors.white,
          surfaceContainerLow: BrandColors.sheet,
          surfaceContainer: const Color(0xFFF3F5F9),
          surfaceContainerHigh: const Color(0xFFE6ECF4),
          surfaceContainerHighest: const Color(0xFFD7DFE9),
          outline: const Color(0xFF6B7A8F),
          outlineVariant: const Color(0xFFE0E5EC),
          error: const Color(0xFFB3301F),
          onError: Colors.white,
          errorContainer: const Color(0xFFF7E0DB),
          onErrorContainer: const Color(0xFF6E1B10),
          inverseSurface: BrandColors.ink,
          onInverseSurface: Colors.white,
          shadow: Colors.black,
        );

  final typography = Typography.material2021(platform: TargetPlatform.android);
  final baseText = (dark ? typography.white : typography.black).apply(
    fontFamily: fontFamily,
    bodyColor: scheme.onSurface,
    displayColor: scheme.onSurface,
  );
  TextStyle? t(
    TextStyle? style,
    double size,
    FontWeight weight,
    double height,
  ) => style?.copyWith(
    fontSize: size,
    fontWeight: weight,
    height: height,
    letterSpacing: 0,
  );
  const bold = FontWeight.w700;
  const semi = FontWeight.w600;
  const regular = FontWeight.w400;
  final text = baseText.copyWith(
    // The clock.
    displayLarge: t(baseText.displayLarge, 64, bold, 1.05),
    displayMedium: t(baseText.displayMedium, 48, bold, 1.1),
    displaySmall: t(baseText.displaySmall, 38, bold, 1.15),
    headlineMedium: t(baseText.headlineMedium, 28, bold, 1.3),
    headlineSmall: t(baseText.headlineSmall, 23, bold, 1.35),
    titleLarge: t(baseText.titleLarge, 20, bold, 1.4),
    titleMedium: t(baseText.titleMedium, 16, semi, 1.45),
    titleSmall: t(baseText.titleSmall, 14.5, semi, 1.45),
    bodyLarge: t(baseText.bodyLarge, 16, regular, 1.55),
    bodyMedium: t(baseText.bodyMedium, 14.5, regular, 1.55),
    bodySmall: t(baseText.bodySmall, 13, regular, 1.5),
    labelLarge: t(baseText.labelLarge, 14.5, semi, 1.4),
    labelMedium: t(baseText.labelMedium, 13, FontWeight.w500, 1.4),
    labelSmall: t(baseText.labelSmall, 12, FontWeight.w500, 1.4),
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
      // The bar is the page itself: no band.
      backgroundColor: scheme.surface,
      foregroundColor: scheme.onSurface,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
      systemOverlayStyle: dark
          ? SystemUiOverlayStyle.light
          : SystemUiOverlayStyle.dark,
      titleTextStyle: text.headlineSmall,
    ),
    cardTheme: CardThemeData(
      elevation: 0,
      margin: const EdgeInsets.only(bottom: Gap.m),
      color: scheme.surfaceContainerLow,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(Radii.l),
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
        side: BorderSide(color: scheme.outline.withValues(alpha: 0.6)),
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
      elevation: 0,
      highlightElevation: 0,
      extendedTextStyle: text.labelLarge?.copyWith(fontSize: 15),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(Radii.l),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: scheme.surfaceContainerLow,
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
      shape: buttonShape,
      side: BorderSide(color: brand.rule),
      backgroundColor: scheme.surfaceContainerLow,
      selectedColor: scheme.primary,
      showCheckmark: false,
      labelStyle: text.labelMedium?.copyWith(
        fontWeight: FontWeight.w600,
        color: WidgetStateColor.resolveWith(
          (states) => states.contains(WidgetState.selected)
              ? scheme.onPrimary
              : scheme.onSurface,
        ),
      ),
    ),
    listTileTheme: ListTileThemeData(
      minTileHeight: 56,
      iconColor: scheme.onSurfaceVariant,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(Radii.l),
      ),
    ),
    tabBarTheme: TabBarThemeData(
      labelColor: scheme.onSurface,
      unselectedLabelColor: scheme.onSurfaceVariant,
      labelStyle: text.titleSmall,
      unselectedLabelStyle: text.titleSmall?.copyWith(
        fontWeight: FontWeight.w400,
      ),
      indicatorColor: scheme.onSurface,
      indicatorSize: TabBarIndicatorSize.label,
      dividerColor: brand.rule,
    ),
    dividerTheme: DividerThemeData(color: scheme.outlineVariant, space: 1),
    navigationBarTheme: NavigationBarThemeData(
      height: 68,
      elevation: 0,
      backgroundColor: scheme.surfaceContainerLow,
      surfaceTintColor: Colors.transparent,
      shadowColor: Colors.transparent,
      indicatorColor: scheme.primaryContainer,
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
          fontSize: 12,
          fontWeight: states.contains(WidgetState.selected)
              ? FontWeight.w700
              : FontWeight.w400,
          color: states.contains(WidgetState.selected)
              ? scheme.primary
              : scheme.onSurfaceVariant,
        ),
      ),
    ),
    bottomSheetTheme: BottomSheetThemeData(
      backgroundColor: scheme.surfaceContainerLow,
      surfaceTintColor: Colors.transparent,
      showDragHandle: true,
      dragHandleColor: scheme.outlineVariant,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(Radii.xl)),
      ),
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: scheme.surfaceContainerLow,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(Radii.xl),
      ),
      titleTextStyle: text.titleLarge,
      contentTextStyle: text.bodyLarge,
    ),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      backgroundColor: scheme.inverseSurface,
      contentTextStyle: text.bodyMedium?.copyWith(
        color: scheme.onInverseSurface,
      ),
      actionTextColor: scheme.onInverseSurface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(Radii.m),
      ),
    ),
    progressIndicatorTheme: ProgressIndicatorThemeData(
      color: scheme.primary,
      refreshBackgroundColor: scheme.surfaceContainerLow,
    ),
    datePickerTheme: DatePickerThemeData(
      backgroundColor: scheme.surfaceContainerLow,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(Radii.xl),
      ),
    ),
  );
}
