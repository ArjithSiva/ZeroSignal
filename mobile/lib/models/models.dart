import '../core/alert_verifier.dart';

class AppUser {
  const AppUser({
    required this.id,
    required this.name,
    required this.email,
    required this.role,
    this.preferredLanguage = 'en',
    this.theme = 'dark',
    this.phone,
  });

  final String id;
  final String name;
  final String email;
  final String role; // 'receiver' | 'broadcaster' | 'admin'
  final String preferredLanguage;
  final String theme;
  final String? phone;

  bool get isStaff => role == 'broadcaster' || role == 'admin';

  factory AppUser.fromJson(Map<String, dynamic> json) => AppUser(
        id: (json['id'] ?? json['_id'] ?? '').toString(),
        name: (json['name'] ?? 'User').toString(),
        email: (json['email'] ?? '').toString(),
        role: (json['role'] ?? 'receiver').toString(),
        preferredLanguage: (json['preferredLanguage'] ?? 'en').toString(),
        theme: (json['theme'] ?? 'dark').toString(),
        phone: json['phone']?.toString(),
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'name': name,
        'email': email,
        'role': role,
        'preferredLanguage': preferredLanguage,
        'theme': theme,
        if (phone != null) 'phone': phone,
      };
}

class Broadcast {
  const Broadcast({
    required this.id,
    required this.title,
    required this.status,
    this.description,
    this.scenarioId,
    this.createdBy,
    this.startedAt,
    this.endedAt,
    this.peakReceivers = 0,
  });

  final String id;
  final String title;
  final String status; // 'SCHEDULED' | 'LIVE' | 'ENDED'
  final String? description;
  final String? scenarioId;
  final String? createdBy;
  final DateTime? startedAt;
  final DateTime? endedAt;
  final int peakReceivers;

  bool get isLive => status == 'LIVE';

  factory Broadcast.fromJson(Map<String, dynamic> json) => Broadcast(
        id: (json['id'] ?? json['_id'] ?? '').toString(),
        title: (json['title'] ?? 'Untitled Broadcast').toString(),
        status: (json['status'] ?? 'SCHEDULED').toString(),
        description: json['description']?.toString(),
        scenarioId: json['scenarioId']?.toString(),
        createdBy: json['createdBy']?.toString(),
        startedAt: _parseDate(json['startedAt']),
        endedAt: _parseDate(json['endedAt']),
        peakReceivers: (json['peakReceivers'] is num)
            ? (json['peakReceivers'] as num).toInt()
            : 0,
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'title': title,
        'status': status,
        if (description != null) 'description': description,
        if (scenarioId != null) 'scenarioId': scenarioId,
        if (createdBy != null) 'createdBy': createdBy,
        if (startedAt != null) 'startedAt': startedAt!.toIso8601String(),
        if (endedAt != null) 'endedAt': endedAt!.toIso8601String(),
        'peakReceivers': peakReceivers,
      };
}

class EmergencyAlert {
  const EmergencyAlert({
    required this.id,
    required this.broadcastId,
    required this.priority,
    required this.category,
    required this.summary,
    required this.recommendedAction,
    this.original,
    this.signed = const {},
    this.translations = const {},
    this.sentAt,
    this.expiresAt,
    this.isAllClear = false,
    this.verificationStatus = VerificationStatus.unverified,
  });

  final String id;
  final String broadcastId;
  final String priority; // LOW | NORMAL | HIGH | CRITICAL
  final String category;
  final String summary;
  final String recommendedAction;
  final String? original;
  final Map<String, dynamic> signed;
  final Map<String, dynamic> translations;
  final DateTime? sentAt;
  final DateTime? expiresAt;
  final bool isAllClear;
  final VerificationStatus verificationStatus;

  EmergencyAlert copyWith({VerificationStatus? verificationStatus}) =>
      EmergencyAlert(
        id: id,
        broadcastId: broadcastId,
        priority: priority,
        category: category,
        summary: summary,
        recommendedAction: recommendedAction,
        original: original,
        signed: signed,
        translations: translations,
        sentAt: sentAt,
        expiresAt: expiresAt,
        isAllClear: isAllClear,
        verificationStatus: verificationStatus ?? this.verificationStatus,
      );

