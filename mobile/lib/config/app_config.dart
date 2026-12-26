/// Runtime/build-time configuration for the ZeroSignal native client.
/// Override at build time via:
///   flutter build apk --release --dart-define=API_BASE_URL=https://zerosignals.vercel.app
class AppConfig {
  static const String apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'https://zerosignals.vercel.app',
  );

  static String get normalizedApiBaseUrl {
    final trimmed = apiBaseUrl.trim();
    return trimmed.endsWith('/')
        ? trimmed.substring(0, trimmed.length - 1)
        : trimmed;
  }

  static String get apiUrl => '$normalizedApiBaseUrl/api';

  /// CSRF header required by ZeroSignal's cookie-authenticated endpoints
  /// (`/api/auth/refresh` and `/api/auth/logout`).
  static const Map<String, String> csrfHeaders = {'X-ZS-CSRF': '1'};

  /// Supported languages matching `shared/src/config.js`.
  static const Map<String, String> languageSpeechLocale = {
    'en': 'en-IN',
    'ta': 'ta-IN',
    'hi': 'hi-IN',
    'te': 'te-IN',
    'ml': 'ml-IN',
    'kn': 'kn-IN',
    'bn': 'bn-IN',
  };

  static const List<String> priorities = ['LOW', 'NORMAL', 'HIGH', 'CRITICAL'];
  static const List<String> categories = [
    'CYCLONE',
    'FLOOD',
    'FIRE',
    'EARTHQUAKE',
    'MEDICAL',
    'OTHER',
  ];
}
