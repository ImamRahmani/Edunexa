import 'package:flutter/material.dart';
import '../theme/app_colors.dart';
import '../theme/app_spacing.dart';

/// Kartu permukaan halus ala EduLearn: sudut membulat lega + ambient soft shadow tanpa border kasar.
class SoftCard extends StatelessWidget {
  const SoftCard({
    super.key,
    required this.child,
    this.padding,
    this.onTap,
    this.tapKey,
    this.color = AppColors.surface,
    this.borderRadius = AppSpacing.radiusCard,
    this.borderColor,
    this.shadows,
  });

  final Widget child;
  final EdgeInsetsGeometry? padding;
  final VoidCallback? onTap;
  final Key? tapKey;
  final Color color;
  final double borderRadius;
  final Color? borderColor;
  final List<BoxShadow>? shadows;

  @override
  Widget build(BuildContext context) {
    final radius = BorderRadius.circular(borderRadius);
    final inner = padding != null
        ? Padding(padding: padding!, child: child)
        : child;

    return Container(
      decoration: BoxDecoration(
        color: color,
        borderRadius: radius,
        border: borderColor != null
            ? Border.all(color: borderColor!)
            : Border.all(color: AppColors.borderHairline, width: 0.8),
        boxShadow: shadows ?? AppColors.shadowSoft,
      ),
      child: Material(
        color: Colors.transparent,
        borderRadius: radius,
        clipBehavior: Clip.antiAlias,
        child: onTap != null
            ? InkWell(
                key: tapKey,
                onTap: onTap,
                borderRadius: radius,
                child: inner,
              )
            : inner,
      ),
    );
  }
}

/// Efek masuk halus (fade + slight upward slide) yang menghormati `disableAnimations` dan aman untuk `pumpAndSettle`.
class FadeSlideEntrance extends StatelessWidget {
  const FadeSlideEntrance({
    super.key,
    required this.child,
    this.offsetY = 12,
    this.duration = AppSpacing.animNormal,
  });

  final Widget child;
  final double offsetY;
  final Duration duration;

  @override
  Widget build(BuildContext context) {
    if (MediaQuery.disableAnimationsOf(context)) {
      return child;
    }

    return TweenAnimationBuilder<double>(
      tween: Tween<double>(begin: 0, end: 1),
      duration: duration,
      curve: Curves.easeOutCubic,
      child: child,
      builder: (context, value, childWidget) {
        return Opacity(
          opacity: value,
          child: Transform.translate(
            offset: Offset(0, (1 - value) * offsetY),
            child: childWidget,
          ),
        );
      },
    );
  }
}

/// Chip filter Program bergaya EduLearn (bersih tanpa label atas, animasi warna halus, >= 48dp).
class ProgramFilterPill extends StatelessWidget {
  const ProgramFilterPill({
    super.key,
    required this.label,
    required this.selected,
    this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final duration = MediaQuery.disableAnimationsOf(context)
        ? Duration.zero
        : AppSpacing.animFast;

    return Semantics(
      button: true,
      selected: selected,
      label: 'Filter program $label',
      child: AnimatedContainer(
        duration: duration,
        curve: Curves.easeOut,
        decoration: BoxDecoration(
          color: selected ? AppColors.primary500 : AppColors.surface,
          borderRadius: BorderRadius.circular(AppSpacing.radiusPill),
          border: Border.all(
            color: selected ? AppColors.primary500 : AppColors.borderHairline,
          ),
          boxShadow: selected ? AppColors.shadowPrimary : AppColors.shadowSoft,
        ),
        child: Material(
          color: Colors.transparent,
          borderRadius: BorderRadius.circular(AppSpacing.radiusPill),
          child: InkWell(
            onTap: onTap,
            borderRadius: BorderRadius.circular(AppSpacing.radiusPill),
            child: Container(
              constraints: const BoxConstraints(
                minHeight: AppSpacing.minTouchTarget,
                minWidth: AppSpacing.minTouchTarget,
              ),
              padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 10),
              alignment: Alignment.center,
              child: Text(
                label,
                style: TextStyle(
                  fontSize: 13.5,
                  fontWeight: FontWeight.w600,
                  color: selected ? Colors.white : AppColors.textPrimary,
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Chip mini penanda Program (soft indigo pill).
class ProgramTagPill extends StatelessWidget {
  const ProgramTagPill({
    super.key,
    required this.label,
    this.inverted = false,
  });

  final String label;
  final bool inverted;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: inverted
            ? Colors.white.withValues(alpha: 0.92)
            : AppColors.primary50,
        borderRadius: BorderRadius.circular(AppSpacing.radiusPill),
      ),
      child: Text(
        label,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: TextStyle(
          fontSize: 11,
          fontWeight: FontWeight.w700,
          color: AppColors.primary600,
        ),
      ),
    );
  }
}
