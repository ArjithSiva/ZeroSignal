import 'package:material_ui/material_ui.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';
import '../models/models.dart';
import '../state/app_state.dart';
import '../theme/app_theme.dart';
import '../widgets/livekit_viewer.dart';
import '../widgets/verified_badge.dart';

class ReceiverScreen extends StatefulWidget {
  const ReceiverScreen({super.key});

  @override
  State<ReceiverScreen> createState() => _ReceiverScreenState();
}

class _ReceiverScreenState extends State<ReceiverScreen> {
  int _tab = 0; // 0 = Alerts, 1 = NDMA SACHET News

  void _openLiveKit(Broadcast broadcast) {
    final api = context.read<AppState>().api;
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (_) => LiveKitViewerSheet(broadcast: broadcast, api: api),
    );
  }

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final activeBroadcast = state.selectedBroadcast;
    final alerts = state.activeBroadcastAlerts;

    return Scaffold(
      appBar: AppBar(
        title: Row(
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(8),
              child: Image.asset('assets/icon/app_icon.png', width: 28, height: 28),
            ),
            const SizedBox(width: 10),
            const Text('ZeroSignal', style: TextStyle(fontWeight: FontWeight.w800)),
          ],
        ),
        actions: [
          IconButton(
            tooltip: 'Survival Mode',
            onPressed: () => context.push('/survival'),
            icon: const Icon(Icons.battery_saver_rounded),
          ),
          if (state.user?.isStaff == true)
            IconButton(
              tooltip: 'Broadcaster Console',
              onPressed: () => context.go('/broadcaster'),
              icon: const Icon(Icons.cell_tower_rounded),
            ),
          IconButton(
            tooltip: 'Settings',
            onPressed: () => context.push('/settings'),
            icon: const Icon(Icons.settings_outlined),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: state.refreshAll,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            // Connection & Realtime status banner
            _StatusBar(
              isOnline: state.isOnline,
              usingPoll: state.usingPollFallback,
              alertCount: alerts.length,
            ),
            const SizedBox(height: 12),

            // Broadcast selector card
            Card(
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        Icon(
                          Icons.podcasts_rounded,
                          size: 18,
                          color: isDark ? AppColors.primaryDark : AppColors.primaryLight,
                        ),
                        const SizedBox(width: 8),
                        const Text(
                          'Active Broadcast',
                          style: TextStyle(fontWeight: FontWeight.w700),
                        ),
                        const Spacer(),
                        if (activeBroadcast != null)
                          _LivePill(isLive: activeBroadcast.isLive, status: activeBroadcast.status),
                      ],
                    ),
                    const SizedBox(height: 10),
                    if (state.broadcasts.isEmpty)
                      const Text(
                        'No broadcasts loaded yet. Pull down to refresh when online.',
                        style: TextStyle(fontSize: 13),
                      )
                    else
                      DropdownButtonFormField<String>(
                        initialValue: activeBroadcast?.id,
                        decoration: const InputDecoration(
                          isDense: true,
                          contentPadding: EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                        ),
                        items: state.broadcasts
                            .map(
                              (b) => DropdownMenuItem(
                                value: b.id,
                                child: Text(
                                  '${b.isLive ? "● LIVE" : b.status} — ${b.title}',
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ),
                            )
                            .toList(),
                        onChanged: (id) {
                          if (id != null) state.selectBroadcast(id);
                        },
                      ),
                    if (activeBroadcast != null) ...[
                      const SizedBox(height: 10),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          OutlinedButton.icon(
                            onPressed: () => _openLiveKit(activeBroadcast),
                            icon: const Icon(Icons.videocam_outlined, size: 18),
                            label: const Text('Live Video'),
                          ),
                          OutlinedButton.icon(
                            onPressed: () => context.push('/survival'),
                            icon: const Icon(Icons.bolt_rounded, size: 18),
                            label: const Text('Survival Mode'),
                          ),
                        ],
                      ),
                    ],
                  ],
                ),
              ),
            ),
            const SizedBox(height: 12),

            if (state.statusNotice != null)
              Container(
                margin: const EdgeInsets.only(bottom: 12),
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                decoration: BoxDecoration(
                  color: AppColors.success.withValues(alpha: 0.14),
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: AppColors.success.withValues(alpha: 0.45)),
                ),
                child: Text(state.statusNotice!, style: const TextStyle(fontWeight: FontWeight.w600)),
              ),

            // Segmented tab switch: Verified Alerts vs NDMA SACHET Official News
            SegmentedButton<int>(
              segments: [
                ButtonSegment(
                  value: 0,
                  icon: const Icon(Icons.warning_amber_rounded, size: 18),
                  label: Text('Alerts (${alerts.length})'),
                ),
                ButtonSegment(
                  value: 1,
                  icon: const Icon(Icons.public_rounded, size: 18),
                  label: Text('SACHET (${state.news.length})'),
                ),
              ],
              selected: {_tab},
              onSelectionChanged: (sel) => setState(() => _tab = sel.first),
            ),
            const SizedBox(height: 12),

            if (_tab == 0) ...[
              if (alerts.isEmpty)
                const Card(
                  child: Padding(
                    padding: EdgeInsets.all(24),
                    child: Column(
                      children: [
                        Icon(Icons.shield_outlined, size: 36),
                        SizedBox(height: 8),
                        Text(
                          'No alerts for this broadcast yet.',
                          style: TextStyle(fontWeight: FontWeight.w600),
                        ),
                        SizedBox(height: 4),
                        Text(
                          'New alerts will be cryptographically verified against Ed25519 as soon as they arrive.',
                          textAlign: TextAlign.center,
                          style: TextStyle(fontSize: 12),
                        ),
                      ],
                    ),
                  ),
                )
              else
                ...alerts.map((alert) => _AlertCard(alert: alert)),
            ] else ...[
              if (state.news.isEmpty)
                const Card(
                  child: Padding(
                    padding: EdgeInsets.all(24),
                    child: Text(
                      'No cached NDMA SACHET official news yet. Pull down to fetch when online.',
                      textAlign: TextAlign.center,
                    ),
                  ),
                )
              else
                ...state.news.map(
                  (item) => Card(
                    margin: const EdgeInsets.only(bottom: 10),
                    child: ListTile(
                      leading: const Icon(Icons.campaign_outlined),
                      title: Text(item.title, style: const TextStyle(fontWeight: FontWeight.w600)),
                      subtitle: Text(
                        [if (item.source.isNotEmpty) item.source, if (item.at.isNotEmpty) item.at]
                            .join(' • '),
                      ),
                    ),
                  ),
                ),
            ],
          ],
        ),
      ),
    );
  }
}

