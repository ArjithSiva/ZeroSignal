import 'dart:async';
import 'dart:convert';
import 'package:http/http.dart' as http;
import '../config/app_config.dart';
import '../models/models.dart';
import 'offline_store.dart';

class ApiException implements Exception {
  const ApiException(this.message, {this.statusCode, this.code});

  final String message;
  final int? statusCode;
  final String? code;

  @override
  String toString() => message;
}

/// REST API client for ZeroSignal's live Express/Vercel backend.
///
/// Matches the exact server contracts:
/// - `Authorization: Bearer <accessToken>` on authenticated endpoints
/// - `X-ZS-CSRF: 1` + `Cookie: <refreshCookie>` on `/api/auth/refresh` and `/api/auth/logout`
/// - Single-flight refresh on 401 responses
class ApiClient {
  ApiClient({
    required this.store,
    http.Client? httpClient,
    String? baseUrl,
  })  : _http = httpClient ?? http.Client(),
        _baseUrl = (baseUrl ?? AppConfig.apiUrl).replaceAll(RegExp(r'/$'), '');

  final OfflineStore store;
  final http.Client _http;
  final String _baseUrl;

  String? _accessToken;
  String? _refreshCookie;
  Future<bool>? _refreshInFlight;

  String? get accessToken => _accessToken;

  Future<void> hydrate() async {
    _accessToken = await store.readAccessToken();
    _refreshCookie = await store.readRefreshCookie();
  }

  Future<void> setTokens({String? accessToken, String? refreshCookie}) async {
    _accessToken = accessToken;
    await store.saveAccessToken(accessToken);
    if (refreshCookie != null) {
      _refreshCookie = refreshCookie;
      await store.saveRefreshCookie(refreshCookie);
    }
  }

  Future<void> clearTokens() async {
    _accessToken = null;
    _refreshCookie = null;
    await store.clearAuth();
  }

  String? _extractCookiePair(http.Response res) {
    final raw = res.headers['set-cookie'];
    if (raw == null || raw.isEmpty) return null;
    final firstSemi = raw.indexOf(';');
    final pair = (firstSemi > 0 ? raw.substring(0, firstSemi) : raw).trim();
    return pair.contains('=') ? pair : null;
  }

  Map<String, String> _headers({
    bool json = true,
    bool auth = true,
    bool csrf = false,
    bool includeCookie = false,
  }) {
    final h = <String, String>{};
    if (json) h['Content-Type'] = 'application/json';
    if (auth && _accessToken != null && _accessToken!.isNotEmpty) {
      h['Authorization'] = 'Bearer $_accessToken';
    }
    if (csrf) h.addAll(AppConfig.csrfHeaders);
    if (includeCookie && _refreshCookie != null && _refreshCookie!.isNotEmpty) {
      h['Cookie'] = _refreshCookie!;
    }
    return h;
  }

