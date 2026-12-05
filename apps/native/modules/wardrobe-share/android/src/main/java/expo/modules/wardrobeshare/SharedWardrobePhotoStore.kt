package expo.modules.wardrobeshare

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.media.ExifInterface
import android.util.Base64
import java.io.ByteArrayOutputStream
import kotlin.math.roundToInt
import android.net.Uri
import java.io.File
import java.io.IOException
import java.util.UUID

/** 외부 앱의 URI 허가가 사라지기 전에 이미지 파일을 앱 내부에 복사한다. noBackupFilesDir에 보관하고 전달 완료 ID만 삭제한다. */
internal object SharedWardrobePhotoStore {
  const val MAX_BATCH = 20
  private const val MAX_PENDING = 40
  private const val MAX_BYTES = 10L * 1024 * 1024
  private const val MAX_TOTAL_BYTES = 100L * 1024 * 1024
  private const val THUMBNAIL_MAX_PIXELS = 256
  private const val MAX_THUMBNAIL_BYTES = 128 * 1024
  private val importsLock = Any()
  private val mimeTypes = mapOf("jpg" to "image/jpeg", "png" to "image/png", "webp" to "image/webp")

  private fun directory(context: Context): File =
    File(context.noBackupFilesDir, "PendingWardrobePhotos").apply {
      if (!isDirectory && !mkdirs() && !isDirectory) throw IOException("Cannot create share queue")
    }

  private fun isId(id: String): Boolean = try {
    UUID.fromString(id).toString() == id
  } catch (_: IllegalArgumentException) {
    false
  }

  private fun pending(directory: File): List<File> =
    directory.listFiles()?.filter {
      it.isFile && isId(it.nameWithoutExtension) && mimeTypes.containsKey(it.extension) &&
        it.length() in 1..MAX_BYTES
    }?.sortedWith(compareBy<File> { it.lastModified() }.thenBy { it.name }) ?: emptyList()

  /** Content URI만 읽으며 크기 제한과 실제 디코더의 파일 형식·치수 확인을 거친 뒤 한 번에 큐에 게시한다. */
  fun enqueue(context: Context, uri: Uri): Unit = synchronized(importsLock) {
    if (uri.scheme != "content") throw IOException("Unsupported URI")
    val directory = directory(context)
    // 외부 공급자의 스트림을 읽는 동안 JS 목록 조회는 기다리지 않도록 별도 잠금만 사용한다.
    // 이전 수신기가 완료 전 강제 종료되며 남긴 임시 파일은 여기에서 정리한다.
    directory.listFiles()?.filter { it.name.startsWith(".") && it.extension == "partial" }?.forEach { it.delete() }
    val remainingBytes = synchronized(this) {
      val existing = pending(directory)
      if (existing.size >= MAX_PENDING) throw IOException("Queue full")
      minOf(MAX_BYTES, MAX_TOTAL_BYTES - existing.sumOf { it.length() })
    }
    if (remainingBytes <= 0) throw IOException("Queue full")

    val id = UUID.randomUUID().toString()
    val staging = File(directory, ".$id.partial")
    try {
      context.contentResolver.openInputStream(uri)?.use { input ->
        staging.outputStream().use { output ->
          val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
          var written = 0L
          while (true) {
            val length = input.read(buffer)
            if (length == -1) break
            if (length == 0) continue
            written += length
            if (written > remainingBytes) throw IOException("Image too large")
            output.write(buffer, 0, length)
          }
          if (written == 0L) throw IOException("Empty image")
        }
      } ?: throw IOException("Cannot open shared image")

      val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      BitmapFactory.decodeFile(staging.absolutePath, options)
      val width = options.outWidth
      val height = options.outHeight
      if (width <= 0 || height <= 0 || width > 16384 || height > 16384 || width.toLong() * height > 50_000_000L) {
        throw IOException("Unsupported image dimensions")
      }
      val extension = mimeTypes.entries.firstOrNull { it.value == options.outMimeType }?.key
        ?: throw IOException("Unsupported image")
      synchronized(this) {
        if (!staging.renameTo(File(directory, "$id.$extension"))) throw IOException("Cannot publish image")
        Unit
      }
    } finally {
      staging.delete()
    }
  }

