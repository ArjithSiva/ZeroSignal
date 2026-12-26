import 'package:material_ui/material_ui.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'core/alert_verifier.dart';
import 'screens/broadcaster_screen.dart';
import 'screens/login_screen.dart';
import 'screens/receiver_screen.dart';
import 'screens/settings_screen.dart';
import 'screens/survival_screen.dart';
import 'services/api_client.dart';
import 'services/offline_store.dart';
import 'services/realtime_service.dart';
import 'services/tts_service.dart';
import 'state/app_state.dart';
import 'theme/app_theme.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();

  final store = OfflineStore();
  final api = ApiClient(store: store);
  final verifier = AlertVerifier();
  final realtime = RealtimeService(api: api);
  final tts = TtsService();
  final appState = AppState(
    store: store,
    api: api,
    verifier: verifier,
    realtime: realtime,
    tts: tts,
  )..initialize();

  runApp(
    ChangeNotifierProvider.value(
      value: appState,
      child: ZeroSignalApp(appState: appState),
    ),
  );
}

class ZeroSignalApp extends StatefulWidget {
  const ZeroSignalApp({super.key, required this.appState});

  final AppState appState;

  @override
  State<ZeroSignalApp> createState() => _ZeroSignalAppState();
}

class _ZeroSignalAppState extends State<ZeroSignalApp> with WidgetsBindingObserver {
  late final GoRouter _router;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _router = GoRouter(
      refreshListenable: widget.appState,
      initialLocation: '/receiver',
      redirect: (context, state) {
        if (!widget.appState.initialized) return null;
        final loggedIn = widget.appState.isAuthenticated;
        final loc = state.matchedLocation;

        if (!loggedIn && loc != '/login') return '/login';
        if (loggedIn && loc == '/login') {
          return widget.appState.user?.isStaff == true ? '/broadcaster' : '/receiver';
        }
        if (loc == '/broadcaster' && widget.appState.user?.isStaff != true) {
          return '/receiver';
        }
        return null;
      },
      routes: [
        GoRoute(path: '/login', builder: (_, _) => const LoginScreen()),
        GoRoute(path: '/receiver', builder: (_, _) => const ReceiverScreen()),
        GoRoute(path: '/broadcaster', builder: (_, _) => const BroadcasterScreen()),
        GoRoute(path: '/survival', builder: (_, _) => const SurvivalScreen()),
        GoRoute(path: '/settings', builder: (_, _) => const SettingsScreen()),
      ],
    );
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    widget.appState.handleLifecycleState(state);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _router.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final appState = context.watch<AppState>();

    return MaterialApp.router(
      title: 'ZeroSignal',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light(),
      darkTheme: AppTheme.dark(),
      themeMode: appState.themeMode,
      routerConfig: _router,
      builder: (context, child) {
        final media = MediaQuery.of(context);
        return MediaQuery(
          data: media.copyWith(
            textScaler: appState.easyRead
                ? const TextScaler.linear(1.22)
                : media.textScaler,
          ),
          child: child ?? const SizedBox.shrink(),
        );
      },
    );
  }
}
