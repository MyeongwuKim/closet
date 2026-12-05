import Foundation
import ImageIO
import CoreGraphics
import UniformTypeIdentifiers
import Darwin

/// 앱과 공유 확장이 같은 App Group에서 이미지 파일만 보관한다. 확장이 원본 URL을 떠난 뒤에도 열 수 있고, 완료된 파일만 앱에 노출한다.
enum SharedWardrobePhotoStore {
  static let maxBatch = 20
  static let maxPending = 40
  static let maxBytes = 10 * 1024 * 1024
  static let maxTotalBytes = 100 * 1024 * 1024
  private static let thumbnailMaxPixelSize = 256
  private static let maxThumbnailBytes = 128 * 1024
  private static let maxSourceBytes = 30 * 1024 * 1024

  enum StoreError: Error {
    case missingContainer
    case unsupportedImage
    case fileTooLarge
    case queueFull
    case writeFailed
  }

  private static let mimeTypes = ["jpg": "image/jpeg", "png": "image/png", "webp": "image/webp"]

  /// 호스트 번들 식별자에 환경을 포함하므로 개발/운영의 공유 파일은 섞이지 않는다.
  private static func directory() throws -> URL {
    guard let bundleId = Bundle.main.bundleIdentifier else { throw StoreError.missingContainer }
    let suffix = ".wardrobe-share"
    let hostId = bundleId.hasSuffix(suffix) ? String(bundleId.dropLast(suffix.count)) : bundleId
    guard let container = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: "group.\(hostId).wardrobe-share") else {
      throw StoreError.missingContainer
    }
    var directory = container.appendingPathComponent("PendingWardrobePhotos", isDirectory: true)
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    try directory.setResourceValues(values)
    return directory
  }

  /// 두 프로세스가 동시에 보관량을 검사·변경하더라도 파일 수/크기 제한을 넘기지 않도록 직렬화한다.
  private static func withStore<T>(_ body: (URL) throws -> T) throws -> T {
    let directory = try directory()
    let lockPath = directory.appendingPathComponent(".store-lock").path
    let descriptor = open(lockPath, O_CREAT | O_RDWR, S_IRUSR | S_IWUSR)
    guard descriptor >= 0 else { throw StoreError.writeFailed }
    defer { close(descriptor) }
    guard flock(descriptor, LOCK_EX) == 0 else { throw StoreError.writeFailed }
    defer { flock(descriptor, LOCK_UN) }
    // 확장이 강제 종료되어 남은 임시 파일은 다음 호출에서 정리한다. 보관이 완료된 UUID 파일에는 영향을 주지 않는다.
    for file in try FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil)
      where file.lastPathComponent.hasPrefix(".") && file.pathExtension == "partial" {
      try? FileManager.default.removeItem(at: file)
    }
    return try body(directory)
  }

  private static func photos(in directory: URL) throws -> [(id: String, url: URL, size: Int)] {
    try FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: [.isRegularFileKey, .fileSizeKey, .creationDateKey], options: [.skipsHiddenFiles])
      .compactMap { url in
        let id = url.deletingPathExtension().lastPathComponent
        guard UUID(uuidString: id) != nil, mimeTypes[url.pathExtension] != nil,
              let resource = try? url.resourceValues(forKeys: [.isRegularFileKey, .fileSizeKey]),
              resource.isRegularFile == true, let size = resource.fileSize,
              size > 0, size <= maxBytes else { return nil }
        return (id, url, size)
      }
      .sorted {
        let left = (try? $0.url.resourceValues(forKeys: [.creationDateKey]).creationDate) ?? .distantPast
        let right = (try? $1.url.resourceValues(forKeys: [.creationDateKey]).creationDate) ?? .distantPast
        return left == right ? $0.id < $1.id : left < right
      }
  }

  /// NSItemProvider가 제공한 임시 파일을 실제 이미지 형식으로 확인한다. HEIC/HEIF는 해상도를 제한한 JPEG로 변환한다.
  static func enqueue(_ source: URL) throws {
    let attributes = try source.resourceValues(forKeys: [.isRegularFileKey, .fileSizeKey])
    guard attributes.isRegularFile == true, let size = attributes.fileSize, size > 0, size <= maxSourceBytes,
          let imageSource = CGImageSourceCreateWithURL(source as CFURL, [kCGImageSourceShouldCache: false] as CFDictionary),
          let identifier = CGImageSourceGetType(imageSource) as String? else {
      throw StoreError.unsupportedImage
    }
    let extensionName: String
    switch identifier {
    case "public.jpeg": extensionName = "jpg"
    case "public.png": extensionName = "png"
    case "org.webmproject.webp": extensionName = "webp"
    case "public.heic", "public.heif": extensionName = "jpg"
    default: throw StoreError.unsupportedImage
    }
    let needsConversion = identifier == "public.heic" || identifier == "public.heif"
    guard needsConversion || size <= maxBytes else { throw StoreError.fileTooLarge }
    guard CGImageSourceGetCount(imageSource) > 0,
          let properties = CGImageSourceCopyPropertiesAtIndex(imageSource, 0, nil) as? [CFString: Any],
          let width = properties[kCGImagePropertyPixelWidth] as? Int,
          let height = properties[kCGImagePropertyPixelHeight] as? Int,
          width > 0, height > 0, width <= 16384, height <= 16384,
          width * height <= 50_000_000 else { throw StoreError.unsupportedImage }

    try withStore { directory in
      let existing = try photos(in: directory)
      guard existing.count < maxPending else { throw StoreError.queueFull }
      let id = UUID().uuidString.lowercased()
      let destination = directory.appendingPathComponent("\(id).\(extensionName)")
      let staging = directory.appendingPathComponent(".\(id).partial")
      defer { try? FileManager.default.removeItem(at: staging) }
      if needsConversion {
        guard let thumbnail = CGImageSourceCreateThumbnailAtIndex(imageSource, 0, [
          kCGImageSourceCreateThumbnailFromImageAlways: true,
          kCGImageSourceCreateThumbnailWithTransform: true,
          kCGImageSourceThumbnailMaxPixelSize: 2048,
        ] as CFDictionary),
        let writer = CGImageDestinationCreateWithURL(staging as CFURL, UTType.jpeg.identifier as CFString, 1, nil) else {
          throw StoreError.unsupportedImage
        }
        CGImageDestinationAddImage(writer, thumbnail, [kCGImageDestinationLossyCompressionQuality: 0.9] as CFDictionary)
        guard CGImageDestinationFinalize(writer) else { throw StoreError.writeFailed }
      } else {
        try FileManager.default.copyItem(at: source, to: staging)
      }
      guard let storedSize = try staging.resourceValues(forKeys: [.fileSizeKey]).fileSize,
            storedSize > 0, storedSize <= maxBytes else { throw StoreError.fileTooLarge }
      guard existing.reduce(0, { $0 + $1.size }) + storedSize <= maxTotalBytes else { throw StoreError.queueFull }
      try FileManager.default.setAttributes([.protectionKey: FileProtectionType.complete], ofItemAtPath: staging.path)
      try FileManager.default.moveItem(at: staging, to: destination)
    }
  }

  /// 큐를 변경하지 않고 네이티브 앱이 분석 등록에 전달할 파일 ID·URI·MIME을 반환한다.
  static func list() throws -> [[String: String]] {
    try withStore { directory in
      try photos(in: directory).map {
        ["id": $0.id, "uri": $0.url.absoluteString, "mimeType": mimeTypes[$0.url.pathExtension]!,
         "fileName": "shared-\($0.url.lastPathComponent)"]
      }
    }
  }

  /// 공유 ID에 해당하는 파일을 ImageIO에서 최대 256px로 직접 샘플링한다. 미리보기는 디스크에 쓰거나 원본을 변경하지 않는다.
  static func thumbnail(_ id: String) throws -> String? {
    guard UUID(uuidString: id) != nil else { return nil }
    return try withStore { directory in
      guard let photo = try photos(in: directory).first(where: { $0.id == id }),
            let source = CGImageSourceCreateWithURL(photo.url as CFURL, [kCGImageSourceShouldCache: false] as CFDictionary),
            let reduced = CGImageSourceCreateThumbnailAtIndex(source, 0, [
              kCGImageSourceCreateThumbnailFromImageAlways: true,
              kCGImageSourceCreateThumbnailWithTransform: true,
              kCGImageSourceThumbnailMaxPixelSize: thumbnailMaxPixelSize,
              kCGImageSourceShouldCacheImmediately: true
            ] as CFDictionary),
            let canvas = CGContext(data: nil, width: reduced.width, height: reduced.height, bitsPerComponent: 8,
                                   bytesPerRow: reduced.width * 4, space: CGColorSpaceCreateDeviceRGB(),
                                   bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { return nil }

      // 투명 배경의 옷 사진도 검은 배경 대신 흰색으로 표시한다.
      let rect = CGRect(x: 0, y: 0, width: reduced.width, height: reduced.height)
      canvas.setFillColor(red: 1, green: 1, blue: 1, alpha: 1)
      canvas.fill(rect)
      canvas.draw(reduced, in: rect)
      guard let image = canvas.makeImage() else { return nil }
      let data = NSMutableData()
      guard let encoder = CGImageDestinationCreateWithData(data as CFMutableData, UTType.jpeg.identifier as CFString, 1, nil) else { return nil }
      CGImageDestinationAddImage(encoder, image, [kCGImageDestinationLossyCompressionQuality: 0.8] as CFDictionary)
      guard CGImageDestinationFinalize(encoder), data.length > 0, data.length <= maxThumbnailBytes else { return nil }
      return "data:image/jpeg;base64," + data.base64EncodedString()
    }
  }

  /// 앱에서 전달을 확인한 ID만 제거한다. 임의 경로를 받지 않으며 없는 ID는 무시한다.
  static func acknowledge(_ ids: [String]) throws {
    let requested = Set(ids.filter { UUID(uuidString: $0) != nil })
    try withStore { directory in
      for photo in try photos(in: directory) where requested.contains(photo.id) {
        try FileManager.default.removeItem(at: photo.url)
      }
    }
  }
}