  /** 앱이 아직 받지 않은 사진의 읽기 전용 메타데이터를 반환한다. */
  @Synchronized
  fun list(context: Context): List<Map<String, String>> =
    pending(directory(context)).map {
      mapOf("id" to it.nameWithoutExtension, "uri" to Uri.fromFile(it).toString(),
        "mimeType" to mimeTypes.getValue(it.extension), "fileName" to "shared-${it.name}")
    }

  /** 저장소 ID만 받아 축소 디코딩 후 최대 256px JPEG를 반환한다. 원본과 대기 상태는 변경하지 않는다. */
  @Synchronized
  fun thumbnail(context: Context, id: String): String? {
    if (!isId(id)) return null
    val file = pending(directory(context)).firstOrNull { it.nameWithoutExtension == id } ?: return null
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(file.absolutePath, bounds)
    if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null
    val longest = maxOf(bounds.outWidth, bounds.outHeight)
    var sampleSize = 1
    while (longest / (sampleSize * 2) >= THUMBNAIL_MAX_PIXELS) sampleSize *= 2
    val sampled = BitmapFactory.decodeFile(file.absolutePath, BitmapFactory.Options().apply {
      inSampleSize = sampleSize
      inPreferredConfig = Bitmap.Config.ARGB_8888
    }) ?: return null

    var scaled: Bitmap? = null
    var oriented: Bitmap? = null
    var flattened: Bitmap? = null
    return try {
      val scale = minOf(1f, THUMBNAIL_MAX_PIXELS.toFloat() / maxOf(sampled.width, sampled.height))
      scaled = Bitmap.createScaledBitmap(sampled, maxOf(1, (sampled.width * scale).roundToInt()),
        maxOf(1, (sampled.height * scale).roundToInt()), true)
      val orientation = try {
        ExifInterface(file.absolutePath).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
      } catch (_: Exception) {
        ExifInterface.ORIENTATION_NORMAL
      }
      val matrix = Matrix().apply {
        when (orientation) {
          ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> setScale(-1f, 1f)
          ExifInterface.ORIENTATION_ROTATE_180 -> setRotate(180f)
          ExifInterface.ORIENTATION_FLIP_VERTICAL -> setScale(1f, -1f)
          ExifInterface.ORIENTATION_TRANSPOSE -> { setRotate(90f); postScale(-1f, 1f) }
          ExifInterface.ORIENTATION_ROTATE_90 -> setRotate(90f)
          ExifInterface.ORIENTATION_TRANSVERSE -> { setRotate(-90f); postScale(-1f, 1f) }
          ExifInterface.ORIENTATION_ROTATE_270 -> setRotate(-90f)
          else -> Unit
        }
      }
      val resized = requireNotNull(scaled)
      oriented = Bitmap.createBitmap(resized, 0, 0, resized.width, resized.height, matrix, true)
      val rotated = requireNotNull(oriented)
      flattened = Bitmap.createBitmap(rotated.width, rotated.height, Bitmap.Config.ARGB_8888)
      val preview = requireNotNull(flattened)
      Canvas(preview).apply {
        drawColor(Color.WHITE)
        drawBitmap(rotated, 0f, 0f, null)
      }
      val stream = ByteArrayOutputStream()
      if (!preview.compress(Bitmap.CompressFormat.JPEG, 80, stream) || stream.size() !in 1..MAX_THUMBNAIL_BYTES) return null
      "data:image/jpeg;base64," + Base64.encodeToString(stream.toByteArray(), Base64.NO_WRAP)
    } finally {
      // createScaledBitmap/createBitmap은 기존 객체를 반환할 수 있으므로 중복으로 해제하지 않는다.
      setOf(sampled, scaled, oriented, flattened).filterNotNull().forEach { it.recycle() }
    }
  }

  /** UUID가 일치하는 큐 파일만 삭제한다. 전달 완료를 다시 받아도 없는 파일은 무시한다. */
  @Synchronized
  fun acknowledge(context: Context, ids: List<String>) {
    val requested = ids.filter(::isId).toSet()
    for (photo in pending(directory(context))) {
      if (photo.nameWithoutExtension in requested && !photo.delete() && photo.exists()) {
        throw IOException("Cannot acknowledge shared photo")
      }
    }
  }
}
