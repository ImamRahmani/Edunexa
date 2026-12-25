import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../features/shell/presentation/foundation_home_screen.dart';
import '../features/shell/presentation/tab_placeholder_screen.dart';
import 'app_shell.dart';

class AppRoutes {
  const AppRoutes._();

  static const String home = '/';
  static const String materials = '/materials';
  static const String quizzes = '/quizzes';
  static const String liveClasses = '/live-classes';
}

final routerProvider = Provider<GoRouter>((ref) {
  return GoRouter(
    initialLocation: AppRoutes.home,
    routes: [
      StatefulShellRoute.indexedStack(
        builder: (context, state, navigationShell) {
          return AppShell(navigationShell: navigationShell);
        },
        branches: [
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: AppRoutes.home,
                name: 'home',
                builder: (context, state) => const FoundationHomeScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: AppRoutes.materials,
                name: 'materials',
                builder: (context, state) => const TabPlaceholderScreen(
                  title: 'Materi Belajar',
                  description:
                      'Katalog 4 tingkat (Video YouTube & Modul PDF) akan dibangun pada Milestone 3 (TASK-012).',
                  icon: Icons.menu_book_rounded,
                ),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: AppRoutes.quizzes,
                name: 'quizzes',
                builder: (context, state) => const TabPlaceholderScreen(
                  title: 'Paket Latihan & Riwayat',
                  description:
                      'Latihan soal, penyimpanan progres otomatis, dan Smart Remediation akan dibangun pada Milestone 4 (TASK-016 & TASK-017).',
                  icon: Icons.assignment_rounded,
                ),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: AppRoutes.liveClasses,
                name: 'live-classes',
                builder: (context, state) => const TabPlaceholderScreen(
                  title: 'Jadwal Live Class (WITA)',
                  description:
                      'Daftar kelas Zoom WITA dengan tombol aktif H-15 menit akan dibangun pada Milestone 5 (TASK-020).',
                  icon: Icons.videocam_rounded,
                ),
              ),
            ],
          ),
        ],
      ),
    ],
  );
});
