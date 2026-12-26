import 'dart:async';
import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:material_ui/material_ui.dart';
import '../core/alert_verifier.dart';
import '../models/models.dart';
import '../services/api_client.dart';
import '../services/offline_store.dart';
import '../services/realtime_service.dart';
import '../services/tts_service.dart';

class AppState extends ChangeNotifier {
  AppState({
    required this.store,
    required this.api,
    required this.verifier,
    required this.realtime,
    required this.tts,
    Connectivity? connectivity,
  }) : _connectivity = connectivity ?? Connectivity();

  final OfflineStore store;
  final ApiClient api;
  final AlertVerifier verifier;
  final RealtimeService realtime;
  final TtsService tts;
  final Connectivity _connectivity;

  bool _initialized = false;
  bool _loading = false;
  bool _isOnline = true;
  bool _easyRead = false;
  ThemeMode _themeMode = ThemeMode.dark;

  AppUser? _user;
  String? _publicKeyB64;
  String _receiverId = 'native-pending';

  List<Broadcast> _broadcasts = [];
  String? _selectedBroadcastId;
  List<EmergencyAlert> _alerts = [];
  List<NewsItem> _news = [];
  List<ReceiverPresence> _opsReceivers = [];
  List<DeliveryAck> _opsAcks = [];

  String? _errorMessage;
  String? _statusNotice;
  bool _isBackgrounded = false;

  StreamSubscription<List<ConnectivityResult>>? _connSub;
  StreamSubscription<RealtimeEvent>? _realtimeSub;
  Timer? _heartbeatTimer;

  // Getters
  bool get initialized => _initialized;
  bool get loading => _loading;
  bool get isOnline => _isOnline;
  bool get easyRead => _easyRead;
  ThemeMode get themeMode => _themeMode;
  bool get isAuthenticated => _user != null;
  AppUser? get user => _user;
  String? get publicKeyB64 => _publicKeyB64;
  String get receiverId => _receiverId;

  List<Broadcast> get broadcasts => _broadcasts;
  Broadcast? get selectedBroadcast {
    if (_selectedBroadcastId == null) return _broadcasts.isNotEmpty ? _broadcasts.first : null;
    for (final b in _broadcasts) {
      if (b.id == _selectedBroadcastId) return b;
    }
    return _broadcasts.isNotEmpty ? _broadcasts.first : null;
  }

  List<EmergencyAlert> get alerts => _alerts;
  List<EmergencyAlert> get activeBroadcastAlerts {
    final activeId = selectedBroadcast?.id;
    if (activeId == null) return _alerts;
    final filtered = _alerts.where((a) => a.broadcastId == activeId).toList();
    return filtered.isNotEmpty ? filtered : _alerts;
  }

  List<NewsItem> get news => _news;
  List<ReceiverPresence> get opsReceivers => _opsReceivers;
  List<DeliveryAck> get opsAcks => _opsAcks;
  String? get errorMessage => _errorMessage;
  String? get statusNotice => _statusNotice;
  bool get usingPollFallback => realtime.isPollFallback;

  Future<void> initialize() async {
    if (_initialized) return;

    await api.hydrate();
    _receiverId = await store.getOrCreateReceiverId();

    // Load preferences & cached offline state immediately (Airplane Mode cold start).
    final savedTheme = await store.readThemeMode();
    _themeMode = savedTheme == 'light' ? ThemeMode.light : ThemeMode.dark;
    _easyRead = await store.readEasyRead();
    _user = await store.readUser();
    _publicKeyB64 = await store.readPublicKey();
    _broadcasts = await store.readBroadcasts();
    _selectedBroadcastId = await store.readSelectedBroadcastId();
    _news = await store.readNews();

    final cachedAlerts = await store.readAlerts();
    _alerts = await _verifyAlertList(cachedAlerts);

    _initialized = true;
    notifyListeners();

    // Start connectivity listener.
    try {
      final results = await _connectivity.checkConnectivity();
      _isOnline = results.any((r) => r != ConnectivityResult.none);
      _connSub = _connectivity.onConnectivityChanged.listen((results) {
        final nowOnline = results.any((r) => r != ConnectivityResult.none);
        if (nowOnline != _isOnline) {
          _isOnline = nowOnline;
          notifyListeners();
          if (nowOnline && _user != null) {
            refreshAll();
          }
        }
      });
    } catch (_) {
      _isOnline = true;
    }

    // Subscribe to realtime events.
    _realtimeSub = realtime.stream.listen(_handleRealtimeEvent);

    // Refresh live data in background if online.
    await refreshPublicData();
    if (_user != null && _isOnline) {
      await _syncAuthenticatedSession();
    }
  }

