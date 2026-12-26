import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

abstract class PdfDownloadSaver {
  /// Menyimpan berkas PDF ke folder Downloads perangkat dan mengembalikan path ramah-pengguna.
  Future<String> savePdf({
    required String fileName,
    required Uint8List bytes,
  });
}

/// Menyimpan PDF ke folder Downloads/Edunexa melalui Android MediaStore (Android 10+ / API 29+).
class AndroidMediaStorePdfSaver implements PdfDownloadSaver {
  const AndroidMediaStorePdfSaver();

  static const MethodChannel _channel =
      MethodChannel('id.edunexa.edunexa_mobile/media_store');

  @override
  Future<String> savePdf({
    required String fileName,
    required Uint8List bytes,
  }) async {
    try {
      final savedPath = await _channel.invokeMethod<String>(
        'savePdfToDownloads',
        <String, dynamic>{
          'fileName': fileName,
          'bytes': bytes,
        },
      );
      return savedPath ?? 'Download/Edunexa/$fileName';
    } on PlatformException catch (e) {
      throw Exception(e.message ?? 'Gagal menyimpan file PDF ke perangkat.');
    }
  }
}

final pdfDownloadSaverProvider = Provider<PdfDownloadSaver>((ref) {
  return const AndroidMediaStorePdfSaver();
});
