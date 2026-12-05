package expo.modules.wardrobeshare

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Process
import android.net.Uri
import android.os.Bundle
import android.view.Gravity
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast

/** SEND/SEND_MULTIPLE 공유 수신 전용 화면. 선택 URI를 복사한 뒤 결과를 안내하고 종료한다. 메인 앱은 사용자가 나중에 직접 열어 수집함을 확인한다. */
class WardrobeShareActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    val layout = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      val paddingPx = (24 * resources.displayMetrics.density).toInt()
      setPadding(paddingPx, paddingPx, paddingPx, paddingPx)
      addView(ProgressBar(this@WardrobeShareActivity))
      addView(TextView(this@WardrobeShareActivity).apply {
        text = "공유한 사진을 웨어룸에 담고 있어요."
        gravity = Gravity.CENTER
        setPadding(0, paddingPx, 0, 0)
        textSize = 16f
      })
    }
    setContentView(layout)
    val photos = sharedUris(intent)
    Thread {
      var imported = 0
      var skipped = (photos.size - SharedWardrobePhotoStore.MAX_BATCH).coerceAtLeast(0)
      for (photo in photos.take(SharedWardrobePhotoStore.MAX_BATCH)) {
        try {
          SharedWardrobePhotoStore.enqueue(applicationContext, photo)
          imported++
        } catch (_: Exception) {
          skipped++
        }
      }
      runOnUiThread {
        if (isFinishing || isDestroyed) return@runOnUiThread
        if (imported == 0) {
          AlertDialog.Builder(this)
            .setMessage("가져올 수 있는 사진이 없어요. 사진 형식·크기와 보관 대기 공간을 확인해주세요.")
            .setPositiveButton("확인") { _, _ -> finish() }
            .setOnCancelListener { finish() }
            .show()
        } else {
          val message = if (skipped > 0) {
            "${imported}장 담았어요. ${skipped}장은 가져오지 못했어요."
          } else {
            "${imported}장 담았어요. 웨어룸을 열면 확인할 수 있어요."
          }
          Toast.makeText(applicationContext, message, Toast.LENGTH_LONG).show()
          finish()
        }
      }
    }.start()
  }

  /** 메인 앱으로 외부 Intent나 원본 URI를 넘기지 않는다. 공유 형식과 ClipData/EXTRA_STREAM 중 제공된 URI만 읽는다. */
  @Suppress("DEPRECATION")
  private fun sharedUris(intent: Intent): List<Uri> {
    if (intent.action !in listOf(Intent.ACTION_SEND, Intent.ACTION_SEND_MULTIPLE) ||
      intent.type?.startsWith("image/") != true ||
      (intent.flags and Intent.FLAG_GRANT_READ_URI_PERMISSION) == 0) return emptyList()
    return try {
      val extra = if (intent.action == Intent.ACTION_SEND_MULTIPLE) {
        intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM).orEmpty()
      } else {
        listOfNotNull(intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM))
      }
      val clip = intent.clipData
      val all = extra + (0 until (clip?.itemCount ?: 0)).mapNotNull { clip?.getItemAt(it)?.uri }
      all.filter {
        it.scheme == "content" && it.authority != null &&
          packageManager.resolveContentProvider(it.authority!!, 0)?.packageName != packageName &&
          checkUriPermission(it, Process.myPid(), Process.myUid(), Intent.FLAG_GRANT_READ_URI_PERMISSION) == PackageManager.PERMISSION_GRANTED
      }.distinct()
    } catch (_: Exception) {
      emptyList()
    }
  }
}
