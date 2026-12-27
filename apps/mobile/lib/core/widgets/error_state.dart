import 'package:flutter/material.dart';
import '../theme/app_colors.dart';
import '../theme/app_spacing.dart';
import 'edu_illustrations.dart';
import 'soft_surface.dart';

/// Standar Error State Bahasa Indonesia dengan tombol `Coba Lagi` atau `Kembali` (design.md §6).
class ErrorState extends StatelessWidget {
  const ErrorState({
    super.key,
    this.title = 'Gagal memuat data',
    required this.message,
    this.onRetry,
    this.retryLabel = 'Coba Lagi',
    this.onBack,
    this.backLabel = 'Kembali',
  });

  final String title;
  final String message;
  final VoidCallback? onRetry;
  final String retryLabel;
  final VoidCallback? onBack;
  final String backLabel;

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;

    return SoftCard(
      borderColor: AppColors.dangerBg,
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.lg,
        vertical: AppSpacing.lg,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const LayeredEmblem(
            icon: Icons.warning_amber_rounded,
            bgColor: AppColors.dangerBg,
            iconColor: AppColors.dangerIcon,
            size: 68,
          ),
          const SizedBox(height: AppSpacing.md),
          Text(
            title,
            textAlign: TextAlign.center,
            style: textTheme.titleMedium,
          ),
          const SizedBox(height: 6),
          Text(
            message,
            textAlign: TextAlign.center,
            style: textTheme.bodyMedium,
          ),
          if (onRetry != null || onBack != null) ...[
            const SizedBox(height: AppSpacing.md),
            Wrap(
              spacing: AppSpacing.sm,
              runSpacing: AppSpacing.sm,
              alignment: WrapAlignment.center,
              children: [
                if (onRetry != null)
                  ElevatedButton.icon(
                    onPressed: onRetry,
                    icon: const Icon(Icons.refresh_rounded, size: 18),
                    label: Text(retryLabel),
                  ),
                if (onBack != null)
                  OutlinedButton.icon(
                    onPressed: onBack,
                    icon: const Icon(Icons.arrow_back_rounded, size: 18),
                    label: Text(backLabel),
                  ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}
