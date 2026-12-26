import 'package:flutter_test/flutter_test.dart';
import 'package:zerosignal_mobile/core/alert_verifier.dart';
import 'package:zerosignal_mobile/core/canonical_json.dart';

void main() {
  // Real Ed25519 vector produced by `server/src/services/signing.js` + `shared/src/compact.js`.
  const serverPublicKeyB64 = 'PM0kHP/Js2GARLl9A22GFFk9iwF8NA8d7odzOFUXZUs=';
  const serverSignatureB64 =
      't+twTnMUqmn3rSAaVdgQi6NKBqG+qVz/aeK0AFyVVteFJBI+6hHfZ/13/pnQxhvUgW9CBgrSmhm1JDpH4LmRCA==';
  const expectedCanonical =
      '{"a":"Move inland immediately","c":"CYCLONE","h":"Cyclone landfall imminent","id":"msg-1","l":"en","p":"C","ts":1735200000,"v":1,"x":1735203600,"z":{"lat":13.08,"lng":80.27,"r":25}}';

  final samplePayload = <String, dynamic>{
    'v': 1,
    'id': 'msg-1',
    'ts': 1735200000,
    'x': 1735203600,
    'p': 'C',
    'c': 'CYCLONE',
    'l': 'en',
    'h': 'Cyclone landfall imminent',
    'a': 'Move inland immediately',
    'z': {'r': 25, 'lng': 80.27, 'lat': 13.08},
  };

  group('canonicalizeJson', () {
    test('matches shared/src/compact.js byte-for-byte with nested sorted keys', () {
      expect(canonicalizeJson(samplePayload), expectedCanonical);
    });

    test('handles arrays preserving element order while sorting inner objects', () {
      final input = [
        {'b': 2, 'a': 1},
        {'z': 9, 'c': 3},
      ];
      expect(canonicalizeJson(input), '[{"a":1,"b":2},{"c":3,"z":9}]');
    });
  });

  group('AlertVerifier', () {
    final verifier = AlertVerifier();

    test('verifies a real Ed25519 signature produced by the Node backend', () async {
      final status = await verifier.verifyPayload(
        payload: samplePayload,
        signatureB64: serverSignatureB64,
        publicKeyB64: serverPublicKeyB64,
      );
      expect(status, VerificationStatus.verified);
    });

    test('rejects a tampered alert headline', () async {
      final tampered = Map<String, dynamic>.from(samplePayload)
        ..['h'] = 'ALL CLEAR — return home';
      final status = await verifier.verifyPayload(
        payload: tampered,
        signatureB64: serverSignatureB64,
        publicKeyB64: serverPublicKeyB64,
      );
      expect(status, VerificationStatus.rejected);
    });

    test('returns unverified when public key is not cached yet', () async {
      final status = await verifier.verifyPayload(
        payload: samplePayload,
        signatureB64: serverSignatureB64,
        publicKeyB64: null,
      );
      expect(status, VerificationStatus.unverified);
    });

    test('aggregates multi-language statuses strictly', () {
      expect(
        AlertVerifier.aggregateStatus({
          'en': VerificationStatus.verified,
          'hi': VerificationStatus.verified,
        }),
        VerificationStatus.verified,
      );
      expect(
        AlertVerifier.aggregateStatus({
          'en': VerificationStatus.verified,
          'hi': VerificationStatus.rejected,
        }),
        VerificationStatus.rejected,
      );
      expect(
        AlertVerifier.aggregateStatus({}),
        VerificationStatus.unverified,
      );
    });
  });
}