  void handleLifecycleState(AppLifecycleState state) {
    final backgrounded =
        state == AppLifecycleState.paused || state == AppLifecycleState.detached;
    if (backgrounded == _isBackgrounded) return;
    _isBackgrounded = backgrounded;
    realtime.setPaused(backgrounded);
    if (backgrounded) {
      _heartbeatTimer?.cancel();
    } else if (_user != null) {
      _startHeartbeat();
      if (_isOnline) {
        refreshAll();
      }
    }
  }

  Future<void> _syncAuthenticatedSession() async {
    try {
      final freshUser = await api.fetchMe();
      _user = freshUser;
    } on ApiException catch (e) {
      if (e.statusCode == 401) {
        final refreshed = await api.tryRefresh();
        if (refreshed) {
          _user = await store.readUser();
        } else {
          // Only sign out if server explicitly rejected credentials (not offline).
          _user = null;
          realtime.stop();
          _heartbeatTimer?.cancel();
          notifyListeners();
          return;
        }
      }
    } catch (_) {
      // Keep cached offline session when unreachable.
    }
    notifyListeners();
    await refreshAll();
    realtime.start(broadcastId: selectedBroadcast?.id);
    _startHeartbeat();
  }

  Future<void> refreshPublicData() async {
    if (!_isOnline) return;
    try {
      final key = await api.fetchPublicKey();
      _publicKeyB64 = key;
      await store.savePublicKey(key);
      _alerts = await _verifyAlertList(_alerts);
    } catch (_) {}

    try {
      final items = await api.fetchOfficialNews();
      if (items.isNotEmpty) {
        _news = items;
        await store.saveNews(items);
      }
    } catch (_) {}
    notifyListeners();
  }

  Future<void> refreshAll() async {
    if (_user == null) return;
    _errorMessage = null;
    notifyListeners();

    await refreshPublicData();
    if (!_isOnline) return;

    try {
      final list = await api.fetchBroadcasts();
      _broadcasts = list;
      await store.saveBroadcasts(list);
      if (_selectedBroadcastId == null && list.isNotEmpty) {
        final liveFirst = list.where((b) => b.isLive).toList();
        _selectedBroadcastId = liveFirst.isNotEmpty ? liveFirst.first.id : list.first.id;
        await store.saveSelectedBroadcastId(_selectedBroadcastId);
      }
      realtime.updateBroadcastId(selectedBroadcast?.id);
    } catch (e) {
      _errorMessage = e.toString();
    }

    try {
      final fetched = await api.fetchAlerts(
        broadcastId: selectedBroadcast?.id,
        limit: 50,
      );
      final verified = await _verifyAlertList(fetched);
      _alerts = verified;
      // Cache only alerts that are verified (or keep existing if none).
      final toCache = verified
          .where((a) => a.verificationStatus == VerificationStatus.verified)
          .toList();
      if (toCache.isNotEmpty) {
        await store.saveAlerts(toCache);
      }
    } catch (_) {}

    if (_user?.isStaff == true && selectedBroadcast != null) {
      await refreshOpsSnapshot();
    }

    notifyListeners();
  }

  Future<void> refreshOpsSnapshot() async {
    final b = selectedBroadcast;
    if (b == null || _user?.isStaff != true || !_isOnline) return;
    try {
      final snap = await api.fetchOpsSnapshot(b.id);
      _opsReceivers = snap.receivers;
      _opsAcks = snap.acks;
      notifyListeners();
    } catch (_) {}
  }

