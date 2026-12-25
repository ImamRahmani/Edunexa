import 'package:flutter/material.dart';

/// Palet warna resmi Edunexa Home (WCAG 2.1 AA, rasio kontras >= 4.5:1).
/// Sumber kebenaran: docs/Design/design.md (§3.1).
class AppColors {
  const AppColors._();

  // Brand & Primary
  static const Color primary500 = Color(0xFF4F46E5);
  static const Color primary600 = Color(0xFF4338CA);
  static const Color primary50 = Color(0xFFEEF2FF);

  // Neutral & Surface
  static const Color canvas = Color(0xFFF8F9FE);
  static const Color surface = Color(0xFFFFFFFF);
  static const Color borderSubtle = Color(0xFFE2E8F0);
  static const Color textPrimary = Color(0xFF0F172A);
  static const Color textSecondary = Color(0xFF475569);
  static const Color textMuted = Color(0xFF64748B);

  // Semantic Status (teks gelap di atas latar pastel lembut)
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

  // Aksen Kategori Pastel (4 Pintasan Beranda & Mapel)
  static const Color categoryBlueBg = Color(0xFFDBEAFE);
  static const Color categoryBlueIcon = Color(0xFF2563EB);

  static const Color categoryPinkBg = Color(0xFFFCE7F3);
  static const Color categoryPinkIcon = Color(0xFFDB2777);

  static const Color categoryYellowBg = Color(0xFFFEF3C7);
  static const Color categoryYellowIcon = Color(0xFFD97706);

  static const Color categoryPurpleBg = Color(0xFFF3E8FF);
  static const Color categoryPurpleIcon = Color(0xFF7C3AED);
}
