import 'package:flutter_tts/flutter_tts.dart';
import '../config/app_config.dart';

/// Native text-to-speech wrapper for Read Aloud emergency alerts.
class TtsService {
  TtsService({FlutterTts? tts}) : _tts = tts ?? FlutterTts();

  final FlutterTts _tts;
  bool _isSpeaking = false;

  bool get isSpeaking => _isSpeaking;

  Future<void> speak(String text, {String languageCode = 'en'}) async {
    final trimmed = text.trim();
    if (trimmed.isEmpty) return;
    try {
      final locale = AppConfig.languageSpeechLocale[languageCode] ?? 'en-IN';
      await _tts.setLanguage(locale);
      await _tts.setSpeechRate(0.48);
      await _tts.setPitch(1.0);
      _isSpeaking = true;
      await _tts.speak(trimmed);
    } catch (_) {
      _isSpeaking = false;
    }
  }

  Future<void> stop() async {
    try {
      await _tts.stop();
    } catch (_) {
      // Ignore on unsupported platforms/tests.
    } finally {
      _isSpeaking = false;
    }
  }
}
