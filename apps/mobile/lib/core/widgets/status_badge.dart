import 'package:flutter/material.dart';
import '../theme/app_colors.dart';
import '../theme/app_spacing.dart';

enum StatusBadgeVariant { success, danger, live, warning, neutral }

/// Badge status WCAG 2.1 AA: selalu menggabungkan ikon + label teks (tidak hanya warna).
class StatusBadge extends StatelessWidget {
  const StatusBadge({
    super.key,
    required this.variant,
    required this.label,
  });

  final StatusBadgeVariant variant;
  final String label;

  @override
  Widget build(BuildContext context) {
    final (bg, fg, iconColor, icon) = switch (variant) {
      StatusBadgeVariant.success => (
        AppColors.successBg,
        AppColors.successText,
        AppColors.successIcon,
        Icons.check_circle_rounded,
      ),
      StatusBadgeVariant.danger => (
        AppColors.dangerBg,
        AppColors.dangerText,
        AppColors.dangerIcon,
        Icons.error_rounded,
      ),
      StatusBadgeVariant.live => (
        AppColors.liveSolidBg,
        Colors.white,
        Colors.white,
        Icons.podcasts_rounded,
      ),
      StatusBadgeVariant.warning => (
        AppColors.warningBg,
        AppColors.warningText,
        AppColors.warningIcon,
        Icons.schedule_rounded,
      ),
      StatusBadgeVariant.neutral => (
        AppColors.neutralBg,
        AppColors.neutralText,
        AppColors.neutralIcon,
        Icons.remove_circle_outline_rounded,
      ),
    };

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(AppSpacing.radiusPill),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          ExcludeSemantics(
            child: Icon(icon, size: 14, color: iconColor),
          ),
          const SizedBox(width: 5),
          Flexible(
            child: Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                height: 1.3,
                color: fg,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
