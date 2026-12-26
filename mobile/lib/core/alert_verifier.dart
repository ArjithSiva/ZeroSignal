import 'dart:convert';
import 'package:cryptography/cryptography.dart';
import 'canonical_json.dart';

enum VerificationStatus { verified, rejected, unverified }

/// Pure-Dart Ed25519 alert verifier matching `server/src/services/signing.js`
/// and `client/src/lib/alertCache.js`.
///
/// Verifies a raw 32-byte base64 Ed25519 public key against a base64 signature
/// over the UTF-8 bytes of `canonicalizeJson(payload)`.
class AlertVerifier {
  AlertVerifier({Ed25519? algorithm}) : _algorithm = algorithm ?? Ed25519();

  final Ed25519 _algorithm;

  /// Verify a single compact alert payload and base64 signature.
  /// Never throws; returns [VerificationStatus.unverified] if the key is missing
  /// or [VerificationStatus.rejected] if inputs are malformed or signature fails.
  Future<VerificationStatus> verifyPayload({
    required Map<String, dynamic>? payload,
    required String? signatureB64,
    required String? publicKeyB64,
  }) async {
    if (payload == null || signatureB64 == null || signatureB64.trim().isEmpty) {
      return VerificationStatus.rejected;
    }
    if (publicKeyB64 == null || publicKeyB64.trim().isEmpty) {
      return VerificationStatus.unverified;
    }

    try {
      final pubKeyBytes = base64Decode(publicKeyB64.trim());
      if (pubKeyBytes.length != 32) {
        return VerificationStatus.rejected;
      }
      final sigBytes = base64Decode(signatureB64.trim());
      if (sigBytes.length != 64) {
        return VerificationStatus.rejected;
      }

      final messageBytes = utf8.encode(canonicalizeJson(payload));
      final publicKey = SimplePublicKey(pubKeyBytes, type: KeyPairType.ed25519);
      final signature = Signature(sigBytes, publicKey: publicKey);

      final isValid = await _algorithm.verify(
        messageBytes,
        signature: signature,
      );
      return isValid ? VerificationStatus.verified : VerificationStatus.rejected;
    } catch (_) {
      return VerificationStatus.rejected;
    }
  }

  /// Verify every language entry inside an alert's `signed` map.
  Future<Map<String, VerificationStatus>> verifyAllLanguages({
    required Map<String, dynamic> signedMap,
    required String? publicKeyB64,
  }) async {
    final results = <String, VerificationStatus>{};
    for (final entry in signedMap.entries) {
      final value = entry.value;
      if (value is Map) {
        final payload = value['payload'];
        final sig = value['signature']?.toString();
        results[entry.key] = await verifyPayload(
          payload: payload is Map ? Map<String, dynamic>.from(payload) : null,
          signatureB64: sig,
          publicKeyB64: publicKeyB64,
        );
      } else {
        results[entry.key] = VerificationStatus.rejected;
      }
    }
    return results;
  }

  /// Aggregate status across all signed languages:
  /// - `rejected` if any entry fails verification
  /// - `verified` if at least one entry exists and all pass
  /// - `unverified` otherwise (empty map or missing public key)
  static VerificationStatus aggregateStatus(Map<String, VerificationStatus> statuses) {
    if (statuses.isEmpty) return VerificationStatus.unverified;
    if (statuses.values.any((s) => s == VerificationStatus.rejected)) {
      return VerificationStatus.rejected;
    }
    if (statuses.values.every((s) => s == VerificationStatus.verified)) {
      return VerificationStatus.verified;
    }
    return VerificationStatus.unverified;
  }
}
