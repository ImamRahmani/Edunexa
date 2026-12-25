import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

abstract class AuthStorage {
  Future<String?> getAccessToken();
  Future<String?> getRefreshToken();
  Future<String?> getAdminWhatsappNumber();
  Future<void> saveTokens({
    required String accessToken,
    required String refreshToken,
  });
  Future<void> saveAdminWhatsappNumber(String number);
  Future<void> clearTokens();
}

class SharedPrefsAuthStorage implements AuthStorage {
  static const _accessTokenKey = 'edunexa_mobile_access_token';
  static const _refreshTokenKey = 'edunexa_mobile_refresh_token';
  static const _adminWaKey = 'edunexa_mobile_admin_whatsapp';

  @override
  Future<String?> getAccessToken() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_accessTokenKey);
  }

  @override
  Future<String?> getRefreshToken() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_refreshTokenKey);
  }

  @override
  Future<String?> getAdminWhatsappNumber() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_adminWaKey);
  }

  @override
  Future<void> saveTokens({
    required String accessToken,
    required String refreshToken,
  }) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_accessTokenKey, accessToken);
    await prefs.setString(_refreshTokenKey, refreshToken);
  }

  @override
  Future<void> saveAdminWhatsappNumber(String number) async {
    if (number.trim().isEmpty) return;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_adminWaKey, number.trim());
  }

  @override
  Future<void> clearTokens() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_accessTokenKey);
    await prefs.remove(_refreshTokenKey);
  }
}

final authStorageProvider = Provider<AuthStorage>((ref) {
  return SharedPrefsAuthStorage();
});
