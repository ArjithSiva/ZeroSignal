import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import 'package:wakelock_plus/wakelock_plus.dart';
import '../state/app_state.dart';
import '../theme/app_theme.dart';
import '../widgets/verified_badge.dart';

/// High-contrast, low-power Survival Mode keeping the screen awake via `wakelock_plus`.
class SurvivalScreen extends StatefulWidget {
  const SurvivalScreen({super.key});

  @override
  State<SurvivalScreen> createState() => _SurvivalScreenState();
}

class _SurvivalScreenState extends State<SurvivalScreen> {
  @override
  void initState() {
    super.initState();
    _enableWakelock();
  }

  Future<void> _enableWakelock() async {
    try {
      await WakelockPlus.enable();
    } catch (_) {}
  }

  @override
  void dispose() {
    WakelockPlus.disable().catchError((_) {});
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    final latest = state.activeBroadcastAlerts.isNotEmpty
        ? state.activeBroadcastAlerts.first
        : null;

    return Theme(
      data: AppTheme.dark(),
      child: Scaffold(
        backgroundColor: Colors.black,
        appBar: AppBar(
          backgroundColor: Colors.black,
          title: const Text(
            'SURVIVAL MODE',
            style: TextStyle(
              color: Color(0xFFFDE047),
              fontWeight: FontWeight.w900,
              letterSpacing: 1.2,
            ),
          ),
        ),
        body: SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    border: Border.all(color: const Color(0xFFFDE047), width: 1.5),
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Row(
                    children: [
                      const Icon(Icons.bolt_rounded, color: Color(0xFFFDE047)),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          state.isOnline
                              ? 'Screen kept awake • Connected'
                              : 'Screen kept awake • OFFLINE CACHE',
                          style: const TextStyle(
                            color: Color(0xFFFDE047),
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 20),
                if (latest == null)
                  const Expanded(
                    child: Center(
                      child: Text(
                        'NO ACTIVE ALERT',
                        style: TextStyle(
                          color: Colors.white,
                          fontSize: 28,
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                    ),
                  )
                else
                  Expanded(
                    child: SingleChildScrollView(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Text(
                                '${latest.priority} • ${latest.category}',
                                style: TextStyle(
                                  color: AppColors.priorityColor(latest.priority),
                                  fontSize: 18,
                                  fontWeight: FontWeight.w900,
                                ),
                              ),
                              const SizedBox(width: 10),
                              VerifiedBadge(status: latest.verificationStatus),
                            ],
                          ),
                          const SizedBox(height: 16),
                          Text(
                            latest.summary,
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 28,
                              fontWeight: FontWeight.w900,
                              height: 1.25,
                            ),
                          ),
                          const SizedBox(height: 16),
                          Text(
                            latest.recommendedAction,
                            style: const TextStyle(
                              color: Color(0xFFFEF08A),
                              fontSize: 20,
                              fontWeight: FontWeight.w700,
                              height: 1.35,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                const SizedBox(height: 16),
                if (latest != null) ...[
                  FilledButton.icon(
                    style: FilledButton.styleFrom(
                      backgroundColor: const Color(0xFFFDE047),
                      foregroundColor: Colors.black,
                      padding: const EdgeInsets.symmetric(vertical: 16),
                    ),
                    onPressed: () => state.speakAlert(latest),
                    icon: const Icon(Icons.volume_up_rounded),
                    label: const Text('READ ALOUD', style: TextStyle(fontWeight: FontWeight.w900)),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: FilledButton(
                          style: FilledButton.styleFrom(
                            backgroundColor: AppColors.successFill,
                            padding: const EdgeInsets.symmetric(vertical: 14),
                          ),
                          onPressed: () => state.sendReceiverReply(
                            messageId: latest.id,
                            status: 'SAFE',
                          ),
                          child: const Text("I'M SAFE", style: TextStyle(fontWeight: FontWeight.w800)),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: FilledButton(
                          style: FilledButton.styleFrom(
                            backgroundColor: AppColors.criticalFill,
                            padding: const EdgeInsets.symmetric(vertical: 14),
                          ),
                          onPressed: () => state.sendReceiverReply(
                            messageId: latest.id,
                            status: 'NEED_HELP',
                          ),
                          child: const Text('NEED HELP', style: TextStyle(fontWeight: FontWeight.w800)),
                        ),
                      ),
                    ],
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}
