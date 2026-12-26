import 'package:material_ui/material_ui.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../config/app_config.dart';
import '../state/app_state.dart';
import '../theme/app_theme.dart';

class BroadcasterScreen extends StatefulWidget {
  const BroadcasterScreen({super.key});

  @override
  State<BroadcasterScreen> createState() => _BroadcasterScreenState();
}

class _BroadcasterScreenState extends State<BroadcasterScreen> {
  final _titleCtrl = TextEditingController();
  final _rawCtrl = TextEditingController();
  final _summaryCtrl = TextEditingController();
  final _actionCtrl = TextEditingController();

  String _priority = 'HIGH';
  String _category = 'CYCLONE';
  String? _analysisId;

  @override
  void dispose() {
    _titleCtrl.dispose();
    _rawCtrl.dispose();
    _summaryCtrl.dispose();
    _actionCtrl.dispose();
    super.dispose();
  }

  Future<void> _analyze() async {
    final text = _rawCtrl.text.trim();
    if (text.length < 10) return;
    final res = await context.read<AppState>().analyzeDraft(text);
    if (res == null || !mounted) return;
    setState(() {
      _analysisId = res['analysisId']?.toString();
      if (res['priority'] is String && AppConfig.priorities.contains(res['priority'])) {
        _priority = res['priority'] as String;
      }
      if (res['category'] is String && AppConfig.categories.contains(res['category'])) {
        _category = res['category'] as String;
      }
      if (res['summary'] is String) _summaryCtrl.text = res['summary'] as String;
      if (res['recommendedAction'] is String) {
        _actionCtrl.text = res['recommendedAction'] as String;
      }
    });
  }

