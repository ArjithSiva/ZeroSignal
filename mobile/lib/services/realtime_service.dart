import 'dart:async';
import 'dart:convert';
import 'package:http/http.dart' as http;
import '../config/app_config.dart';
import '../models/models.dart';
import 'api_client.dart';

/// Pure SSE chunk parser extracted for deterministic unit testing.
List<RealtimeEvent> parseSseBody(String body) {
  final events = <RealtimeEvent>[];
  String currentId = '';
  String currentEvent = 'message';
  final dataLines = <String>[];

  void flush() {
    if (dataLines.isEmpty) {
      currentId = '';
      currentEvent = 'message';
      return;
    }
    final rawData = dataLines.join('\n').trim();
    dataLines.clear();
    Map<String, dynamic> payload = const {};
    if (rawData.isNotEmpty) {
      try {
        final decoded = jsonDecode(rawData);
        if (decoded is Map) {
          payload = Map<String, dynamic>.from(decoded);
        }
      } catch (_) {
        payload = {'raw': rawData};
      }
    }
    events.add(RealtimeEvent(id: currentId, event: currentEvent, payload: payload));
    currentId = '';
    currentEvent = 'message';
  }

  for (final rawLine in const LineSplitter().convert(body)) {
    final line = rawLine.trimRight();
    if (line.isEmpty) {
      flush();
      continue;
    }
    if (line.startsWith(':') || line.startsWith('retry:')) continue;
    if (line.startsWith('id:')) {
      currentId = line.substring(3).trim();
    } else if (line.startsWith('event:')) {
      currentEvent = line.substring(6).trim();
    } else if (line.startsWith('data:')) {
      dataLines.add(line.substring(5).trimLeft());
    }
  }
  flush();
  return events;
}

/// Manages real-time updates from `/api/realtime/events`.
///
/// Strategy:
/// - Connects via bounded SSE first (matching the Vercel serverless backend).
/// - Automatically falls back to `mode=poll` if SSE fails or times out.
/// - Tracks `lastEventId` cursor and filters by `?broadcastId=`.
/// - Pauses / slows polling when the app is backgrounded (`setPaused`).
class RealtimeService {
  RealtimeService({
    required this.api,
    http.Client? httpClient,
    String? baseUrl,
  })  : _http = httpClient ?? http.Client(),
        _baseUrl = (baseUrl ?? AppConfig.apiUrl).replaceAll(RegExp(r'/$'), '');

  final ApiClient api;
  final http.Client _http;
  final String _baseUrl;

  final _controller = StreamController<RealtimeEvent>.broadcast();
  Stream<RealtimeEvent> get stream => _controller.stream;

  Timer? _timer;
  bool _running = false;
  bool _paused = false;
  bool _usePollFallback = false;
  String? _broadcastId;
  String _cursor = '';

  bool get isPollFallback => _usePollFallback;
  String get cursor => _cursor;

  void start({String? broadcastId}) {
    _broadcastId = broadcastId;
    _running = true;
    _scheduleNext(Duration.zero);
  }

  void updateBroadcastId(String? broadcastId) {
    if (_broadcastId == broadcastId) return;
    _broadcastId = broadcastId;
    _cursor = '';
    if (_running && !_paused) {
      _scheduleNext(Duration.zero);
    }
  }

  void setPaused(bool paused) {
    _paused = paused;
    if (paused) {
      _timer?.cancel();
    } else if (_running) {
      _scheduleNext(const Duration(milliseconds: 500));
    }
  }

  void stop() {
    _running = false;
    _timer?.cancel();
    _timer = null;
  }

  void dispose() {
    stop();
    _controller.close();
  }

  void _scheduleNext(Duration delay) {
    _timer?.cancel();
    if (!_running || _paused) return;
    _timer = Timer(delay, () => _tick());
  }

  Future<void> _tick() async {
    if (!_running || _paused) return;

    if (!_usePollFallback) {
      final ok = await _trySse();
      if (ok) {
        _scheduleNext(const Duration(seconds: 2));
        return;
      }
      _usePollFallback = true;
    }

    try {
      final result = await api.pollRealtimeEvents(
        since: _cursor,
        broadcastId: _broadcastId,
      );
      if (result.nextCursor.isNotEmpty) {
        _cursor = result.nextCursor;
      }
      for (final ev in result.events) {
        _controller.add(ev);
      }
      _scheduleNext(const Duration(seconds: 5));
    } catch (_) {
      _scheduleNext(const Duration(seconds: 10));
    }
  }

  Future<bool> _trySse() async {
    final params = <String>['holdMs=3000'];
    if (_cursor.isNotEmpty) params.add('since=${Uri.encodeQueryComponent(_cursor)}');
    if (_broadcastId != null && _broadcastId!.isNotEmpty) {
      params.add('broadcastId=${Uri.encodeQueryComponent(_broadcastId!)}');
    }
    final uri = Uri.parse('$_baseUrl/realtime/events?${params.join('&')}');
    final headers = <String, String>{
      'Accept': 'text/event-stream',
      if (_cursor.isNotEmpty) 'Last-Event-ID': _cursor,
    };

    try {
      final res = await _http.get(uri, headers: headers).timeout(const Duration(seconds: 8));
      if (res.statusCode != 200) return false;
      final contentType = res.headers['content-type'] ?? '';
      if (!contentType.contains('text/event-stream')) return false;

      final parsed = parseSseBody(res.body);
      for (final ev in parsed) {
        if (ev.id.isNotEmpty) _cursor = ev.id;
        _controller.add(ev);
      }
      return true;
    } catch (_) {
      return false;
    }
  }
}