  Future<List<EmergencyAlert>> _verifyAlertList(List<EmergencyAlert> input) async {
    final out = <EmergencyAlert>[];
    for (final a in input) {
      if (a.signed.isEmpty) {
        out.add(a.copyWith(verificationStatus: VerificationStatus.unverified));
        continue;
      }
      final map = await verifier.verifyAllLanguages(
        signedMap: a.signed,
        publicKeyB64: _publicKeyB64,
      );
      out.add(a.copyWith(verificationStatus: AlertVerifier.aggregateStatus(map)));
    }
    return out;
  }

  Future<bool> signIn({
    required String email,
    required String password,
    String? totp,
  }) async {
    _loading = true;
    _errorMessage = null;
    notifyListeners();
    try {
      final loggedIn = await api.login(email: email, password: password, totp: totp);
      _user = loggedIn;
      _loading = false;
      notifyListeners();
      await refreshAll();
      realtime.start(broadcastId: selectedBroadcast?.id);
      _startHeartbeat();
      return true;
    } on ApiException catch (e) {
      _errorMessage = e.message;
      _loading = false;
      notifyListeners();
      return false;
    } catch (e) {
      _errorMessage = e.toString();
      _loading = false;
      notifyListeners();
      return false;
    }
  }

  Future<String> requestPasswordReset(String email) async {
    return api.forgotPassword(email);
  }

  Future<void> signOut() async {
    realtime.stop();
    _heartbeatTimer?.cancel();
    await tts.stop();
    await api.logout();
    _user = null;
    _broadcasts = [];
    _alerts = [];
    _opsReceivers = [];
    _opsAcks = [];
    _selectedBroadcastId = null;
    _errorMessage = null;
    _statusNotice = null;
    await store.saveSelectedBroadcastId(null);
    notifyListeners();
  }

  Future<void> selectBroadcast(String broadcastId) async {
    if (_selectedBroadcastId == broadcastId) return;
    _selectedBroadcastId = broadcastId;
    await store.saveSelectedBroadcastId(broadcastId);
    realtime.updateBroadcastId(broadcastId);
    notifyListeners();
    await refreshAll();
    _sendHeartbeat();
  }

  Future<void> sendReceiverReply({
    required String messageId,
    required String status, // RECEIVED | SAFE | NEED_HELP
  }) async {
    final b = selectedBroadcast;
    if (b == null) return;
    try {
      await api.sendAck(
        broadcastId: b.id,
        receiverId: _receiverId,
        messageId: messageId,
        status: status,
      );
      _statusNotice = 'Sent status: $status';
    } catch (e) {
      _errorMessage = 'Could not send reply: $e';
    }
    notifyListeners();
  }

  Future<void> speakAlert(EmergencyAlert alert) async {
    final text = '${alert.priority} ${alert.category} alert. '
        '${alert.summary}. ${alert.recommendedAction}';
    await tts.speak(text, languageCode: _user?.preferredLanguage ?? 'en');
  }

  Future<void> stopSpeaking() => tts.stop();

  // ── Broadcaster Actions ──
  Future<Broadcast?> createAndStartBroadcast({
    required String title,
    String? description,
    String scenarioId = 'cyclone',
    bool startImmediately = true,
  }) async {
    _loading = true;
    _errorMessage = null;
    notifyListeners();
    try {
      var b = await api.createBroadcast(
        title: title,
        description: description,
        scenarioId: scenarioId,
      );
      if (startImmediately) {
        b = await api.startBroadcast(b.id);
      }
      _broadcasts = [b, ..._broadcasts.where((x) => x.id != b.id)];
      _selectedBroadcastId = b.id;
      await store.saveBroadcasts(_broadcasts);
      await store.saveSelectedBroadcastId(b.id);
      _statusNotice = startImmediately
          ? 'Broadcast is now LIVE.'
          : 'Broadcast scheduled.';
      _loading = false;
      notifyListeners();
      return b;
    } catch (e) {
      _errorMessage = e.toString();
      _loading = false;
      notifyListeners();
      return null;
    }
  }

