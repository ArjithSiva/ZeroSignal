import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:zerosignal_mobile/models/models.dart';
import 'package:zerosignal_mobile/services/offline_store.dart';

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  test('caches and restores user profile, Ed25519 key, alerts, and news offline', () async {
    final store = OfflineStore();

    const user = AppUser(
      id: 'u1',
      name: 'Aarav',
      email: 'aarav@example.com',
      role: 'receiver',
      preferredLanguage: 'hi',
    );
    await store.saveUser(user);
    await store.savePublicKey('PM0kHP/Js2GARLl9A22GFFk9iwF8NA8d7odzOFUXZUs=');
    await store.saveEasyRead(true);
    await store.saveThemeMode('light');
    await store.saveAlerts(const [
      EmergencyAlert(
        id: 'm1',
        broadcastId: 'b1',
        priority: 'CRITICAL',
        category: 'FLOOD',
        summary: 'Water level rising rapidly',
        recommendedAction: 'Move to higher ground',
      ),
    ]);
    await store.saveNews(const [
      NewsItem(
        title: 'Heavy rainfall warning issued',
        source: 'IMD',
        at: '2026-12-26',
      ),
    ]);

    expect((await store.readUser())?.email, 'aarav@example.com');
    expect(await store.readPublicKey(), 'PM0kHP/Js2GARLl9A22GFFk9iwF8NA8d7odzOFUXZUs=');
    expect(await store.readEasyRead(), isTrue);
    expect(await store.readThemeMode(), 'light');

    final alerts = await store.readAlerts();
    expect(alerts.length, 1);
    expect(alerts.first.summary, 'Water level rising rapidly');

    final news = await store.readNews();
    expect(news.length, 1);
    expect(news.first.source, 'IMD');
  });

  test('clearAuth removes cached user profile', () async {
    final store = OfflineStore();
    await store.saveUser(
      const AppUser(
        id: 'u1',
        name: 'Test',
        email: 't@example.com',
        role: 'receiver',
      ),
    );
    await store.clearAuth();
    expect(await store.readUser(), isNull);
  });
}
