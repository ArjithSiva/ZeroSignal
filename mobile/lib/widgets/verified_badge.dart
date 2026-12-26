import 'package:material_ui/material_ui.dart';
import '../core/alert_verifier.dart';
import '../theme/app_theme.dart';

class VerifiedBadge extends StatelessWidget {
  const VerifiedBadge({super.key, required this.status, this.compact = false});

  final VerificationStatus status;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    late final Color color;
    late final IconData icon;
    late final String label;

    switch (status) {
      case VerificationStatus.verified:
        color = isDark ? AppColors.success : const Color(0xFF137137);
        icon = Icons.verified_user_rounded;
        label = 'Verified';
      case VerificationStatus.rejected:
        color = isDark ? AppColors.critical : const Color(0xFFB91C1C);
        icon = Icons.gpp_bad_rounded;
        label = 'Tampered';
      case VerificationStatus.unverified:
        color = isDark ? AppColors.warning : const Color(0xFFA14A09);
        icon = Icons.shield_outlined;
        label = 'Unverified';
    }

    return Container(
      padding: EdgeInsets.symmetric(
        horizontal: compact ? 8 : 10,
        vertical: compact ? 3 : 5,
      ),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: color.withValues(alpha: 0.45)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: compact ? 13 : 15, color: color),
          const SizedBox(width: 4),
          Text(
            label,
            style: TextStyle(
              color: color,
              fontSize: compact ? 11 : 12,
              fontWeight: FontWeight.w700,
              letterSpacing: 0.2,
            ),
          ),
        ],
      ),
    );
  }
}
