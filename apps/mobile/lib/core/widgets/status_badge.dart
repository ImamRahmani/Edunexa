import 'package:flutter/material.dart';
import '../theme/app_colors.dart';
import '../theme/app_spacing.dart';

enum StatusBadgeVariant { success, danger, live, warning, neutral }

/// Badge status WCAG 2.1 AA: selalu menggabungkan ikon/indikator + label teks (tidak hanya warna).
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

    final isLive = variant == StatusBadgeVariant.live;

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(AppSpacing.radiusPill),
        boxShadow: isLive
            ? const [
                BoxShadow(
                  color: Color(0x40DC2626),
                  blurRadius: 8,
                  offset: Offset(0, 2),
                ),
              ]
            : null,
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (isLive)
            ExcludeSemantics(
              child: Container(
                width: 10,
                height: 10,
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.35),
                  shape: BoxShape.circle,
                ),
                alignment: Alignment.center,
                child: Container(
                  width: 6,
                  height: 6,
                  decoration: const BoxDecoration(
                    color: Colors.white,
                    shape: BoxShape.circle,
                  ),
                ),
              ),
            )
          else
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
                fontSize: 11.5,
                fontWeight: FontWeight.w700,
                height: 1.25,
                letterSpacing: isLive ? 0.3 : 0,
                color: fg,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