  factory EmergencyAlert.fromJson(Map<String, dynamic> json) {
    final signedRaw = json['signed'];
    final translationsRaw = json['translations'];
    return EmergencyAlert(
      id: (json['id'] ?? json['_id'] ?? '').toString(),
      broadcastId: (json['broadcastId'] ?? '').toString(),
      priority: (json['priority'] ?? 'NORMAL').toString(),
      category: (json['category'] ?? 'OTHER').toString(),
      summary: (json['summary'] ?? '').toString(),
      recommendedAction: (json['recommendedAction'] ?? '').toString(),
      original: json['original']?.toString(),
      signed: signedRaw is Map ? Map<String, dynamic>.from(signedRaw) : const {},
      translations: translationsRaw is Map
          ? Map<String, dynamic>.from(translationsRaw)
          : const {},
      sentAt: _parseDate(json['sentAt']),
      expiresAt: _parseDate(json['expiresAt']),
      isAllClear: json['isAllClear'] == true,
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'broadcastId': broadcastId,
        'priority': priority,
        'category': category,
        'summary': summary,
        'recommendedAction': recommendedAction,
        if (original != null) 'original': original,
        'signed': signed,
        'translations': translations,
        if (sentAt != null) 'sentAt': sentAt!.toIso8601String(),
        if (expiresAt != null) 'expiresAt': expiresAt!.toIso8601String(),
        'isAllClear': isAllClear,
      };
}

class NewsItem {
  const NewsItem({
    required this.title,
    this.source = '',
    this.at = '',
    this.link = '',
  });

  final String title;
  final String source;
  final String at;
  final String link;

  factory NewsItem.fromJson(Map<String, dynamic> json) => NewsItem(
        title: (json['title'] ?? '').toString(),
        source: (json['source'] ?? '').toString(),
        at: (json['at'] ?? '').toString(),
        link: (json['link'] ?? '').toString(),
      );

  Map<String, dynamic> toJson() => {
        'title': title,
        'source': source,
        'at': at,
        'link': link,
      };
}

class RealtimeEvent {
  const RealtimeEvent({
    required this.id,
    required this.event,
    required this.payload,
  });

  final String id;
  final String event;
  final Map<String, dynamic> payload;
}

class ReceiverPresence {
  const ReceiverPresence({
    required this.id,
    required this.name,
    required this.language,
    this.connection = 'CONNECTED',
  });

  final String id;
  final String name;
  final String language;
  final String connection;

  factory ReceiverPresence.fromJson(Map<String, dynamic> json) =>
      ReceiverPresence(
        id: (json['id'] ?? json['receiverId'] ?? '').toString(),
        name: (json['name'] ?? 'Receiver').toString(),
        language: (json['language'] ?? 'en').toString(),
        connection: (json['connection'] ?? 'CONNECTED').toString(),
      );
}

class DeliveryAck {
  const DeliveryAck({
    required this.messageId,
    required this.receiverId,
    required this.name,
    required this.status,
    required this.at,
  });

  final String messageId;
  final String receiverId;
  final String name;
  final String status; // RECEIVED | SAFE | NEED_HELP
  final DateTime? at;

  factory DeliveryAck.fromJson(Map<String, dynamic> json) => DeliveryAck(
        messageId: (json['messageId'] ?? '').toString(),
        receiverId: (json['receiverId'] ?? '').toString(),
        name: (json['name'] ?? 'Receiver').toString(),
        status: (json['status'] ?? 'RECEIVED').toString(),
        at: _parseDate(json['at']),
      );
}

class LiveKitCredentials {
  const LiveKitCredentials({
    required this.url,
    required this.token,
    required this.room,
    required this.live,
  });

  final String url;
  final String token;
  final String room;
  final bool live;
}

DateTime? _parseDate(dynamic value) {
  if (value == null) return null;
  if (value is int) return DateTime.fromMillisecondsSinceEpoch(value);
  if (value is String && value.isNotEmpty) {
    return DateTime.tryParse(value);
  }
  return null;
}
