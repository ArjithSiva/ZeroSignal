import 'package:material_ui/material_ui.dart';

/// ZeroSignal design tokens matching `client/src/index.css` & `shared/src/config.js`.
class AppColors {
  // Dark operations-center palette
  static const darkCanvas = Color(0xFF070B14);
  static const darkSurface = Color(0xFF0D1422);
  static const darkRaised = Color(0xFF121B2E);
  static const darkInk = Color(0xFFF8FAFC);
  static const darkMuted = Color(0xFF94A3B8);
  static const darkLine = Color(0x2994A3B8);

  // Crisp light palette
  static const lightCanvas = Color(0xFFF3F6FB);
  static const lightSurface = Color(0xFFFFFFFF);
  static const lightRaised = Color(0xFFE9EEF6);
  static const lightInk = Color(0xFF0B1324);
  static const lightMuted = Color(0xFF46556B);
  static const lightLine = Color(0x210F172A);

  // Brand & semantic status colors
  static const primaryDark = Color(0xFF22D3EE);
  static const primaryLight = Color(0xFF0E7490);
  static const success = Color(0xFF22C55E);
  static const warning = Color(0xFFF59E0B);
  static const critical = Color(0xFFEF4444);
  static const criticalFill = Color(0xFFDC2626);
  static const successFill = Color(0xFF15803D);

  static Color priorityColor(String priority, {bool isDark = true}) {
    switch (priority.toUpperCase()) {
      case 'CRITICAL':
        return isDark ? critical : const Color(0xFFB91C1C);
      case 'HIGH':
        return isDark ? warning : const Color(0xFFA14A09);
      case 'NORMAL':
        return isDark ? primaryDark : primaryLight;
      default:
        return isDark ? darkMuted : lightMuted;
    }
  }
}

class AppTheme {
  static ThemeData dark() {
    const scheme = ColorScheme.dark(
      primary: AppColors.primaryDark,
      onPrimary: Color(0xFF04121A),
      secondary: Color(0xFFA78BFA),
      surface: AppColors.darkSurface,
      onSurface: AppColors.darkInk,
      error: AppColors.critical,
      onError: Colors.white,
    );
    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.dark,
      colorScheme: scheme,
      scaffoldBackgroundColor: AppColors.darkCanvas,
      cardTheme: CardThemeData(
        color: AppColors.darkSurface,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(14),
          side: const BorderSide(color: AppColors.darkLine),
        ),
      ),
      appBarTheme: const AppBarTheme(
        backgroundColor: AppColors.darkSurface,
        foregroundColor: AppColors.darkInk,
        elevation: 0,
        centerTitle: false,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: AppColors.darkRaised,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: AppColors.darkLine),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: AppColors.darkLine),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: AppColors.primaryDark, width: 1.6),
        ),
      ),
    );
  }

  static ThemeData light() {
    const scheme = ColorScheme.light(
      primary: AppColors.primaryLight,
      onPrimary: Colors.white,
      secondary: Color(0xFF6D28D9),
      surface: AppColors.lightSurface,
      onSurface: AppColors.lightInk,
      error: Color(0xFFB91C1C),
      onError: Colors.white,
    );
    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.light,
      colorScheme: scheme,
      scaffoldBackgroundColor: AppColors.lightCanvas,
      cardTheme: CardThemeData(
        color: AppColors.lightSurface,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(14),
          side: const BorderSide(color: AppColors.lightLine),
        ),
      ),
      appBarTheme: const AppBarTheme(
        backgroundColor: AppColors.lightSurface,
        foregroundColor: AppColors.lightInk,
        elevation: 0,
        centerTitle: false,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: AppColors.lightRaised,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: AppColors.lightLine),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: AppColors.lightLine),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: AppColors.primaryLight, width: 1.6),
        ),
      ),
    );
  }
}
