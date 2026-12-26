package id.edunexa.edunexa_mobile

import android.content.ContentValues
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    companion object {
        private const val MEDIA_STORE_CHANNEL = "id.edunexa.edunexa_mobile/media_store"
    }

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)

        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, MEDIA_STORE_CHANNEL)
            .setMethodCallHandler { call, result ->
                if (call.method == "savePdfToDownloads") {
                    val fileName = call.argument<String>("fileName") ?: "modul-edunexa.pdf"
                    val bytes = call.argument<ByteArray>("bytes")
                    if (bytes == null || bytes.isEmpty()) {
                        result.error("INVALID_ARGS", "Data berkas PDF kosong.", null)
                        return@setMethodCallHandler
                    }
                    try {
                        val savedLocation = savePdfViaMediaStore(fileName, bytes)
                        result.success(savedLocation)
                    } catch (e: Exception) {
                        result.error(
                            "MEDIA_STORE_ERROR",
                            e.message ?: "Gagal menyimpan berkas PDF ke perangkat.",
                            null
                        )
                    }
                } else {
                    result.notImplemented()
                }
            }
    }

    private fun savePdfViaMediaStore(rawFileName: String, bytes: ByteArray): String {
        val sanitized = rawFileName
            .replace(Regex("[^a-zA-Z0-9._\\-\\s]"), "_")
            .trim()
            .ifEmpty { "modul-edunexa.pdf" }
        val finalName = if (sanitized.lowercase().endsWith(".pdf")) sanitized else "$sanitized.pdf"

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val relativePath = "${Environment.DIRECTORY_DOWNLOADS}/Edunexa"
            val values = ContentValues().apply {
                put(MediaStore.MediaColumns.DISPLAY_NAME, finalName)
                put(MediaStore.MediaColumns.MIME_TYPE, "application/pdf")
                put(MediaStore.MediaColumns.RELATIVE_PATH, relativePath)
                put(MediaStore.MediaColumns.IS_PENDING, 1)
            }

            val resolver = applicationContext.contentResolver
            val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                ?: throw IllegalStateException("Tidak dapat membuat berkas pada MediaStore Downloads.")

            try {
                resolver.openOutputStream(uri)?.use { stream ->
                    stream.write(bytes)
                    stream.flush()
                } ?: throw IllegalStateException("Gagal membuka stream penulisan berkas.")

                values.clear()
                values.put(MediaStore.MediaColumns.IS_PENDING, 0)
                resolver.update(uri, values, null, null)
                return "$relativePath/$finalName"
            } catch (e: Exception) {
                resolver.delete(uri, null, null)
                throw e
            }
        }

        throw UnsupportedOperationException("Penyimpanan MediaStore membutuhkan Android 10 (API 29) ke atas.")
    }
}
