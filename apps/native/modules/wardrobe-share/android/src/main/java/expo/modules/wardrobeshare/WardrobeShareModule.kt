package expo.modules.wardrobeshare

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** 앱 내부에 복사된 공유 사진 목록·축소 미리보기와 수신 확인 제거를 JS에 연결한다. */
class WardrobeShareModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("WardrobeShare")

    AsyncFunction("listSharedWardrobePhotos") {
      val context = requireNotNull(appContext.reactContext)
      SharedWardrobePhotoStore.list(context)
    }

    AsyncFunction("getSharedWardrobePhotoThumbnail") { id: String ->
      val context = requireNotNull(appContext.reactContext)
      SharedWardrobePhotoStore.thumbnail(context, id)
    }

    AsyncFunction("acknowledgeSharedWardrobePhotos") { ids: List<String> ->
      val context = requireNotNull(appContext.reactContext)
      SharedWardrobePhotoStore.acknowledge(context, ids)
    }
  }
}
