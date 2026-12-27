import 'package:flutter/material.dart';

/// Palet warna resmi Edunexa Home (WCAG 2.1 AA, rasio kontras >= 4.5:1).
/// Sumber kebenaran: docs/Design/design.md (§3.1) & referensi visual EduLearn.
class AppColors {
  const AppColors._();

  // Brand & Primary
  static const Color primary400 = Color(0xFF6366F1);
  static const Color primary500 = Color(0xFF4F46E5);
  static const Color primary600 = Color(0xFF4338CA);
  static const Color primary700 = Color(0xFF3730A3);
  static const Color primary50 = Color(0xFFEEF2FF);

  // Neutral & Surface
  static const Color canvas = Color(0xFFF8F9FE);
  static const Color surface = Color(0xFFFFFFFF);
  static const Color surfaceSoft = Color(0xFFF3F5FC);
  static const Color borderSubtle = Color(0xFFE2E8F0);
  static const Color borderHairline = Color(0xFFECEFF8);
  static const Color textPrimary = Color(0xFF0F172A);
  static const Color textSecondary = Color(0xFF475569);
  static const Color textMuted = Color(0xFF64748B);

  // Semantic Status (teks gelap di atas latar pastel)
  static const Color successBg = Color(0xFFDCFCE7);
  static const Color successText = Color(0xFF166534);
  static const Color successIcon = Color(0xFF16A34A);

  static const Color dangerBg = Color(0xFFFEE2E2);
  static const Color dangerText = Color(0xFF991B1B);
  static const Color dangerIcon = Color(0xFFDC2626);
  static const Color liveSolidBg = Color(0xFFDC2626);

  static const Color warningBg = Color(0xFFFEF3C7);
  static const Color warningText = Color(0xFF92400E);
  static const Color warningIcon = Color(0xFFD97706);

  static const Color neutralBg = Color(0xFFF1F5F9);
  static const Color neutralText = Color(0xFF334155);
  static const Color neutralIcon = Color(0xFF64748B);

  // Aksen Kategori Pastel (4 Pintasan Beranda & Thumbnail Kartu)
  static const Color categoryBlueBg = Color(0xFFDBEAFE);
  static const Color categoryBlueIcon = Color(0xFF2563EB);

  static const Color categoryPinkBg = Color(0xFFFCE7F3);
  static const Color categoryPinkIcon = Color(0xFFDB2777);

  static const Color categoryYellowBg = Color(0xFFFEF3C7);
  static const Color categoryYellowIcon = Color(0xFFD97706);

  static const Color categoryPurpleBg = Color(0xFFF3E8FF);
  static const Color categoryPurpleIcon = Color(0xFF7C3AED);

  // Gradien Tile Berkarakter (inspirasi kartu Explore & My Learning EduLearn)
  static const List<List<Color>> tileGradients = [
    [Color(0xFF1E293B), Color(0xFF334155)], // Deep Slate + Blue Accent
    [Color(0xFF312E81), Color(0xFF4F46E5)], // Deep Royal Indigo
    [Color(0xFF0F4C5C), Color(0xFF0D9488)], // Deep Teal
    [Color(0xFF7C2D12), Color(0xFFD97706)], // Warm Amber Slate
  ];

  static const List<Color> tileIconAccents = [
    Color(0xFF60A5FA),
    Color(0xFFC4B5FD),
    Color(0xFF5EEAD4),
    Color(0xFFFDE68A),
  ];

  // Gradien Banner Pastel (kartu 2 kolom Beranda)
  static const List<List<Color>> pastelBannerGradients = [
    [Color(0xFFDBEAFE), Color(0xFFEEF2FF)],
    [Color(0xFFFCE7F3), Color(0xFFFFF1F2)],
    [Color(0xFFFEF3C7), Color(0xFFFFFBEB)],
    [Color(0xFFF3E8FF), Color(0xFFFAF5FF)],
  ];

  // Ambient Soft Shadows (menggantikan border 1px kaku)
  static const List<BoxShadow> shadowSoft = [
    BoxShadow(
      color: Color(0x0C0F172A),
      blurRadius: 20,
      spreadRadius: -2,
      offset: Offset(0, 6),
    ),
    BoxShadow(
      color: Color(0x064F46E5),
      blurRadius: 8,
      offset: Offset(0, 2),
    ),
  ];

  static const List<BoxShadow> shadowPrimary = [
    BoxShadow(
      color: Color(0x334F46E5),
      blurRadius: 20,
      spreadRadius: -4,
      offset: Offset(0, 10),
    ),
  ];

  static const List<BoxShadow> shadowNav = [
    BoxShadow(
      color: Color(0x120F172A),
      blurRadius: 24,
      offset: Offset(0, -6),
    ),
  ];
}
