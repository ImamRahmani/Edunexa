import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../core/widgets/error_state.dart';
import '../../../core/widgets/skeleton_card.dart';
import '../../../core/widgets/soft_surface.dart';
import '../../../core/widgets/status_badge.dart';
import '../../auth/domain/auth_models.dart';
import '../../auth/presentation/auth_controller.dart';
import '../data/live_class_repository.dart';
import '../domain/live_class_models.dart';

/// MOB-15 — Jadwal Live Class Zoom berbasis WITA (FR-018, FR-019, AC-018, AC-019).
/// Mengadaptasi gaya Layar 7 "Live Classes" EduLearn: kartu sorotan bersih + avatar pengajar tanpa kotak berlapis.
class LiveClassListScreen extends ConsumerStatefulWidget {
  const LiveClassListScreen({super.key});

  @override
  ConsumerState<LiveClassListScreen> createState() => _LiveClassListScreenState();
}

class _LiveClassListScreenState extends ConsumerState<LiveClassListScreen> {
  bool _loading = true;
  String? _error;
  String? _selectedProgramId;
  List<StudentLiveClassItem> _upcoming = const [];
  List<StudentLiveClassItem> _archived = const [];

  @override
  void initState() {
    super.initState();
    _loadLiveClasses();
  }

  Future<void> _loadLiveClasses({String? programId}) async {
    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      final res = await ref
          .read(liveClassRepositoryProvider)
          .listLiveClasses(programId: programId);
      if (!mounted) return;
      setState(() {
        _upcoming = res.upcoming;
        _archived = res.archived;
        _loading = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.message;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = 'Gagal memuat jadwal Live Class. Silakan coba lagi.';
        _loading = false;
      });
    }
  }

  void _onSelectProgram(String? programId) {
    if (_selectedProgramId == programId) return;
    setState(() {
      _selectedProgramId = programId;
    });
    _loadLiveClasses(programId: programId);
  }

  Future<void> _copyToClipboard(String label, String value) async {
    await Clipboard.setData(ClipboardData(text: value));
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('$label berhasil disalin.'),
        behavior: SnackBarBehavior.floating,
      ),
    );
  }

  Future<void> _joinZoom(StudentLiveClassItem item) async {
    final rawUrl = item.zoomUrl;
    if (!item.canJoin || rawUrl == null || rawUrl.isEmpty) return;

    final uri = Uri.tryParse(rawUrl);
    if (uri == null) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Tautan Zoom tidak valid. Gunakan Meeting ID & Passcode.'),
          behavior: SnackBarBehavior.floating,
        ),
      );
      return;
    }

    try {
      final launched = await ref.read(zoomLauncherProvider)(uri);
      if (!launched && mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Tidak dapat membuka Zoom. Salin Meeting ID & Passcode.',
            ),
            behavior: SnackBarBehavior.floating,
          ),
        );
      }
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Gagal membuka tautan Zoom. Salin Meeting ID & Passcode.',
          ),
          behavior: SnackBarBehavior.floating,
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final activePrograms =
        ref.watch(authControllerProvider).user?.activePrograms ?? const [];

    return DefaultTabController(
      length: 2,
      child: Scaffold(
        backgroundColor: AppColors.canvas,
        appBar: AppBar(
          title: const Text('Live Class (WITA)'),
          centerTitle: false,
          bottom: const TabBar(
            tabs: [
              Tab(text: 'Akan Datang / Live'),
              Tab(text: 'Selesai / Arsip'),
            ],
          ),
        ),
        body: SafeArea(
          child: TabBarView(
            children: [
              _buildScheduleTab(
                context: context,
                items: _upcoming,
                activePrograms: activePrograms,
                isArchivedTab: false,
              ),
              _buildScheduleTab(
                context: context,
                items: _archived,
                activePrograms: activePrograms,
                isArchivedTab: true,
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildScheduleTab({
    required BuildContext context,
    required List<StudentLiveClassItem> items,
    required List<ProgramItem> activePrograms,
    required bool isArchivedTab,
  }) {
    return RefreshIndicator(
      color: AppColors.primary500,
      onRefresh: () => _loadLiveClasses(programId: _selectedProgramId),
      child: CustomScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        slivers: [
          if (activePrograms.isNotEmpty)
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.md,
                  14,
                  AppSpacing.md,
                  10,
                ),
                child: SizedBox(
                  height: AppSpacing.minTouchTarget,
                  child: ListView.separated(
                    scrollDirection: Axis.horizontal,
                    itemCount: activePrograms.length > 1
                        ? activePrograms.length + 1
                        : activePrograms.length,
                    separatorBuilder: (_, __) =>
                        const SizedBox(width: AppSpacing.sm),
                    itemBuilder: (context, index) {
                      if (activePrograms.length > 1 && index == 0) {
                        return ProgramFilterPill(
                          label: 'Semua',
                          selected: _selectedProgramId == null,
                          onTap: () => _onSelectProgram(null),
                        );
                      }
                      final program = activePrograms[
                          activePrograms.length > 1 ? index - 1 : index];
                      final isSelected = activePrograms.length == 1
                          ? true
                          : _selectedProgramId == program.id;
                      return ProgramFilterPill(
                        label: program.name,
                        selected: isSelected,
                        onTap: activePrograms.length == 1
                            ? null
                            : () => _onSelectProgram(program.id),
                      );
                    },
                  ),
                ),
              ),
            ),
          if (_loading)
            SliverPadding(
              padding: const EdgeInsets.all(AppSpacing.md),
              sliver: SliverList.separated(
                itemCount: 3,
                separatorBuilder: (_, __) => const SizedBox(height: 14),
                itemBuilder: (_, __) => const SkeletonCard(lines: 3),
              ),
            )
          else if (_error != null)
            SliverFillRemaining(
              hasScrollBody: false,
              child: Padding(
                padding: const EdgeInsets.all(AppSpacing.md),
                child: Center(
                  child: ErrorState(
                    title: 'Gagal Memuat Jadwal',
                    message: _error!,
                    onRetry: () => _loadLiveClasses(programId: _selectedProgramId),
                  ),
                ),
              ),
            )
          else if (items.isEmpty)
            SliverFillRemaining(
              hasScrollBody: false,
              child: Padding(
                padding: const EdgeInsets.all(AppSpacing.md),
                child: Center(
                  child: EmptyState(
                    icon: Icons.videocam_off_rounded,
                    title: isArchivedTab
                        ? 'Belum Ada Arsip'
                        : 'Belum Ada Jadwal Mendatang',
                    description: isArchivedTab
                        ? 'Sesi Live Class yang telah selesai akan tampil di sini.'
                        : 'Jadwal Live Class untuk program Anda belum tersedia.',
                  ),
                ),
              ),
            )
          else
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.md,
                4,
                AppSpacing.md,
                AppSpacing.xl,
              ),
              sliver: SliverList.separated(
                itemCount: items.length,
                separatorBuilder: (_, __) => const SizedBox(height: 14),
                itemBuilder: (context, index) {
                  final item = items[index];
                  return FadeSlideEntrance(
                    child: StudentLiveClassCard(
                      item: item,
                      showJoinControls: !isArchivedTab,
                      featured: !isArchivedTab && (index == 0 || item.canJoin),
                      onJoinTap: () => _joinZoom(item),
                      onCopyTap: _copyToClipboard,
                    ),
                  );
                },
              ),
            ),
        ],
      ),
    );
  }
}

