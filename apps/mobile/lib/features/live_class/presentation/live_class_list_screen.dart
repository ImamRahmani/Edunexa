import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../core/widgets/error_state.dart';
import '../../../core/widgets/skeleton_card.dart';
import '../../../core/widgets/status_badge.dart';
import '../../auth/domain/auth_models.dart';
import '../../auth/presentation/auth_controller.dart';
import '../data/live_class_repository.dart';
import '../domain/live_class_models.dart';

/// MOB-15 — Jadwal Live Class Zoom berbasis WITA (FR-018, FR-019, AC-018, AC-019).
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
          content: Text('Tautan Zoom tidak valid. Gunakan Meeting ID & Passcode untuk bergabung.'),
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
              'Tidak dapat membuka aplikasi Zoom. Silakan salin Meeting ID & Passcode.',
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
            'Gagal membuka tautan Zoom. Silakan salin Meeting ID & Passcode.',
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
            labelColor: AppColors.primary500,
            unselectedLabelColor: AppColors.textSecondary,
            indicatorColor: AppColors.primary500,
            indicatorWeight: 2.5,
            labelStyle: TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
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
    final textTheme = Theme.of(context).textTheme;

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
                  AppSpacing.md,
                  AppSpacing.md,
                  AppSpacing.sm,
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Filter Program Aktif',
                      style: textTheme.labelMedium?.copyWith(
                        color: AppColors.textSecondary,
                      ),
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    SizedBox(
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
                            return _LiveClassProgramChip(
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
                          return _LiveClassProgramChip(
                            label: program.name,
                            selected: isSelected,
                            onTap: activePrograms.length == 1
                                ? null
                                : () => _onSelectProgram(program.id),
                          );
                        },
                      ),
                    ),
                  ],
                ),
              ),
            ),
          if (_loading)
            SliverPadding(
              padding: const EdgeInsets.all(AppSpacing.md),
              sliver: SliverList.separated(
                itemCount: 3,
                separatorBuilder: (_, __) => const SizedBox(height: AppSpacing.md),
                itemBuilder: (_, __) => const SkeletonCard(lines: 4),
              ),
            )
          else if (_error != null)
            SliverFillRemaining(
              hasScrollBody: false,
              child: ErrorState(
                title: 'Gagal Memuat Jadwal',
                message: _error!,
                onRetry: () => _loadLiveClasses(programId: _selectedProgramId),
              ),
            )
          else if (items.isEmpty)
            SliverFillRemaining(
              hasScrollBody: false,
              child: EmptyState(
                icon: Icons.videocam_off_rounded,
                title: isArchivedTab
                    ? 'Belum Ada Jadwal Arsip'
                    : 'Belum Ada Jadwal Mendatang',
                description: isArchivedTab
                    ? 'Jadwal Live Class yang telah selesai akan otomatis muncul di tab Selesai / Arsip.'
                    : 'Belum ada jadwal Live Class mendatang untuk Program aktif Anda saat ini.',
              ),
            )
          else
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.md,
                AppSpacing.sm,
                AppSpacing.md,
                AppSpacing.lg,
              ),
              sliver: SliverList.separated(
                itemCount: items.length,
                separatorBuilder: (_, __) => const SizedBox(height: AppSpacing.md),
                itemBuilder: (context, index) {
                  final item = items[index];
                  return StudentLiveClassCard(
                    item: item,
                    showJoinControls: !isArchivedTab,
                    onJoinTap: () => _joinZoom(item),
                    onCopyTap: _copyToClipboard,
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
  });

  final StudentLiveClassItem item;
  final bool showJoinControls;
  final VoidCallback onJoinTap;
  final Future<void> Function(String label, String value) onCopyTap;

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    final hasCredentials = showJoinControls &&
        ((item.meetingId != null && item.meetingId!.isNotEmpty) ||
            (item.passcode != null && item.passcode!.isNotEmpty));

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Wrap(
              spacing: AppSpacing.sm,
              runSpacing: AppSpacing.xs,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                StatusBadge(
                  variant: liveClassBadgeVariant(item.status),
                  label: item.statusLabel,
                ),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                  decoration: BoxDecoration(
                    color: AppColors.primary50,
                    borderRadius: BorderRadius.circular(AppSpacing.radiusPill),
                  ),
                  child: Text(
                    item.programName,
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: AppColors.primary600,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.sm),
            Text(
              item.title,
              style: textTheme.titleMedium,
            ),
            const SizedBox(height: 6),
            Row(
              children: [
                const ExcludeSemantics(
                  child: Icon(
                    Icons.person_outline_rounded,
                    size: 16,
                    color: AppColors.textMuted,
                  ),
                ),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(
                    'Pengajar: ${item.instructorName}',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: textTheme.bodyMedium,
                  ),
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.sm),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.canvas,
                borderRadius: BorderRadius.circular(AppSpacing.radiusControl),
                border: Border.all(color: AppColors.borderSubtle),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const ExcludeSemantics(
                        child: Icon(
                          Icons.calendar_today_rounded,
                          size: 15,
                          color: AppColors.primary500,
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          item.dateDisplayWita,
                          style: const TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w600,
                            color: AppColors.textPrimary,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Row(
                    children: [
                      const ExcludeSemantics(
                        child: Icon(
                          Icons.schedule_rounded,
                          size: 15,
                          color: AppColors.primary500,
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          item.timeRangeWita,
                          style: const TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w600,
                            color: AppColors.textPrimary,
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            if (hasCredentials) ...[
              const SizedBox(height: AppSpacing.sm),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.symmetric(
                  horizontal: 12,
                  vertical: 8,
                ),
                decoration: BoxDecoration(
                  color: AppColors.surface,
                  borderRadius: BorderRadius.circular(AppSpacing.radiusControl),
                  border: Border.all(color: AppColors.borderSubtle),
                ),
                child: Column(
                  children: [
                    if (item.meetingId != null && item.meetingId!.isNotEmpty)
                      _CredentialCopyRow(
                        label: 'Meeting ID',
                        value: item.meetingId!,
                        buttonKey: Key('copy_meeting_id_${item.id}'),
                        onCopy: () => onCopyTap('Meeting ID', item.meetingId!),
                      ),
                    if (item.meetingId != null &&
                        item.meetingId!.isNotEmpty &&
                        item.passcode != null &&
                        item.passcode!.isNotEmpty)
                      const Divider(height: 1, color: AppColors.borderSubtle),
                    if (item.passcode != null && item.passcode!.isNotEmpty)
                      _CredentialCopyRow(
                        label: 'Passcode',
                        value: item.passcode!,
                        buttonKey: Key('copy_passcode_${item.id}'),
                        onCopy: () => onCopyTap('Passcode', item.passcode!),
                      ),
                  ],
                ),
              ),
            ],
            if (showJoinControls) ...[
              const SizedBox(height: AppSpacing.md),
              SizedBox(
                width: double.infinity,
                height: AppSpacing.minTouchTarget,
                child: ElevatedButton.icon(
                  key: Key('join_zoom_btn_${item.id}'),
                  onPressed: item.canJoin && item.zoomUrl != null ? onJoinTap : null,
                  icon: const Icon(Icons.videocam_rounded, size: 20),
                  label: const Text('Gabung Zoom'),
                ),
              ),
              if (!item.canJoin) ...[
                const SizedBox(height: 6),
                Text(
                  item.disabledReason ?? 'Dibuka 15 menit sebelum mulai',
                  style: textTheme.bodySmall?.copyWith(
                    color: AppColors.textSecondary,
                  ),
                ),
              ],
            ],
          ],
        ),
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
                const SizedBox(height: 2),
                Text(
                  value,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                    color: AppColors.textPrimary,
                  ),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(width: AppSpacing.sm),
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
              padding: const EdgeInsets.symmetric(horizontal: 12),
            ),
            onPressed: onCopy,
            icon: const Icon(Icons.copy_rounded, size: 16),
            label: const Text('Salin'),
          ),
        ),
      ],
    );
  }
}

class _LiveClassProgramChip extends StatelessWidget {
  const _LiveClassProgramChip({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: selected ? AppColors.primary500 : AppColors.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppSpacing.radiusPill),
        side: BorderSide(
          color: selected ? AppColors.primary500 : AppColors.borderSubtle,
        ),
      ),
      child: InkWell(
        borderRadius: BorderRadius.circular(AppSpacing.radiusPill),
        onTap: onTap,
        child: Container(
          constraints: const BoxConstraints(
            minHeight: AppSpacing.minTouchTarget,
            minWidth: AppSpacing.minTouchTarget,
          ),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
          alignment: Alignment.center,
          child: Text(
            label,
            style: TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w600,
              color: selected ? Colors.white : AppColors.textPrimary,
            ),
          ),
        ),
      ),
    );
  }
}