  Future<dynamic> _request(
    String method,
    String path, {
    Map<String, dynamic>? body,
    bool auth = true,
    bool csrf = false,
    bool includeCookie = false,
    bool retried = false,
    Duration timeout = const Duration(seconds: 20),
  }) async {
    final uri = Uri.parse('$_baseUrl$path');
    final headers = _headers(
      json: body != null,
      auth: auth,
      csrf: csrf,
      includeCookie: includeCookie,
    );

    late http.Response res;
    try {
      switch (method) {
        case 'GET':
          res = await _http.get(uri, headers: headers).timeout(timeout);
        case 'POST':
          res = await _http
              .post(uri, headers: headers, body: body != null ? jsonEncode(body) : null)
              .timeout(timeout);
        case 'PATCH':
          res = await _http
              .patch(uri, headers: headers, body: body != null ? jsonEncode(body) : null)
              .timeout(timeout);
        case 'DELETE':
          res = await _http.delete(uri, headers: headers).timeout(timeout);
        default:
          throw ApiException('Unsupported HTTP method: $method');
      }
    } on TimeoutException {
      throw const ApiException('Server took too long to respond. Try again shortly.');
    } on http.ClientException catch (e) {
      throw ApiException('Network error: ${e.message}');
    }

    if (res.statusCode == 401 &&
        auth &&
        !retried &&
        !path.startsWith('/auth/') &&
        _refreshCookie != null &&
        _refreshCookie!.isNotEmpty) {
      final refreshed = await tryRefresh();
      if (refreshed) {
        return _request(
          method,
          path,
          body: body,
          auth: auth,
          csrf: csrf,
          includeCookie: includeCookie,
          retried: true,
          timeout: timeout,
        );
      }
    }

    final cookie = _extractCookiePair(res);
    if (cookie != null && path.startsWith('/auth/')) {
      _refreshCookie = cookie;
      await store.saveRefreshCookie(cookie);
    }

    dynamic decoded;
    if (res.body.isNotEmpty) {
      try {
        decoded = jsonDecode(res.body);
      } catch (_) {
        decoded = null;
      }
    }

    if (res.statusCode >= 200 && res.statusCode < 300) {
      return decoded;
    }

    final errObj = decoded is Map ? decoded['error'] : null;
    final message = errObj is Map && errObj['message'] != null
        ? errObj['message'].toString()
        : 'Request failed (HTTP ${res.statusCode})';
    final code = errObj is Map ? errObj['code']?.toString() : null;
    throw ApiException(message, statusCode: res.statusCode, code: code);
  }

  // ── Public / Health ──
  Future<bool> checkHealth() async {
    try {
      final data = await _request('GET', '/health', auth: false, timeout: const Duration(seconds: 6));
      return data is Map && data['status'] == 'ok';
    } catch (_) {
      return false;
    }
  }

  Future<String> fetchPublicKey() async {
    final data = await _request('GET', '/alerts/public-key', auth: false);
    final key = data is Map ? data['publicKey']?.toString() : null;
    if (key == null || key.isEmpty) {
      throw const ApiException('Server returned an empty Ed25519 public key.');
    }
    return key;
  }

  Future<List<NewsItem>> fetchOfficialNews() async {
    final data = await _request('GET', '/news', auth: false, timeout: const Duration(seconds: 12));
    if (data is Map && data['items'] is List) {
      return (data['items'] as List)
          .whereType<Map>()
          .map((m) => NewsItem.fromJson(Map<String, dynamic>.from(m)))
          .toList();
    }
    return [];
  }

  // ── Auth ──
  Future<AppUser> login({
    required String email,
    required String password,
    String? totp,
  }) async {
    final data = await _request(
      'POST',
      '/auth/login',
      auth: false,
      body: {
        'email': email.trim().toLowerCase(),
        'password': password,
        if (totp != null && totp.trim().isNotEmpty) 'totp': totp.trim(),
      },
    );
    if (data is! Map || data['token'] == null || data['user'] == null) {
      throw const ApiException('Invalid login response from server.');
    }
    final user = AppUser.fromJson(Map<String, dynamic>.from(data['user'] as Map));
    await setTokens(accessToken: data['token'].toString());
    await store.saveUser(user);
    return user;
  }

  Future<bool> tryRefresh() {
    _refreshInFlight ??= _doRefresh().whenComplete(() => _refreshInFlight = null);
    return _refreshInFlight!;
  }

  Future<bool> _doRefresh() async {
    if (_refreshCookie == null || _refreshCookie!.isEmpty) return false;
    try {
      final data = await _request(
        'POST',
        '/auth/refresh',
        auth: false,
        csrf: true,
        includeCookie: true,
        body: const {},
      );
      if (data is Map && data['token'] != null) {
        await setTokens(accessToken: data['token'].toString());
        if (data['user'] is Map) {
          await store.saveUser(
            AppUser.fromJson(Map<String, dynamic>.from(data['user'] as Map)),
          );
        }
        return true;
      }
      return false;
    } on ApiException catch (e) {
      if (e.statusCode == 401) {
        await clearTokens();
      }
      return false;
    } catch (_) {
      return false;
    }
  }

