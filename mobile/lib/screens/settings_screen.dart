import 'package:material_ui/material_ui.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../config/app_config.dart';
import '../state/app_state.dart';
import '../theme/app_theme.dart';

class SettingsScreen extends StatelessWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    final user = state.user;
    final keyPreview = state.publicKeyB64 == null
        ? 'Not cached yet'
        : '${state.publicKeyB64!.substring(0, state.publicKeyB64!.length.clamp(0, 20))}...';

    return Scaffold(
      appBar: AppBar(title: const Text('Settings')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (user != null)
            Card(
              child: ListTile(
                leading: const CircleAvatar(child: Icon(Icons.person_outline_rounded)),
                title: Text(user.name, style: const TextStyle(fontWeight: FontWeight.w700)),
                subtitle: Text('${user.email}\nRole: ${user.role.toUpperCase()}'),
                isThreeLine: true,
              ),
            ),
          const SizedBox(height: 12),
          Card(
            child: Column(
              children: [
                SwitchListTile(
                  title: const Text('Easy Read (Larger Text)'),
                  subtitle: const Text('Scales interface typography for high readability in emergencies.'),
                  value: state.easyRead,
                  onChanged: (_) => state.toggleEasyRead(),
                ),
                const Divider(height: 1),
                SwitchListTile(
                  title: const Text('Dark Theme'),
                  subtitle: const Text('Operations-center dark mode (recommended for battery saving).'),
                  value: state.themeMode == ThemeMode.dark,
                  onChanged: (_) => state.toggleTheme(),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          Card(
            child: Column(
              children: [
                ListTile(
                  leading: const Icon(Icons.cloud_outlined),
                  title: const Text('API Server'),
                  subtitle: Text(AppConfig.normalizedApiBaseUrl),
                ),
                const Divider(height: 1),
                ListTile(
                  leading: const Icon(Icons.verified_user_outlined),
                  title: const Text('Cached Ed25519 Public Key'),
                  subtitle: Text(keyPreview),
                ),
                const Divider(height: 1),
                ListTile(
                  leading: const Icon(Icons.storage_outlined),
                  title: const Text('Offline Cache'),
                  subtitle: Text(
                    '${state.alerts.length} alerts • ${state.news.length} SACHET news items',
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 20),
          FilledButton.icon(
            style: FilledButton.styleFrom(backgroundColor: AppColors.criticalFill),
            onPressed: () async {
              await state.signOut();
              if (context.mounted) context.go('/login');
            },
            icon: const Icon(Icons.logout_rounded),
            label: const Text('Sign out & clear cached session'),
          ),
        ],
      ),
    );
  }
}
