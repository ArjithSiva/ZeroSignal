import 'package:flutter_test/flutter_test.dart';
import 'package:zerosignal_mobile/services/realtime_service.dart';

void main() {
  group('parseSseBody', () {
    test('parses retry, multiple events, ids, event names, and JSON payloads', () {
      const sse = '''
retry: 3000

: heartbeat comment
id: 1700000000-1
event: alert:received
data: {"alert":{"id":"a1","broadcastId":"b1","priority":"CRITICAL","summary":"Evacuate"}}

id: 1700000000-2
event: broadcast:status
data: {"broadcastId":"b1","status":"LIVE"}

''';

      final events = parseSseBody(sse);
      expect(events.length, 2);

      expect(events[0].id, '1700000000-1');
      expect(events[0].event, 'alert:received');
      expect((events[0].payload['alert'] as Map)['id'], 'a1');

      expect(events[1].id, '1700000000-2');
      expect(events[1].event, 'broadcast:status');
      expect(events[1].payload['status'], 'LIVE');
    });

    test('handles empty SSE stream cleanly', () {
      expect(parseSseBody('retry: 3000\n\n'), isEmpty);
    });
  });
}
