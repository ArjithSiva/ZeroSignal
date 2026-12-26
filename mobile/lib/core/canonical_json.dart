import 'dart:convert';

/// Deterministic canonical JSON matching `shared/src/compact.js` (`canonicalize`).
///
/// Object keys are sorted recursively using standard UTF-16 code unit order
/// (matching JavaScript's `Array.prototype.sort()`), with `undefined`-equivalent
/// sentinel values omitted. This exact output is what the backend signs with Ed25519.
String canonicalizeJson(Object? value) {
  if (value is List) {
    final items = value.map(canonicalizeJson).join(',');
    return '[$items]';
  }
  if (value is Map) {
    final keys = value.keys.map((k) => k.toString()).toList()..sort();
    final parts = <String>[];
    for (final k in keys) {
      final v = value[k];
      parts.add('${jsonEncode(k)}:${canonicalizeJson(v)}');
    }
    return '{${parts.join(',')}}';
  }
  return jsonEncode(value);
}

/// UTF-8 byte length of [value] after canonical JSON serialization.
int canonicalByteLength(Object? value) =>
    utf8.encode(canonicalizeJson(value)).length;