  Future<void> toggleBroadcastLive(Broadcast broadcast) async {
    _loading = true;
    _errorMessage = null;
    notifyListeners();
    try {
      final updated = broadcast.isLive
          ? await api.stopBroadcast(broadcast.id)
          : await api.startBroadcast(broadcast.id);
      _broadcasts = _broadcasts.map((b) => b.id == updated.id ? updated : b).toList();
      await store.saveBroadcasts(_broadcasts);
      _statusNotice = updated.isLive ? 'Broadcast started (LIVE).' : 'Broadcast ended.';
    } catch (e) {
      _errorMessage = e.toString();
    } finally {
      _loading = false;
      notifyListeners();
    }
  }

  Future<Map<String, dynamic>?> analyzeDraft(String text) async {
    _loading = true;
    _errorMessage = null;
    notifyListeners();
    try {
      return await api.analyzeEmergencyText(text);
    } catch (e) {
      _errorMessage = e.toString();
      return null;
    } finally {
      _loading = false;
      notifyListeners();
    }
  }

  Future<bool> dispatchAlert({
    required String original,
    required String priority,
    required String category,
    required String summary,
    required String recommendedAction,
    String? analysisId,
    bool isAllClear = false,
  }) async {
    final b = selectedBroadcast;
    if (b == null) {
      _errorMessage = 'Select or create a broadcast first.';
      notifyListeners();
      return false;
    }
    _loading = true;
    _errorMessage = null;
    notifyListeners();
    try {
      final sent = await api.sendEmergencyAlert(
        broadcastId: b.id,
        original: original,
        priority: priority,
        category: category,
        summary: summary,
        recommendedAction: recommendedAction,
        analysisId: analysisId,
        isAllClear: isAllClear,
      );
      final verified = (await _verifyAlertList([sent])).first;
      _alerts = [verified, ..._alerts.where((a) => a.id != verified.id)];
      _statusNotice = 'Alert sent (${verified.priority}).';
      await refreshOpsSnapshot();
      return true;
    } catch (e) {
      _errorMessage = e.toString();
      return false;
    } finally {
      _loading = false;
      notifyListeners();
    }
  }

  // ── Preferences ──
  Future<void> toggleTheme() async {
    _themeMode = _themeMode == ThemeMode.dark ? ThemeMode.light : ThemeMode.dark;
    await store.saveThemeMode(_themeMode == ThemeMode.light ? 'light' : 'dark');
    notifyListeners();
  }

  Future<void> toggleEasyRead() async {
    _easyRead = !_easyRead;
    await store.saveEasyRead(_easyRead);
    notifyListeners();
  }

  void clearMessages() {
    _errorMessage = null;
    _statusNotice = null;
    notifyListeners();
  }

  void _startHeartbeat() {
    _heartbeatTimer?.cancel();
    if (_user == null) return;
    _sendHeartbeat();
    _heartbeatTimer = Timer.periodic(
      const Duration(seconds: 20),
      (_) => _sendHeartbeat(),
    );
  }

  Future<void> _sendHeartbeat() async {
    final u = _user;
    final b = selectedBroadcast;
    if (u == null || b == null || !_isOnline || _isBackgrounded) return;
    try {
      await api.sendPresenceHeartbeat(
        broadcastId: b.id,
        receiverId: _receiverId,
        name: u.name,
        language: u.preferredLanguage,
      );
    } catch (_) {}
  }

  Future<void> _handleRealtimeEvent(RealtimeEvent ev) async {
    if (ev.event == 'alert:received') {
      final alertRaw = ev.payload['alert'];
      if (alertRaw is Map) {
        final parsed = EmergencyAlert.fromJson(Map<String, dynamic>.from(alertRaw));
        final verified = (await _verifyAlertList([parsed])).first;
        _alerts = [verified, ..._alerts.where((a) => a.id != verified.id)];
        if (verified.verificationStatus == VerificationStatus.verified) {
          await store.saveAlerts(
            _alerts
                .where((a) => a.verificationStatus == VerificationStatus.verified)
                .toList(),
          );
        }
        notifyListeners();
      }
    } else if (ev.event == 'broadcast:status') {
      if (_isOnline) {
        await refreshAll();
      }
    }
  }

  @override
  void dispose() {
    _connSub?.cancel();
    _realtimeSub?.cancel();
    _heartbeatTimer?.cancel();
    realtime.dispose();
    super.dispose();
  }
}