  Future<void> logout() async {
    try {
      await _request(
        'POST',
        '/auth/logout',
        auth: false,
        csrf: true,
        includeCookie: true,
        body: const {},
        timeout: const Duration(seconds: 6),
      );
    } catch (_) {
      /* always clear local state */
    } finally {
      await clearTokens();
    }
  }

  Future<String> forgotPassword(String email) async {
    final data = await _request(
      'POST',
      '/auth/forgot-password',
      auth: false,
      body: {'email': email.trim().toLowerCase()},
    );
    return (data is Map ? data['message']?.toString() : null) ??
        'If that email has an account, a reset link is on its way.';
  }

  Future<AppUser> fetchMe() async {
    final data = await _request('GET', '/auth/me');
    final user = AppUser.fromJson(Map<String, dynamic>.from(data['user'] as Map));
    await store.saveUser(user);
    return user;
  }

  // ── Broadcasts ──
  Future<List<Broadcast>> fetchBroadcasts({String? status}) async {
    final query = status != null ? '?status=$status&limit=50' : '?limit=50';
    final data = await _request('GET', '/broadcasts$query');
    if (data is Map && data['broadcasts'] is List) {
      return (data['broadcasts'] as List)
          .whereType<Map>()
          .map((m) => Broadcast.fromJson(Map<String, dynamic>.from(m)))
          .toList();
    }
    return [];
  }

  Future<Broadcast> createBroadcast({
    required String title,
    String? description,
    String? scenarioId,
  }) async {
    final data = await _request(
      'POST',
      '/broadcasts',
      body: {
        'title': title.trim(),
        if (description != null && description.trim().isNotEmpty)
          'description': description.trim(),
        if (scenarioId != null && scenarioId.isNotEmpty) 'scenarioId': scenarioId,
      },
    );
    return Broadcast.fromJson(Map<String, dynamic>.from(data['broadcast'] as Map));
  }

  Future<Broadcast> startBroadcast(String broadcastId) async {
    final data = await _request('POST', '/broadcasts/$broadcastId/start');
    return Broadcast.fromJson(Map<String, dynamic>.from(data['broadcast'] as Map));
  }

  Future<Broadcast> stopBroadcast(String broadcastId) async {
    final data = await _request('POST', '/broadcasts/$broadcastId/stop');
    return Broadcast.fromJson(Map<String, dynamic>.from(data['broadcast'] as Map));
  }

  // ── Emergency Alerts ──
  Future<List<EmergencyAlert>> fetchAlerts({String? broadcastId, int limit = 50}) async {
    final params = <String>['limit=$limit'];
    if (broadcastId != null && broadcastId.isNotEmpty) {
      params.add('broadcastId=$broadcastId');
    }
    final data = await _request('GET', '/emergency?${params.join('&')}');
    if (data is Map && data['messages'] is List) {
      return (data['messages'] as List)
          .whereType<Map>()
          .map((m) => EmergencyAlert.fromJson(Map<String, dynamic>.from(m)))
          .toList();
    }
    return [];
  }

  Future<Map<String, dynamic>> analyzeEmergencyText(String text) async {
    final data = await _request('POST', '/emergency/analyze', body: {'text': text.trim()});
    return Map<String, dynamic>.from(data as Map);
  }

  Future<EmergencyAlert> sendEmergencyAlert({
    required String broadcastId,
    required String original,
    required String priority,
    required String category,
    required String summary,
    required String recommendedAction,
    String? analysisId,
    bool isAllClear = false,
  }) async {
    final data = await _request(
      'POST',
      '/emergency',
      body: {
        'broadcastId': broadcastId,
        'original': original.trim(),
        'priority': priority,
        'category': category,
        'summary': summary.trim(),
        'recommendedAction': recommendedAction.trim(),
        if (analysisId != null && analysisId.isNotEmpty) 'analysisId': analysisId,
        if (isAllClear) 'isAllClear': true,
      },
    );
    return EmergencyAlert.fromJson(Map<String, dynamic>.from(data['message'] as Map));
  }

