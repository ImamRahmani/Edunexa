import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../app/router.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/widgets/error_state.dart';
import '../../../core/widgets/skeleton_card.dart';
import '../../../core/widgets/soft_surface.dart';
import '../data/auth_repository.dart';
import '../domain/auth_models.dart';
import 'auth_controller.dart';

/// MOB-02 — Registrasi Mandiri Murid (FR-001, FR-002, AC-001, AC-002).
class RegisterScreen extends ConsumerStatefulWidget {
  const RegisterScreen({
    super.key,
    this.initialEmail,
  });

  final String? initialEmail;

  @override
  ConsumerState<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends ConsumerState<RegisterScreen> {
  final _formKey = GlobalKey<FormState>();
  final _fullNameController = TextEditingController();
  late final TextEditingController _emailController;
  final _phoneController = TextEditingController();
  final _passwordController = TextEditingController();

  final _fullNameFocus = FocusNode();
  final _emailFocus = FocusNode();
  final _phoneFocus = FocusNode();
  final _passwordFocus = FocusNode();

  List<ProgramItem> _programs = const [];
  bool _loadingPrograms = true;
  String? _programsError;
  String? _selectedProgramId;

  bool _obscurePassword = true;
  bool _submitting = false;
  String? _formError;
  Map<String, String> _fieldErrors = const {};

  @override
  void initState() {
    super.initState();
    _emailController = TextEditingController(text: widget.initialEmail ?? '');
    _fullNameFocus.addListener(() => _onBlurValidate('fullName', _fullNameController.text));
    _emailFocus.addListener(() => _onBlurValidate('email', _emailController.text));
    _phoneFocus.addListener(() => _onBlurValidate('phone', _phoneController.text));
    _passwordFocus.addListener(() => _onBlurValidate('password', _passwordController.text));
    _loadPrograms();
  }

  @override
  void dispose() {
    _fullNameController.dispose();
    _emailController.dispose();
    _phoneController.dispose();
    _passwordController.dispose();
    _fullNameFocus.dispose();
    _emailFocus.dispose();
    _phoneFocus.dispose();
    _passwordFocus.dispose();
    super.dispose();
  }

  Future<void> _loadPrograms() async {
    setState(() {
      _loadingPrograms = true;
      _programsError = null;
    });
    try {
      final items = await ref.read(authRepositoryProvider).getPublicPrograms();
      if (!mounted) return;
      setState(() {
        _programs = items;
        _loadingPrograms = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _programsError = e.message;
        _loadingPrograms = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _programsError = 'Gagal memuat daftar Program. Periksa koneksi internet Anda.';
        _loadingPrograms = false;
      });
    }
  }

  void _onBlurValidate(String field, String value) {
    final isFocused = switch (field) {
      'fullName' => _fullNameFocus.hasFocus,
      'email' => _emailFocus.hasFocus,
      'phone' => _phoneFocus.hasFocus,
      'password' => _passwordFocus.hasFocus,
      _ => true,
    };
    if (isFocused || value.trim().isEmpty) return;

    final error = _validateSingleField(field, value);
    setState(() {
      final next = Map<String, String>.from(_fieldErrors);
      if (error != null) {
        next[field] = error;
      } else {
        next.remove(field);
      }
      _fieldErrors = next;
    });
  }

  String? _validateSingleField(String field, String raw) {
    final trimmed = raw.trim();
    switch (field) {
      case 'fullName':
        if (trimmed.isEmpty) return 'Nama lengkap wajib diisi.';
        if (trimmed.length < 2) return 'Nama lengkap minimal terdiri dari 2 karakter.';
        return null;
      case 'email':
        if (trimmed.isEmpty) return 'Alamat email wajib diisi.';
        if (!RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(trimmed)) {
          return 'Format alamat email tidak valid.';
        }
        return null;
      case 'phone':
        if (trimmed.isEmpty) return 'Nomor HP/WhatsApp wajib diisi.';
        if (!RegExp(r'^\d{10,15}$').hasMatch(trimmed)) {
          return 'Nomor HP/WhatsApp harus terdiri dari 10 sampai 15 digit angka.';
        }
        return null;
      case 'password':
        if (raw.isEmpty) return 'Kata sandi wajib diisi.';
        if (raw.length < 8) return 'Kata sandi minimal terdiri dari 8 karakter.';
        return null;
      default:
        return null;
    }
  }

  Future<void> _submit() async {
    setState(() {
      _formError = null;
      _fieldErrors = const {};
    });

    final clientErrors = <String, String>{};
    for (final entry in {
      'fullName': _fullNameController.text,
      'email': _emailController.text,
      'phone': _phoneController.text,
      'password': _passwordController.text,
    }.entries) {
      final err = _validateSingleField(entry.key, entry.value);
      if (err != null) clientErrors[entry.key] = err;
    }

    if (_selectedProgramId == null || _selectedProgramId!.isEmpty) {
      clientErrors['requestedProgramId'] = 'Program yang diminati wajib dipilih.';
    }

    if (clientErrors.isNotEmpty) {
      setState(() => _fieldErrors = clientErrors);
      return;
    }

    setState(() => _submitting = true);
    try {
      await ref.read(authControllerProvider.notifier).register(
            fullName: _fullNameController.text.trim(),
            email: _emailController.text.trim(),
            phone: _phoneController.text.trim(),
            password: _passwordController.text,
            requestedProgramId: _selectedProgramId!,
          );
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _formError = e.message;
        _fieldErrors = e.fieldErrors;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _formError = 'Gagal mengirim pendaftaran. Periksa koneksi internet Anda lalu coba lagi.';
      });
    } finally {
      if (mounted) {
        setState(() => _submitting = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;

    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: AppBar(
        title: const Text('Daftar Akun'),
        leading: IconButton(
          tooltip: 'Kembali ke Masuk',
          icon: const Icon(Icons.arrow_back_rounded),
          onPressed: _submitting ? null : () => context.go(AppRoutes.login),
        ),
      ),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(AppSpacing.md, 8, AppSpacing.md, 24),
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 460),
              child: FadeSlideEntrance(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      'Buat Akun Edunexa Home',
                      style: textTheme.headlineMedium,
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Diverifikasi Admin sebelum aktif.',
                      style: textTheme.bodyMedium,
                    ),
                    const SizedBox(height: 18),

                    if (_loadingPrograms)
                      const SkeletonCard(lines: 4)
                    else if (_programsError != null)
                      ErrorState(
                        title: 'Gagal memuat daftar Program',
                        message: _programsError!,
                        onRetry: _loadPrograms,
                      )
                    else ...[
                      if (_formError != null) ...[
                        Semantics(
                          liveRegion: true,
                          child: Container(
                            padding: const EdgeInsets.all(14),
                            decoration: BoxDecoration(
                              color: AppColors.dangerBg,
                              borderRadius: BorderRadius.circular(AppSpacing.radiusControl),
                            ),
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                const ExcludeSemantics(
                                  child: Icon(
                                    Icons.error_outline_rounded,
                                    size: 20,
                                    color: AppColors.dangerIcon,
                                  ),
                                ),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: Text(
                                    _formError!,
                                    style: const TextStyle(
                                      fontSize: 13,
                                      fontWeight: FontWeight.w600,
                                      color: AppColors.dangerText,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                        const SizedBox(height: AppSpacing.md),
                      ],

                      SoftCard(
                        padding: const EdgeInsets.all(20),
                        child: Form(
                          key: _formKey,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              TextFormField(
                                controller: _fullNameController,
                                focusNode: _fullNameFocus,
                                enabled: !_submitting,
                                textCapitalization: TextCapitalization.words,
                                textInputAction: TextInputAction.next,
                                autofillHints: const [AutofillHints.name],
                                decoration: InputDecoration(
                                  labelText: 'Nama Lengkap',
                                  hintText: 'Masukkan nama lengkap',
                                  prefixIcon: const ExcludeSemantics(
                                    child: Icon(Icons.person_outline_rounded),
                                  ),
                                  errorText: _fieldErrors['fullName'],
                                ),
                              ),
                              const SizedBox(height: 14),

                              TextFormField(
                                controller: _emailController,
                                focusNode: _emailFocus,
                                enabled: !_submitting,
                                keyboardType: TextInputType.emailAddress,
                                textInputAction: TextInputAction.next,
                                autofillHints: const [AutofillHints.email],
                                decoration: InputDecoration(
                                  labelText: 'Alamat Email',
                                  hintText: 'nama@email.com',
                                  prefixIcon: const ExcludeSemantics(
                                    child: Icon(Icons.mail_outline_rounded),
                                  ),
                                  errorText: _fieldErrors['email'],
                                ),
                              ),
                              const SizedBox(height: 14),

                              TextFormField(
                                controller: _phoneController,
                                focusNode: _phoneFocus,
                                enabled: !_submitting,
                                keyboardType: TextInputType.phone,
                                textInputAction: TextInputAction.next,
                                inputFormatters: [
                                  FilteringTextInputFormatter.digitsOnly,
                                  LengthLimitingTextInputFormatter(15),
                                ],
                                autofillHints: const [AutofillHints.telephoneNumber],
                                decoration: InputDecoration(
                                  labelText: 'Nomor HP / WhatsApp',
                                  hintText: '081234567890',
                                  prefixIcon: const ExcludeSemantics(
                                    child: Icon(Icons.phone_android_rounded),
                                  ),
                                  errorText: _fieldErrors['phone'],
                                ),
                              ),
                              const SizedBox(height: 14),

                              TextFormField(
                                controller: _passwordController,
                                focusNode: _passwordFocus,
                                enabled: !_submitting,
                                obscureText: _obscurePassword,
                                textInputAction: TextInputAction.next,
                                autofillHints: const [AutofillHints.newPassword],
                                onChanged: (_) => setState(() {}),
                                decoration: InputDecoration(
                                  labelText: 'Kata Sandi',
                                  hintText: 'Minimal 8 karakter',
                                  helperText: _passwordController.text.isEmpty
                                      ? null
                                      : '${_passwordController.text.length}/8 karakter',
                                  prefixIcon: const ExcludeSemantics(
                                    child: Icon(Icons.lock_outline_rounded),
                                  ),
                                  errorText: _fieldErrors['password'],
                                  suffixIcon: IconButton(
                                    constraints: const BoxConstraints(
                                      minWidth: AppSpacing.minTouchTarget,
                                      minHeight: AppSpacing.minTouchTarget,
                                    ),
                                    tooltip: _obscurePassword
                                        ? 'Tampilkan kata sandi'
                                        : 'Sembunyikan kata sandi',
                                    icon: Icon(
                                      _obscurePassword
                                          ? Icons.visibility_outlined
                                          : Icons.visibility_off_outlined,
                                    ),
                                    onPressed: () {
                                      setState(() => _obscurePassword = !_obscurePassword);
                                    },
                                  ),
                                ),
                              ),
                              const SizedBox(height: 14),

                              DropdownButtonFormField<String>(
                                value: _selectedProgramId,
                                isExpanded: true,
                                decoration: InputDecoration(
                                  labelText: 'Program yang Diminati',
                                  prefixIcon: const ExcludeSemantics(
                                    child: Icon(Icons.layers_outlined),
                                  ),
                                  errorText: _fieldErrors['requestedProgramId'],
                                ),
                                hint: const Text('Pilih Program'),
                                items: _programs
                                    .map(
                                      (program) => DropdownMenuItem<String>(
                                        value: program.id,
                                        child: Text(
                                          program.name,
                                          overflow: TextOverflow.ellipsis,
                                        ),
                                      ),
                                    )
                                    .toList(),
                                onChanged: _submitting
                                    ? null
                                    : (value) {
                                        setState(() {
                                          _selectedProgramId = value;
                                          final next = Map<String, String>.from(_fieldErrors);
                                          next.remove('requestedProgramId');
                                          _fieldErrors = next;
                                        });
                                      },
                              ),
                              const SizedBox(height: 22),

                              DecoratedBox(
                                decoration: BoxDecoration(
                                  borderRadius: BorderRadius.circular(
                                    AppSpacing.radiusPill,
                                  ),
                                  boxShadow:
                                      _submitting ? null : AppColors.shadowPrimary,
                                ),
                                child: ElevatedButton(
                                  onPressed: _submitting ? null : _submit,
                                  child: _submitting
                                      ? const SizedBox(
                                          width: 20,
                                          height: 20,
                                          child: CircularProgressIndicator(
                                            strokeWidth: 2.2,
                                            color: Colors.white,
                                          ),
                                        )
                                      : const Text('Daftar'),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(height: AppSpacing.sm),

                      Center(
                        child: TextButton(
                          style: TextButton.styleFrom(
                            minimumSize: const Size(
                              AppSpacing.minTouchTarget,
                              AppSpacing.minTouchTarget,
                            ),
                          ),
                          onPressed: _submitting ? null : () => context.go(AppRoutes.login),
                          child: const Text('Sudah punya akun? Masuk'),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