StatusBadgeVariant liveClassBadgeVariant(LiveClassStatus status) {
  switch (status) {
    case LiveClassStatus.live:
      return StatusBadgeVariant.live;
    case LiveClassStatus.joinable:
      return StatusBadgeVariant.success;
    case LiveClassStatus.upcoming:
      return StatusBadgeVariant.warning;
    case LiveClassStatus.archived:
      return StatusBadgeVariant.neutral;
  }
}

/// Kartu jadwal Live Class reusable untuk MOB-15 dan kartu terdekat di MOB-04.
class StudentLiveClassCard extends StatelessWidget {
  const StudentLiveClassCard({
    super.key,
    required this.item,
    required this.showJoinControls,
    required this.onJoinTap,
    required this.onCopyTap,
    this.featured = false,
  });

  final StudentLiveClassItem item;
  final bool showJoinControls;
  final VoidCallback onJoinTap;
  final Future<void> Function(String label, String value) onCopyTap;
  final bool featured;

  String _instructorInitial(String name) {
    final trimmed = name.trim();
    if (trimmed.isEmpty) return 'T';
    final parts = trimmed.split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
    if (parts.length == 1) return parts.first.substring(0, 1).toUpperCase();
    return '${parts.first.substring(0, 1)}${parts[1].substring(0, 1)}'.toUpperCase();
  }

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    final hasCredentials = showJoinControls &&
        ((item.meetingId != null && item.meetingId!.isNotEmpty) ||
            (item.passcode != null && item.passcode!.isNotEmpty));