  Future<void> _sendAlert() async {
    final raw = _rawCtrl.text.trim();
    final summary = _summaryCtrl.text.trim();
    final action = _actionCtrl.text.trim();
    if (raw.length < 10 || summary.length < 3 || action.length < 3) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Fill in message text (10+ chars), summary, and action.'),
        ),
      );
      return;
    }
    final ok = await context.read<AppState>().dispatchAlert(
          original: raw,
          priority: _priority,
          category: _category,
          summary: summary,
          recommendedAction: action,
          analysisId: _analysisId,
        );
    if (ok && mounted) {
      _rawCtrl.clear();
      _summaryCtrl.clear();
      _actionCtrl.clear();
      setState(() => _analysisId = null);
    }
  }

  Future<void> _createBroadcast() async {
    final title = _titleCtrl.text.trim();
    if (title.length < 3) return;
    final created = await context.read<AppState>().createAndStartBroadcast(title: title);
    if (created != null && mounted) _titleCtrl.clear();
  }

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    final active = state.selectedBroadcast;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Broadcaster Ops', style: TextStyle(fontWeight: FontWeight.w800)),
        actions: [
          IconButton(
            tooltip: 'Receiver View',
            onPressed: () => context.go('/receiver'),
            icon: const Icon(Icons.hearing_rounded),
          ),
          IconButton(
            tooltip: 'Refresh Ops',
            onPressed: state.refreshAll,
            icon: const Icon(Icons.refresh_rounded),
          ),
          IconButton(
            tooltip: 'Settings',
            onPressed: () => context.push('/settings'),
            icon: const Icon(Icons.settings_outlined),
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (state.errorMessage != null)
            Container(
              margin: const EdgeInsets.only(bottom: 12),
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: AppColors.critical.withValues(alpha: 0.14),
                borderRadius: BorderRadius.circular(10),
              ),
              child: Text(state.errorMessage!, style: const TextStyle(color: AppColors.critical)),
            ),
          if (state.statusNotice != null)
            Container(
              margin: const EdgeInsets.only(bottom: 12),
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: AppColors.success.withValues(alpha: 0.14),
                borderRadius: BorderRadius.circular(10),
              ),
              child: Text(state.statusNotice!, style: const TextStyle(color: AppColors.success)),
            ),

          // Broadcast controls
          Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    'Broadcast Control',
                    style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _titleCtrl,
                          decoration: const InputDecoration(
                            labelText: 'New broadcast title',
                            isDense: true,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      FilledButton(
                        onPressed: state.loading ? null : _createBroadcast,
                        child: const Text('Start LIVE'),
                      ),
                    ],
                  ),
                  if (active != null) ...[
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            'Selected: ${active.title} (${active.status})',
                            style: const TextStyle(fontWeight: FontWeight.w600),
                          ),
                        ),
                        FilledButton.tonal(
                          onPressed: state.loading ? null : () => state.toggleBroadcastLive(active),
                          child: Text(active.isLive ? 'End Broadcast' : 'Go LIVE'),
                        ),
                      ],
                    ),
                  ],
                ],
              ),
            ),
          ),
          const SizedBox(height: 12),

          // Compose & AI-analyze alert
          Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    'Send Signed Emergency Alert',
                    style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _rawCtrl,
                    maxLines: 3,
                    decoration: const InputDecoration(
                      labelText: 'Raw announcement (min 10 chars)',
                      hintText: 'Heavy cyclone approaching coastal wards. Move to shelters...',
                    ),
                  ),
                  const SizedBox(height: 8),
                  Align(
                    alignment: Alignment.centerRight,
                    child: OutlinedButton.icon(
                      onPressed: state.loading ? null : _analyze,
                      icon: const Icon(Icons.auto_awesome_rounded, size: 17),
                      label: const Text('AI Analyze'),
                    ),
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Expanded(
                        child: DropdownButtonFormField<String>(
                          initialValue: _priority,
                          decoration: const InputDecoration(labelText: 'Priority', isDense: true),
                          items: AppConfig.priorities
                              .map((p) => DropdownMenuItem(value: p, child: Text(p)))
                              .toList(),
                          onChanged: (v) => setState(() => _priority = v ?? _priority),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: DropdownButtonFormField<String>(
                          initialValue: _category,
                          decoration: const InputDecoration(labelText: 'Category', isDense: true),
                          items: AppConfig.categories
                              .map((c) => DropdownMenuItem(value: c, child: Text(c)))
                              .toList(),
                          onChanged: (v) => setState(() => _category = v ?? _category),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _summaryCtrl,
                    decoration: const InputDecoration(labelText: 'Summary headline', isDense: true),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _actionCtrl,
                    decoration: const InputDecoration(labelText: 'Recommended action', isDense: true),
                  ),
                  const SizedBox(height: 14),
                  FilledButton.icon(
                    style: FilledButton.styleFrom(backgroundColor: AppColors.criticalFill),
                    onPressed: state.loading ? null : _sendAlert,
                    icon: const Icon(Icons.send_rounded),
                    label: const Text('Sign & Dispatch Alert'),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 12),

          // Connected receivers & acknowledgements
          Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Connected Receivers (${state.opsReceivers.length})',
                    style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 8),
                  if (state.opsReceivers.isEmpty)
                    const Text('No active receiver heartbeats in the last 30s.')
                  else
                    ...state.opsReceivers.map(
                      (r) => ListTile(
                        dense: true,
                        contentPadding: EdgeInsets.zero,
                        leading: const Icon(Icons.smartphone_rounded, color: AppColors.success),
                        title: Text(r.name),
                        subtitle: Text('Lang: ${r.language} • ${r.connection}'),
                      ),
                    ),
                  const Divider(height: 24),
                  Text(
                    'Recent Acknowledgements (${state.opsAcks.length})',
                    style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 8),
                  if (state.opsAcks.isEmpty)
                    const Text('No acknowledgements yet.')
                  else
                    ...state.opsAcks.take(15).map(
                      (a) => ListTile(
                        dense: true,
                        contentPadding: EdgeInsets.zero,
                        leading: Icon(
                          a.status == 'NEED_HELP'
                              ? Icons.sos_rounded
                              : a.status == 'SAFE'
                                  ? Icons.check_circle_rounded
                                  : Icons.done_all_rounded,
                          color: a.status == 'NEED_HELP'
                              ? AppColors.critical
                              : a.status == 'SAFE'
                                  ? AppColors.success
                                  : AppColors.primaryDark,
                        ),
                        title: Text('${a.name} — ${a.status}'),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
