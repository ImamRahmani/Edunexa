/// Token jarak (grid dasar 8dp), sudut membulat, dan batas sentuh Android.
/// Sumber kebenaran: docs/Design/design.md (§3.2) & pro-rules.md.
class AppSpacing {
  const AppSpacing._();

  static const double xs = 4;
  static const double sm = 8;
  static const double md = 16;
  static const double lg = 24;
  static const double xl = 32;

  static const double radiusControl = 12;
  static const double radiusCard = 16;
  static const double radiusHero = 20;
  static const double radiusPill = 9999;

  /// Standar minimum touch target Android pada layar 360px.
  static const double minTouchTarget = 48;
}
