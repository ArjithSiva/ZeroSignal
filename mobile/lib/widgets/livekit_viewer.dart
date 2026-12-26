import 'package:material_ui/material_ui.dart';
import 'package:livekit_client/livekit_client.dart';
import '../models/models.dart';
import '../services/api_client.dart';

/// Native LiveKit 2.x viewer modal/panel.
/// Connects strictly in subscribe-only mode using short-lived tokens issued by
/// `POST /api/media/:broadcastId/view-token`.
class LiveKitViewerSheet extends StatefulWidget {
  const LiveKitViewerSheet({
    super.key,
    required this.broadcast,
    required this.api,
  });

  final Broadcast broadcast;
  final ApiClient api;

  @override
  State<LiveKitViewerSheet> createState() => _LiveKitViewerSheetState();
}

class _LiveKitViewerSheetState extends State<LiveKitViewerSheet> {
  Room? _room;
  EventsListener<RoomEvent>? _listener;
  VideoTrack? _remoteVideo;
  String _status = 'Requesting LiveKit viewer token...';
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _connect();
  }

  Future<void> _connect() async {
    try {
      final creds = await widget.api.fetchLiveKitViewerCredentials(widget.broadcast.id);
      if (!mounted) return;
      if (creds == null) {
        setState(() {
          _loading = false;
          _error = 'No active LiveKit video stream is configured for this broadcast. '
              'Emergency text alerts continue unaffected.';
        });
        return;
      }

      setState(() => _status = 'Connecting to live stream...');
      final room = Room();
      _room = room;
      _listener = room.createListener();
      _listener!
        ..on<TrackSubscribedEvent>((event) {
          if (event.track is VideoTrack && mounted) {
            setState(() {
              _remoteVideo = event.track as VideoTrack;
              _status = 'Live video connected';
            });
          }
        })
        ..on<TrackUnsubscribedEvent>((event) {
          if (event.track == _remoteVideo && mounted) {
            setState(() => _remoteVideo = null);
          }
        })
        ..on<RoomDisconnectedEvent>((_) {
          if (mounted) {
            setState(() {
              _remoteVideo = null;
              _status = 'Disconnected from live stream';
            });
          }
        });

      await room.connect(creds.url, creds.token);
      if (!mounted) return;
      setState(() {
        _loading = false;
        _status = _remoteVideo != null
            ? 'Live video connected'
            : 'Connected — waiting for broadcaster video track';
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = 'Could not connect to LiveKit: $e';
      });
    }
  }

  @override
  void dispose() {
    _listener?.dispose();
    _room?.disconnect();
    _room?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                const Icon(Icons.videocam_rounded),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    'Live Stream — ${widget.broadcast.title}',
                    style: Theme.of(context).textTheme.titleMedium,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
                IconButton(
                  onPressed: () => Navigator.of(context).pop(),
                  icon: const Icon(Icons.close_rounded),
                ),
              ],
            ),
            const SizedBox(height: 12),
            AspectRatio(
              aspectRatio: 16 / 9,
              child: ClipRRect(
                borderRadius: BorderRadius.circular(12),
                child: Container(
                  color: Colors.black,
                  child: _remoteVideo != null
                      ? VideoTrackRenderer(_remoteVideo!)
                      : Center(
                          child: Padding(
                            padding: const EdgeInsets.all(16),
                            child: _loading
                                ? const CircularProgressIndicator()
                                : Text(
                                    _error ?? _status,
                                    textAlign: TextAlign.center,
                                    style: const TextStyle(color: Colors.white70),
                                  ),
                          ),
                        ),
                ),
              ),
            ),
            const SizedBox(height: 10),
            Text(
              _error ?? _status,
              style: Theme.of(context).textTheme.bodySmall,
              textAlign: TextAlign.center,
            ),
          ],
        ),
      ),
    );
  }
}