  // ── Presence & Acknowledgements ──
  Future<void> sendPresenceHeartbeat({
    required String broadcastId,
    required String receiverId,
    required String name,
    required String language,
  }) async {
    await _request(
      'POST',
      '/realtime/presence',
      body: {
        'broadcastId': broadcastId,
        'receiverId': receiverId,
        'name': name,
        'language': language,
        'state': {
          'client': 'native-flutter',
          'online': true,
        },
      },
      timeout: const Duration(seconds: 8),
    );
  }

  Future<void> sendAck({
    required String broadcastId,
    required String receiverId,
    required String messageId,
    required String status, // RECEIVED | SAFE | NEED_HELP
  }) async {
    await _request(
      'POST',
      '/realtime/ack',
      body: {
        'broadcastId': broadcastId,
        'receiverId': receiverId,
        'messageId': messageId,
        'status': status,
      },
      timeout: const Duration(seconds: 10),
    );
  }

  Future<({List<ReceiverPresence> receivers, List<DeliveryAck> acks})> fetchOpsSnapshot(
    String broadcastId,
  ) async {
    final data = await _request('GET', '/realtime/ops/$broadcastId');
    final receiversRaw = data is Map ? data['receivers'] : null;
    final acksRaw = data is Map ? data['acks'] : null;
    return (
      receivers: receiversRaw is List
          ? receiversRaw
              .whereType<Map>()
              .map((m) => ReceiverPresence.fromJson(Map<String, dynamic>.from(m)))
              .toList()
          : <ReceiverPresence>[],
      acks: acksRaw is List
          ? acksRaw
              .whereType<Map>()
              .map((m) => DeliveryAck.fromJson(Map<String, dynamic>.from(m)))
              .toList()
          : <DeliveryAck>[],
    );
  }

  // ── Media / LiveKit ──
  Future<LiveKitCredentials?> fetchLiveKitViewerCredentials(String broadcastId) async {
    final data = await _request('POST', '/media/$broadcastId/view-token');
    if (data is! Map) return null;
    final live = data['live'] == true;
    final room = (data['room'] ?? '').toString();
    final chain = data['chain'];
    if (chain is! List) return null;
    for (final entry in chain) {
      if (entry is Map && entry['provider'] == 'livekit') {
        final url = entry['url']?.toString() ?? '';
        final token = entry['token']?.toString() ?? '';
        if (url.isNotEmpty && token.isNotEmpty) {
          return LiveKitCredentials(
            url: url,
            token: token,
            room: room,
            live: live,
          );
        }
      }
    }
    return null;
  }

  // ── Realtime poll fallback (used by RealtimeService) ──
  Future<({List<RealtimeEvent> events, String nextCursor})> pollRealtimeEvents({
    String? since,
    String? broadcastId,
  }) async {
    final params = <String>['mode=poll'];
    if (since != null && since.isNotEmpty) params.add('since=${Uri.encodeQueryComponent(since)}');
    if (broadcastId != null && broadcastId.isNotEmpty) {
      params.add('broadcastId=${Uri.encodeQueryComponent(broadcastId)}');
    }
    final data = await _request(
      'GET',
      '/realtime/events?${params.join('&')}',
      auth: false,
      timeout: const Duration(seconds: 10),
    );
    final eventsRaw = data is Map ? data['events'] : null;
    final nextCursor = (data is Map ? data['nextCursor']?.toString() : null) ?? since ?? '';
    final events = <RealtimeEvent>[];
    if (eventsRaw is List) {
      for (final raw in eventsRaw) {
        if (raw is Map) {
          final payload = raw['payload'];
          events.add(
            RealtimeEvent(
              id: (raw['id'] ?? '').toString(),
              event: (raw['event'] ?? 'message').toString(),
              payload: payload is Map ? Map<String, dynamic>.from(payload) : const {},
            ),
          );
        }
      }
    }
    return (events: events, nextCursor: nextCursor);
  }
}
