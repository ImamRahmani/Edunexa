import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../theme/app_colors.dart';
import '../theme/app_spacing.dart';

enum HeroArtworkVariant { study, resume, live }

/// Ilustrasi vektor dekoratif untuk Hero Banner MOB-04 (mengadaptasi banner biru EduLearn).
/// Menggunakan vektor Flutter murni (tajam di semua DPI, tanpa emoji, tanpa gambar berat).
class HeroBannerArtwork extends StatelessWidget {
  const HeroBannerArtwork({
    super.key,
    required this.variant,
  });

  final HeroArtworkVariant variant;

  @override
  Widget build(BuildContext context) {
    final (mainIcon, badgeIcon, accentColor) = switch (variant) {
      HeroArtworkVariant.resume => (
        Icons.edit_note_rounded,
        Icons.timer_rounded,
        const Color(0xFFFDE68A),
      ),
      HeroArtworkVariant.live => (
        Icons.videocam_rounded,
        Icons.podcasts_rounded,
        const Color(0xFFFCA5A5),
      ),
      HeroArtworkVariant.study => (
        Icons.auto_stories_rounded,
        Icons.school_rounded,
        const Color(0xFFBFDBFE),
      ),
    };

    return ExcludeSemantics(
      child: SizedBox(
        width: 96,
        height: 96,
        child: Stack(
          clipBehavior: Clip.none,
          alignment: Alignment.center,
          children: [
            // Halo luar lembut
            Container(
              width: 92,
              height: 92,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: Colors.white.withValues(alpha: 0.12),
              ),
            ),
            // Lingkaran inti mengambang
            Container(
              width: 68,
              height: 68,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: LinearGradient(
                  colors: [
                    Colors.white.withValues(alpha: 0.28),
                    Colors.white.withValues(alpha: 0.10),
                  ],
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                ),
                border: Border.all(
                  color: Colors.white.withValues(alpha: 0.28),
                  width: 1.2,
                ),
              ),
              child: Icon(mainIcon, size: 34, color: Colors.white),
            ),
            // Aksen melayang kanan atas
            Positioned(
              top: 2,
              right: 2,
              child: Container(
                width: 30,
                height: 30,
                decoration: BoxDecoration(
                  color: accentColor,
                  shape: BoxShape.circle,
                  boxShadow: const [
                    BoxShadow(
                      color: Color(0x280F172A),
                      blurRadius: 8,
                      offset: Offset(0, 3),
                    ),
                  ],
                ),
                child: Icon(badgeIcon, size: 16, color: AppColors.primary700),
              ),
            ),
            // Titik geometris kiri bawah
            Positioned(
              bottom: 6,
              left: 4,
              child: Container(
                width: 12,
                height: 12,
                decoration: BoxDecoration(
                  color: accentColor.withValues(alpha: 0.9),
                  shape: BoxShape.circle,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Ornamen gelombang halus di belakang banner gradien (Hero Banner & Auth Header).
class SoftWavePainter extends CustomPainter {
  const SoftWavePainter({this.opacity = 0.10});

  final double opacity;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = Colors.white.withValues(alpha: opacity)
      ..style = PaintingStyle.fill;

    canvas.drawCircle(
      Offset(size.width * 0.92, size.height * 0.12),
      size.width * 0.34,
      paint,
    );
    canvas.drawCircle(
      Offset(size.width * 0.72, size.height * 0.95),
      size.width * 0.24,
      paint..color = Colors.white.withValues(alpha: opacity * 0.75),
    );
  }

  @override
  bool shouldRepaint(covariant SoftWavePainter oldDelegate) =>
      oldDelegate.opacity != opacity;
}

/// Thumbnail grafis pastel di bagian atas kartu 2 kolom Beranda (inspirasi Popular Courses EduLearn).
class QuizCardThumbBanner extends StatelessWidget {
  const QuizCardThumbBanner({
    super.key,
    required this.colorIndex,
    required this.programName,
    this.hasInProgress = false,
  });

  final int colorIndex;
  final String programName;
  final bool hasInProgress;

  @override
  Widget build(BuildContext context) {
    final idx = colorIndex % 4;
    final gradientColors = AppColors.pastelBannerGradients[idx];
    final (icon, iconColor) = switch (idx) {
      0 => (Icons.functions_rounded, AppColors.categoryBlueIcon),
      1 => (Icons.menu_book_rounded, AppColors.categoryPinkIcon),
      2 => (Icons.lightbulb_rounded, AppColors.categoryYellowIcon),
      _ => (Icons.psychology_rounded, AppColors.categoryPurpleIcon),
    };

    return SizedBox(
      height: 78,
      width: double.infinity,
      child: Stack(
        fit: StackFit.expand,
        children: [
          DecoratedBox(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                colors: gradientColors,
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
              ),
            ),
          ),
          // Lingkaran lembut dekoratif
          Positioned(
            right: -14,
            top: -16,
            child: ExcludeSemantics(
              child: Container(
                width: 64,
                height: 64,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: iconColor.withValues(alpha: 0.11),
                ),
              ),
            ),
          ),
          Positioned(
            left: -10,
            bottom: -18,
            child: ExcludeSemantics(
              child: Container(
                width: 48,
                height: 48,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: Colors.white.withValues(alpha: 0.55),
                ),
              ),
            ),
          ),
          // Ikon utama mengambang di tengah
          Center(
            child: ExcludeSemantics(
              child: Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(14),
                  boxShadow: const [
                    BoxShadow(
                      color: Color(0x140F172A),
                      blurRadius: 10,
                      offset: Offset(0, 4),
                    ),
                  ],
                ),
                child: Icon(icon, size: 23, color: iconColor),
              ),
            ),
          ),
          // Pill Program melayang di kiri atas
          Positioned(
            top: 8,
            left: 8,
            right: hasInProgress ? 28 : 8,
            child: Align(
              alignment: Alignment.topLeft,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.92),
                  borderRadius: BorderRadius.circular(AppSpacing.radiusPill),
                ),
                child: Text(
                  programName,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 10.5,
                    fontWeight: FontWeight.w700,
                    color: iconColor,
                  ),
                ),
              ),
            ),
          ),
          if (hasInProgress)
            Positioned(
              top: 8,
              right: 8,
              child: ExcludeSemantics(
                child: Container(
                  width: 10,
                  height: 10,
                  decoration: BoxDecoration(
                    color: AppColors.warningIcon,
                    shape: BoxShape.circle,
                    border: Border.all(color: Colors.white, width: 1.5),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

/// Ikon-tile berkarakter ala "Explore Courses" & "My Learning" EduLearn.
class SubjectVisualTile extends StatelessWidget {
  const SubjectVisualTile({
    super.key,
    required this.colorIndex,
    required this.icon,
    this.size = 58,
  });

  final int colorIndex;
  final IconData icon;
  final double size;

  @override
  Widget build(BuildContext context) {
    final idx = colorIndex % AppColors.tileGradients.length;
    final colors = AppColors.tileGradients[idx];
    final accent = AppColors.tileIconAccents[idx];

    return ExcludeSemantics(
      child: Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          gradient: LinearGradient(
            colors: colors,
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
          ),
          borderRadius: BorderRadius.circular(16),
          boxShadow: [
            BoxShadow(
              color: colors.first.withValues(alpha: 0.22),
              blurRadius: 12,
              offset: const Offset(0, 5),
            ),
          ],
        ),
        child: Stack(
          children: [
            Positioned(
              right: -8,
              top: -8,
              child: Container(
                width: size * 0.55,
                height: size * 0.55,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: Colors.white.withValues(alpha: 0.10),
                ),
              ),
            ),
            Center(
              child: Icon(icon, color: accent, size: size * 0.48),
            ),
          ],
        ),
      ),
    );
  }
}

/// Circular Score Gauge animatif untuk MOB-13 (terinspirasi semangat positif Layar 9 EduLearn).
class AnimatedScoreRing extends StatelessWidget {
  const AnimatedScoreRing({
    super.key,
    required this.score,
    required this.allPassed,
    this.size = 136,
  });

  final int score;
  final bool allPassed;
  final double size;

  @override
  Widget build(BuildContext context) {
    final targetProgress = (score / 100).clamp(0.0, 1.0);
    final disableAnim = MediaQuery.disableAnimationsOf(context);
    final ringColor = allPassed ? AppColors.successIcon : AppColors.primary500;
    final trackColor =
        allPassed ? AppColors.successBg : AppColors.primary50;

    return TweenAnimationBuilder<double>(
      tween: Tween<double>(
        begin: disableAnim ? targetProgress : 0,
        end: targetProgress,
      ),
      duration: disableAnim ? Duration.zero : AppSpacing.animEmphasis,
      curve: Curves.easeOutCubic,
      builder: (context, progress, _) {
        return SizedBox(
          width: size + (allPassed ? 56 : 0),
          height: size + 8,
          child: Stack(
            alignment: Alignment.center,
            children: [
              if (allPassed)
                ExcludeSemantics(
                  child: CustomPaint(
                    size: Size(size + 56, size + 8),
                    painter: const _ConfettiAccentPainter(),
                  ),
                ),
              CustomPaint(
                size: Size(size, size),
                painter: _ScoreRingPainter(
                  progress: progress,
                  ringColor: ringColor,
                  trackColor: trackColor,
                ),
              ),
              Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    '$score',
                    style: TextStyle(
                      fontSize: 42,
                      fontWeight: FontWeight.w800,
                      height: 1.0,
                      letterSpacing: -1,
                      color: allPassed
                          ? AppColors.successText
                          : AppColors.textPrimary,
                    ),
                  ),
                  const SizedBox(height: 2),
                  const Text(
                    'dari 100',
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: AppColors.textMuted,
                    ),
                  ),
                ],
              ),
            ],
          ),
        );
      },
    );
  }
}

