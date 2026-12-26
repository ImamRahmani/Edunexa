import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../core/theme/app_colors.dart';
import '../features/auth/domain/auth_models.dart';
import '../features/auth/presentation/account_status_screen.dart';
import '../features/auth/presentation/auth_controller.dart';
import '../features/auth/presentation/login_screen.dart';
import '../features/auth/presentation/profile_screen.dart';
import '../features/auth/presentation/register_screen.dart';
import '../features/catalog/domain/catalog_models.dart';
import '../features/catalog/presentation/catalog_subjects_screen.dart';
import '../features/catalog/presentation/catalog_topics_screen.dart';
import '../features/catalog/presentation/pdf_viewer_screen.dart';
import '../features/catalog/presentation/topic_materials_screen.dart';
import '../features/catalog/presentation/video_player_screen.dart';
import '../features/quiz/domain/quiz_models.dart';
import '../features/quiz/presentation/quiz_detail_screen.dart';
import '../features/quiz/presentation/quiz_list_screen.dart';
import '../features/quiz/presentation/quiz_result_screen.dart';
import '../features/quiz/presentation/quiz_review_screen.dart';
import '../features/quiz/presentation/quiz_taking_screen.dart';
import '../features/shell/presentation/foundation_home_screen.dart';
import '../features/shell/presentation/tab_placeholder_screen.dart';
import 'app_shell.dart';

class AppRoutes {
  const AppRoutes._();

  static const String splash = '/splash';
  static const String login = '/login';
  static const String register = '/register';
  static const String accountStatus = '/account-status';
  static const String profile = '/profile';

  static const String home = '/';
  static const String materials = '/materials';
  static const String subjectTopics = '/materials/subjects/:subjectId/topics';
  static const String topicMaterials = '/materials/topics/:topicId';
  static const String videoPlayer = '/materials/videos/:videoId';
  static const String pdfViewer = '/materials/pdfs/:pdfId';
  static const String quizzes = '/quizzes';
  static const String quizDetail = '/quizzes/:packageId';
  static const String quizTaking = '/quizzes/:packageId/take';
  static const String quizResult = '/quizzes/attempts/:attemptId/result';
  static const String quizReview = '/quizzes/attempts/:attemptId/review';
  static const String liveClasses = '/live-classes';
}

class _AuthRouterRefresh extends ChangeNotifier {
  void trigger() => notifyListeners();
}

final routerProvider = Provider<GoRouter>((ref) {
  final refreshNotifier = _AuthRouterRefresh();
  ref.listen<AuthState>(authControllerProvider, (_, __) {
    refreshNotifier.trigger();
  });
  ref.onDispose(refreshNotifier.dispose);

  return GoRouter(
    initialLocation: AppRoutes.splash,
    refreshListenable: refreshNotifier,
    redirect: (context, state) {
      final auth = ref.read(authControllerProvider);
      final loc = state.matchedLocation;

      if (auth.status == AuthStatus.initializing) {
        return loc == AppRoutes.splash ? null : AppRoutes.splash;
      }

      if (auth.status == AuthStatus.unauthenticated) {
        if (loc == AppRoutes.login || loc == AppRoutes.register) {
          return null;
        }
        return AppRoutes.login;
      }

      if (auth.status == AuthStatus.blocked) {
        return loc == AppRoutes.accountStatus ? null : AppRoutes.accountStatus;
      }

      // AuthStatus.authenticated
      if (loc == AppRoutes.splash ||
          loc == AppRoutes.login ||
          loc == AppRoutes.register ||
          loc == AppRoutes.accountStatus) {
        return AppRoutes.home;
      }

      return null;
    },
    routes: [
      GoRoute(
        path: AppRoutes.splash,
        name: 'splash',
        builder: (context, state) => const _SplashLoadingScreen(),
      ),
      GoRoute(
        path: AppRoutes.login,
        name: 'login',
        builder: (context, state) => const LoginScreen(),
      ),
      GoRoute(
        path: AppRoutes.register,
        name: 'register',
        builder: (context, state) => RegisterScreen(
          initialEmail: state.uri.queryParameters['email'],
        ),
      ),
      GoRoute(
        path: AppRoutes.accountStatus,
        name: 'accountStatus',
        builder: (context, state) => const AccountStatusScreen(),
      ),
      GoRoute(
        path: AppRoutes.profile,
        name: 'profile',
        builder: (context, state) => const ProfileScreen(),
      ),
      GoRoute(
        path: AppRoutes.subjectTopics,
        name: 'subjectTopics',
        builder: (context, state) => CatalogTopicsScreen(
          subjectId: state.pathParameters['subjectId'] ?? '',
          initialSubjectName: state.extra is String ? state.extra as String : null,
        ),
      ),
      GoRoute(
        path: AppRoutes.topicMaterials,
        name: 'topicMaterials',
        builder: (context, state) => TopicMaterialsScreen(
          topicId: state.pathParameters['topicId'] ?? '',
          initialTopicTitle: state.extra is String ? state.extra as String : null,
        ),
      ),
      GoRoute(
        path: AppRoutes.videoPlayer,
        name: 'videoPlayer',
        builder: (context, state) {
          final args = state.extra;
          if (args is VideoPlayerRouteArgs) {
            return VideoPlayerScreen(args: args);
          }
          return const CatalogSubjectsScreen();
        },
      ),
      GoRoute(
        path: AppRoutes.pdfViewer,
        name: 'pdfViewer',
        builder: (context, state) {
          final args = state.extra;
          if (args is PdfViewerRouteArgs) {
            return PdfViewerScreen(args: args);
          }
          return const CatalogSubjectsScreen();
        },
      ),
      GoRoute(
        path: AppRoutes.quizReview,
        name: 'quizReview',
        builder: (context, state) {
          final attemptId = state.pathParameters['attemptId'] ?? '';
          final args = state.extra;
          if (args is QuizReviewRouteArgs) {
            return QuizReviewScreen(args: args);
          }
          return QuizReviewScreen(
            args: QuizReviewRouteArgs(attemptId: attemptId),
          );
        },
      ),
      GoRoute(
        path: AppRoutes.quizResult,
        name: 'quizResult',
        builder: (context, state) {
          final attemptId = state.pathParameters['attemptId'] ?? '';
          final args = state.extra;
          if (args is QuizResultRouteArgs) {
            return QuizResultScreen(args: args);
          }
          return QuizResultScreen(
            args: QuizResultRouteArgs(attemptId: attemptId),
          );
        },
      ),
      GoRoute(
        path: AppRoutes.quizTaking,
        name: 'quizTaking',
        builder: (context, state) {
          final packageId = state.pathParameters['packageId'] ?? '';
          final args = state.extra;
          if (args is QuizTakingRouteArgs) {
            return QuizTakingScreen(args: args);
          }
          return QuizTakingScreen(
            args: QuizTakingRouteArgs(packageId: packageId),
          );
        },
      ),
      GoRoute(
        path: AppRoutes.quizDetail,
        name: 'quizDetail',
        builder: (context, state) => QuizDetailScreen(
          packageId: state.pathParameters['packageId'] ?? '',
        ),
      ),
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
                builder: (context, state) => const CatalogSubjectsScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: AppRoutes.quizzes,
                name: 'quizzes',
                builder: (context, state) => const QuizListScreen(),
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

class _SplashLoadingScreen extends StatelessWidget {
  const _SplashLoadingScreen();

  @override
  Widget build(BuildContext context) {
    return const Scaffold(
      backgroundColor: AppColors.canvas,
      body: Center(
        child: CircularProgressIndicator(color: AppColors.primary500),
      ),
    );
  }
}