class _StatusBar extends StatelessWidget {
  const _StatusBar({
    required this.isOnline,
    required this.usingPoll,
    required this.alertCount,
  });

  final bool isOnline;
  final bool usingPoll;
  final int alertCount;

  @override
  Widget build(BuildContext context) {
    final color = isOnline ? AppColors.success : AppColors.warning;
    final label = isOnline
        ? (usingPoll ? 'Online • Polling fallback' : 'Online • SSE realtime')
        : 'Offline • Showing cached verified alerts ($alertCount)';
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: color.withValues(alpha: 0.4)),
      ),
      child: Row(
        children: [
          Icon(isOnline ? Icons.wifi_rounded : Icons.wifi_off_rounded, size: 16, color: color),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              label,
              style: TextStyle(color: color, fontWeight: FontWeight.w700, fontSize: 12),
            ),
          ),
        ],
      ),
    );
  }
}

class _LivePill extends StatelessWidget {
  const _LivePill({required this.isLive, required this.status});

  final bool isLive;
  final String status;

  @override
  Widget build(BuildContext context) {
    final color = isLive ? AppColors.critical : AppColors.darkMuted;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.16),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: color.withValues(alpha: 0.5)),
      ),
      child: Text(
        isLive ? '● LIVE' : status,
        style: TextStyle(color: color, fontSize: 11, fontWeight: FontWeight.w800),
      ),
    );
  }
}

class _AlertCard extends StatelessWidget {
  const _AlertCard({required this.alert});

  final EmergencyAlert alert;

  @override
  Widget build(BuildContext context) {
    final state = context.read<AppState>();
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final pColor = AppColors.priorityColor(alert.priority, isDark: isDark);
    final timeText = alert.sentAt != null
        ? DateFormat('dd MMM, HH:mm').format(alert.sentAt!.toLocal())
        : '';

    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(14),
        side: BorderSide(color: pColor.withValues(alpha: 0.55), width: 1.2),
      ),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                  decoration: BoxDecoration(
                    color: pColor.withValues(alpha: 0.18),
                    borderRadius: BorderRadius.circular(6),
                  ),
                  child: Text(
                    '${alert.priority} • ${alert.category}',
                    style: TextStyle(color: pColor, fontSize: 11, fontWeight: FontWeight.w800),
                  ),
                ),
                const SizedBox(width: 8),
                VerifiedBadge(status: alert.verificationStatus, compact: true),
                const Spacer(),
                if (timeText.isNotEmpty)
                  Text(timeText, style: Theme.of(context).textTheme.bodySmall),
              ],
            ),
            const SizedBox(height: 10),
            Text(
              alert.summary,
              style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700),
            ),
            if (alert.recommendedAction.isNotEmpty) ...[
              const SizedBox(height: 6),
              Text(
                'Action: ${alert.recommendedAction}',
                style: Theme.of(context).textTheme.bodyMedium,
              ),
            ],
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                FilledButton.tonalIcon(
                  onPressed: () => state.speakAlert(alert),
                  icon: const Icon(Icons.volume_up_rounded, size: 17),
                  label: const Text('Read Aloud'),
                ),
                OutlinedButton(
                  onPressed: () => state.sendReceiverReply(
                    messageId: alert.id,
                    status: 'RECEIVED',
                  ),
                  child: const Text('Received'),
                ),
                OutlinedButton.icon(
                  style: OutlinedButton.styleFrom(foregroundColor: AppColors.success),
                  onPressed: () => state.sendReceiverReply(
                    messageId: alert.id,
                    status: 'SAFE',
                  ),
                  icon: const Icon(Icons.check_circle_outline, size: 16),
                  label: const Text("I'm Safe"),
                ),
                OutlinedButton.icon(
                  style: OutlinedButton.styleFrom(foregroundColor: AppColors.critical),
                  onPressed: () => state.sendReceiverReply(
                    messageId: alert.id,
                    status: 'NEED_HELP',
                  ),
                  icon: const Icon(Icons.sos_rounded, size: 16),
                  label: const Text('Need Help'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