class _ScoreRingPainter extends CustomPainter {
  const _ScoreRingPainter({
    required this.progress,
    required this.ringColor,
    required this.trackColor,
  });

  final double progress;
  final Color ringColor;
  final Color trackColor;

  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width / 2, size.height / 2);
    final radius = (size.width / 2) - 10;
    const strokeWidth = 11.0;

    final trackPaint = Paint()
      ..color = trackColor
      ..style = PaintingStyle.stroke
      ..strokeWidth = strokeWidth
      ..strokeCap = StrokeCap.round;

    canvas.drawCircle(center, radius, trackPaint);

    if (progress > 0) {
      final arcPaint = Paint()
        ..color = ringColor
        ..style = PaintingStyle.stroke
        ..strokeWidth = strokeWidth
        ..strokeCap = StrokeCap.round;

      canvas.drawArc(
        Rect.fromCircle(center: center, radius: radius),
        -math.pi / 2,
        2 * math.pi * progress,
        false,
        arcPaint,
      );
    }
  }

  @override
  bool shouldRepaint(covariant _ScoreRingPainter oldDelegate) =>
      oldDelegate.progress != progress || oldDelegate.ringColor != ringColor;
}

class _ConfettiAccentPainter extends CustomPainter {
  const _ConfettiAccentPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final dots = [
      (Offset(size.width * 0.12, size.height * 0.22), 4.5, AppColors.primary500),
      (Offset(size.width * 0.88, size.height * 0.20), 4.0, AppColors.warningIcon),
      (Offset(size.width * 0.08, size.height * 0.70), 3.5, AppColors.categoryPinkIcon),
      (Offset(size.width * 0.90, size.height * 0.72), 4.5, AppColors.successIcon),
      (Offset(size.width * 0.20, size.height * 0.10), 3.0, AppColors.categoryYellowIcon),
      (Offset(size.width * 0.80, size.height * 0.88), 3.0, AppColors.categoryBlueIcon),
    ];

    for (final (offset, r, color) in dots) {
      canvas.drawCircle(
        offset,
        r,
        Paint()..color = color.withValues(alpha: 0.75),
      );
    }
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

/// Emblem ilustratif berlapis untuk layar Status Akun, Empty State, dan Error State.
class LayeredEmblem extends StatelessWidget {
  const LayeredEmblem({
    super.key,
    required this.icon,
    required this.bgColor,
    required this.iconColor,
    this.size = 76,
  });

  final IconData icon;
  final Color bgColor;
  final Color iconColor;
  final double size;

  @override
  Widget build(BuildContext context) {
    return ExcludeSemantics(
      child: SizedBox(
        width: size,
        height: size,
        child: Stack(
          alignment: Alignment.center,
          children: [
            Container(
              width: size,
              height: size,
              decoration: BoxDecoration(
                color: bgColor.withValues(alpha: 0.45),
                shape: BoxShape.circle,
              ),
            ),
            Container(
              width: size * 0.74,
              height: size * 0.74,
              decoration: BoxDecoration(
                color: bgColor,
                shape: BoxShape.circle,
              ),
              child: Icon(icon, size: size * 0.38, color: iconColor),
            ),
          ],
        ),
      ),
    );
  }
}
