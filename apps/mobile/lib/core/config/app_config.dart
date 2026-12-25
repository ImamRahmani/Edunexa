/// Konfigurasi runtime aplikasi Android Edunexa Home.
/// Override saat build APK dengan:
/// `--dart-define=API_BASE_URL=https://domain-anda/api/v1`
class AppConfig {
  const AppConfig._();

  /// Default `10.0.2.2:8080` mengarah ke host laptop (Caddy lokal) dari Android Emulator.
  static const String apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://10.0.2.2:8080/api/v1',
  );

  static const Duration connectTimeout = Duration(seconds: 15);
  static const Duration receiveTimeout = Duration(seconds: 15);
}
