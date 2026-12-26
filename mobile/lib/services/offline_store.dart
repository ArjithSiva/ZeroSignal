import 'dart:convert';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/models.dart';

/// Persists authentication tokens in platform-secure storage (Keystore on Android,
/// Credential Manager / DPAPI on Windows) and caches non-secret offline state
/// (user profile, Ed25519 public key, verified alerts, NDMA SACHET news, prefs)
/// in [SharedPreferences] so cold-starting in Airplane Mode works immediately.
class OfflineStore {
  OfflineStore({
    FlutterSecureStorage? secureStorage,
    this._prefs,
  }) : _secure = secureStorage ?? const FlutterSecureStorage();

  final FlutterSecureStorage _secure;
  SharedPreferences? _prefs;

  static const _kAccessToken = 'zs_access_token';
  static const _kRefreshCookie = 'zs_refresh_cookie';
  static const _kReceiverId = 'zs_receiver_id';

  static const _kUser = 'zs_cached_user';
  static const _kPublicKey = 'zs_ed25519_public_key';
  static const _kBroadcasts = 'zs_cached_broadcasts';
  static const _kAlerts = 'zs_cached_alerts';
  static const _kNews = 'zs_cached_news';
  static const _kThemeMode = 'zs_theme_mode';
  static const _kEasyRead = 'zs_easy_read';
  static const _kSelectedBroadcastId = 'zs_selected_broadcast_id';

  Future<SharedPreferences> _getPrefs() async =>
      _prefs ??= await SharedPreferences.getInstance();

  // ── Secure session credentials ──
  Future<void> saveAccessToken(String? token) async {
    try {
      if (token == null || token.isEmpty) {
        await _secure.delete(key: _kAccessToken);
      } else {
        await _secure.write(key: _kAccessToken, value: token);
      }
    } catch (_) {
      /* fallback gracefully in headless test envs */
    }
  }

  Future<String?> readAccessToken() async {
    try {
      return await _secure.read(key: _kAccessToken);
    } catch (_) {
      return null;
    }
  }

  Future<void> saveRefreshCookie(String? cookieHeader) async {
    try {
      if (cookieHeader == null || cookieHeader.isEmpty) {
        await _secure.delete(key: _kRefreshCookie);
      } else {
        await _secure.write(key: _kRefreshCookie, value: cookieHeader);
      }
    } catch (_) {}
  }

  Future<String?> readRefreshCookie() async {
    try {
      return await _secure.read(key: _kRefreshCookie);
    } catch (_) {
      return null;
    }
  }

  Future<String> getOrCreateReceiverId() async {
    final prefs = await _getPrefs();
    final existing = prefs.getString(_kReceiverId);
    if (existing != null && existing.isNotEmpty) return existing;
    final generated = 'native-${DateTime.now().millisecondsSinceEpoch}';
    await prefs.setString(_kReceiverId, generated);
    return generated;
  }

  // ── Cached user profile ──
  Future<void> saveUser(AppUser? user) async {
    final prefs = await _getPrefs();
    if (user == null) {
      await prefs.remove(_kUser);
    } else {
      await prefs.setString(_kUser, jsonEncode(user.toJson()));
    }
  }

  Future<AppUser?> readUser() async {
    final prefs = await _getPrefs();
    final raw = prefs.getString(_kUser);
    if (raw == null || raw.isEmpty) return null;
    try {
      return AppUser.fromJson(Map<String, dynamic>.from(jsonDecode(raw) as Map));
    } catch (_) {
      return null;
    }
  }

  // ── Ed25519 public key ──
  Future<void> savePublicKey(String? keyB64) async {
    final prefs = await _getPrefs();
    if (keyB64 == null || keyB64.isEmpty) {
      await prefs.remove(_kPublicKey);
    } else {
      await prefs.setString(_kPublicKey, keyB64);
    }
  }

  Future<String?> readPublicKey() async {
    final prefs = await _getPrefs();
    return prefs.getString(_kPublicKey);
  }

  // ── Broadcasts cache ──
  Future<void> saveBroadcasts(List<Broadcast> broadcasts) async {
    final prefs = await _getPrefs();
    await prefs.setString(
      _kBroadcasts,
      jsonEncode(broadcasts.map((b) => b.toJson()).toList()),
    );
  }

  Future<List<Broadcast>> readBroadcasts() async {
    final prefs = await _getPrefs();
    final raw = prefs.getString(_kBroadcasts);
    if (raw == null || raw.isEmpty) return [];
    try {
      final list = jsonDecode(raw) as List;
      return list
          .whereType<Map>()
          .map((m) => Broadcast.fromJson(Map<String, dynamic>.from(m)))
          .toList();
    } catch (_) {
      return [];
    }
  }

  Future<void> saveSelectedBroadcastId(String? id) async {
    final prefs = await _getPrefs();
    if (id == null || id.isEmpty) {
      await prefs.remove(_kSelectedBroadcastId);
    } else {
      await prefs.setString(_kSelectedBroadcastId, id);
    }
  }

  Future<String?> readSelectedBroadcastId() async {
    final prefs = await _getPrefs();
    return prefs.getString(_kSelectedBroadcastId);
  }

  // ── Verified alerts cache ──
  Future<void> saveAlerts(List<EmergencyAlert> alerts) async {
    final prefs = await _getPrefs();
    await prefs.setString(
      _kAlerts,
      jsonEncode(alerts.take(50).map((a) => a.toJson()).toList()),
    );
  }

  Future<List<EmergencyAlert>> readAlerts() async {
    final prefs = await _getPrefs();
    final raw = prefs.getString(_kAlerts);
    if (raw == null || raw.isEmpty) return [];
    try {
      final list = jsonDecode(raw) as List;
      return list
          .whereType<Map>()
          .map((m) => EmergencyAlert.fromJson(Map<String, dynamic>.from(m)))
          .toList();
    } catch (_) {
      return [];
    }
  }

  // ── NDMA SACHET news cache ──
  Future<void> saveNews(List<NewsItem> items) async {
    final prefs = await _getPrefs();
    await prefs.setString(
      _kNews,
      jsonEncode(items.map((n) => n.toJson()).toList()),
    );
  }

  Future<List<NewsItem>> readNews() async {
    final prefs = await _getPrefs();
    final raw = prefs.getString(_kNews);
    if (raw == null || raw.isEmpty) return [];
    try {
      final list = jsonDecode(raw) as List;
      return list
          .whereType<Map>()
          .map((m) => NewsItem.fromJson(Map<String, dynamic>.from(m)))
          .toList();
    } catch (_) {
      return [];
    }
  }

  // ── UI preferences ──
  Future<void> saveThemeMode(String mode) async {
    final prefs = await _getPrefs();
    await prefs.setString(_kThemeMode, mode);
  }

  Future<String> readThemeMode() async {
    final prefs = await _getPrefs();
    return prefs.getString(_kThemeMode) ?? 'dark';
  }

  Future<void> saveEasyRead(bool enabled) async {
    final prefs = await _getPrefs();
    await prefs.setBool(_kEasyRead, enabled);
  }

  Future<bool> readEasyRead() async {
    final prefs = await _getPrefs();
    return prefs.getBool(_kEasyRead) ?? false;
  }

  /// Clear cached auth/profile on explicit sign-out.
  Future<void> clearAuth() async {
    await saveAccessToken(null);
    await saveRefreshCookie(null);
    await saveUser(null);
  }
}