    return SoftCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Header strip bernuansa pastel untuk kartu sorotan (ala Layar 7 EduLearn)
          Container(
            padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
            decoration: BoxDecoration(
              gradient: featured
                  ? const LinearGradient(
                      colors: [Color(0xFFEEF2FF), Color(0xFFF5F3FF)],
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                    )
                  : null,
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Wrap(
                  spacing: 8,
                  runSpacing: 6,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    StatusBadge(
                      variant: liveClassBadgeVariant(item.status),
                      label: item.statusLabel,
                    ),
                    ProgramTagPill(
                      label: item.programName,
                      inverted: featured,
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                Text(
                  item.title,
                  style: textTheme.titleLarge?.copyWith(fontSize: 17),
                ),
                const SizedBox(height: 10),
                // Baris Pengajar dengan avatar inisial + tanggal & jam WITA
                Row(
                  children: [
                    Container(
                      width: 34,
                      height: 34,
                      decoration: const BoxDecoration(
                        gradient: LinearGradient(
                          colors: [AppColors.primary400, AppColors.primary600],
                          begin: Alignment.topLeft,
                          end: Alignment.bottomRight,
                        ),
                        shape: BoxShape.circle,
                      ),
                      alignment: Alignment.center,
                      child: Text(
                        _instructorInitial(item.instructorName),
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                          color: Colors.white,
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            item.instructorName,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 13.5,
                              fontWeight: FontWeight.w700,
                              color: AppColors.textPrimary,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Wrap(
                            spacing: 10,
                            runSpacing: 2,
                            children: [
                              Text(
                                item.dateDisplayWita,
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w500,
                                  color: AppColors.textSecondary,
                                ),
                              ),
                              Text(
                                item.timeRangeWita,
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.primary600,
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),

          if (hasCredentials || showJoinControls)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (hasCredentials) ...[
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 4,
                      ),
                      decoration: BoxDecoration(
                        color: AppColors.surfaceSoft,
                        borderRadius: BorderRadius.circular(14),
                      ),
                      child: Column(
                        children: [
                          if (item.meetingId != null &&
                              item.meetingId!.isNotEmpty)
                            _CredentialCopyRow(
                              label: 'Meeting ID',
                              value: item.meetingId!,
                              buttonKey: Key('copy_meeting_id_${item.id}'),
                              onCopy: () =>
                                  onCopyTap('Meeting ID', item.meetingId!),
                            ),
                          if (item.meetingId != null &&
                              item.meetingId!.isNotEmpty &&
                              item.passcode != null &&
                              item.passcode!.isNotEmpty)
                            const Divider(height: 1),
                          if (item.passcode != null &&
                              item.passcode!.isNotEmpty)
                            _CredentialCopyRow(
                              label: 'Passcode',
                              value: item.passcode!,
                              buttonKey: Key('copy_passcode_${item.id}'),
                              onCopy: () =>
                                  onCopyTap('Passcode', item.passcode!),
                            ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 12),
                  ],
                  if (showJoinControls) ...[
                    DecoratedBox(
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(AppSpacing.radiusPill),
                        boxShadow: (item.canJoin && item.zoomUrl != null)
                            ? AppColors.shadowPrimary
                            : null,
                      ),
                      child: SizedBox(
                        width: double.infinity,
                        height: AppSpacing.minTouchTarget,
                        child: ElevatedButton.icon(
                          key: Key('join_zoom_btn_${item.id}'),
                          onPressed: item.canJoin && item.zoomUrl != null
                              ? onJoinTap
                              : null,
                          icon: const Icon(Icons.videocam_rounded, size: 20),
                          label: const Text('Gabung Zoom'),
                        ),
                      ),
                    ),
                    if (!item.canJoin) ...[
                      const SizedBox(height: 6),
                      Text(
                        item.disabledReason ?? 'Dibuka 15 menit sebelum mulai',
                        textAlign: TextAlign.center,
                        style: textTheme.labelSmall,
                      ),
                    ],
                  ],
                ],
              ),
            ),
        ],
      ),
    );
  }
}

class _CredentialCopyRow extends StatelessWidget {
  const _CredentialCopyRow({
    required this.label,
    required this.value,
    required this.buttonKey,
    required this.onCopy,
  });

  final String label;
  final String value;
  final Key buttonKey;
  final VoidCallback onCopy;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 6),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  style: const TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w500,
                    color: AppColors.textMuted,
                  ),
                ),
                const SizedBox(height: 1),
                Text(
                  value,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 13.5,
                    fontWeight: FontWeight.w700,
                    color: AppColors.textPrimary,
                  ),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(width: 8),
        Semantics(
          button: true,
          label: 'Salin $label',
          child: TextButton.icon(
            key: buttonKey,
            style: TextButton.styleFrom(
              minimumSize: const Size(
                AppSpacing.minTouchTarget,
                AppSpacing.minTouchTarget,
              ),
              foregroundColor: AppColors.primary500,
              padding: const EdgeInsets.symmetric(horizontal: 10),
            ),
            onPressed: onCopy,
            icon: const Icon(Icons.copy_rounded, size: 15),
            label: const Text('Salin'),
          ),
        ),
      ],
    );
  }
}
