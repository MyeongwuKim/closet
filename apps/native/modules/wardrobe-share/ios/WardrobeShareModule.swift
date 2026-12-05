import ExpoModulesCore
import Foundation

/// 외부 앱에서 공유한 사진 목록·축소 미리보기와 전달 완료 삭제만 JS에 공개한다. 공유 원본의 URL을 직접 요청하거나 업로드하지 않는다.
public final class WardrobeShareModule: Module {
  private let queue = DispatchQueue(label: "closet.wardrobe-share", qos: .userInitiated)

  public func definition() -> ModuleDefinition {
    Name("WardrobeShare")

    AsyncFunction("listSharedWardrobePhotos") {
      try SharedWardrobePhotoStore.list()
    }.runOnQueue(queue)

    AsyncFunction("getSharedWardrobePhotoThumbnail") { (id: String) in
      try SharedWardrobePhotoStore.thumbnail(id)
    }.runOnQueue(queue)

    AsyncFunction("acknowledgeSharedWardrobePhotos") { (ids: [String]) in
      try SharedWardrobePhotoStore.acknowledge(ids)
    }.runOnQueue(queue)
  }
}
