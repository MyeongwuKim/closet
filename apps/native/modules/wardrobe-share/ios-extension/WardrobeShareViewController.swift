import Foundation
#if canImport(UIKit)
import UIKit
import UniformTypeIdentifiers
#endif

#if canImport(UIKit)
/// 공유 메뉴에서 선택된 사진을 App Group에 수집하고 성공한 수만 안내한다. 호스트 앱을 임의 실행하거나 분석·등록 요청을 보내지 않는다.
final class WardrobeShareViewController: UIViewController {
  private let message = UILabel()
  private let activity = UIActivityIndicatorView(style: .large)
  private let close = UIButton(type: .system)
  private var started = false

  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = .systemBackground
    let title = UILabel()
    title.text = "옷 사진 가져오기"
    title.font = .preferredFont(forTextStyle: .title2)
    title.adjustsFontForContentSizeCategory = true
    title.textAlignment = .center
    message.text = "공유한 사진을 웨어룸에 담고 있어요."
    message.numberOfLines = 0
    message.textAlignment = .center
    message.font = .preferredFont(forTextStyle: .body)
    message.adjustsFontForContentSizeCategory = true
    activity.startAnimating()
    close.setTitle("완료", for: .normal)
    close.titleLabel?.font = .preferredFont(forTextStyle: .headline)
    close.isEnabled = false
    close.addTarget(self, action: #selector(finish), for: .touchUpInside)
    let stack = UIStackView(arrangedSubviews: [title, activity, message, close])
    stack.axis = .vertical
    stack.spacing = 20
    stack.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(stack)
    NSLayoutConstraint.activate([
      stack.centerYAnchor.constraint(equalTo: view.safeAreaLayoutGuide.centerYAnchor),
      stack.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor, constant: 24),
      stack.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor, constant: -24),
      close.heightAnchor.constraint(greaterThanOrEqualToConstant: 44),
    ])
  }

  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    guard !started else { return }
    started = true
    let providers = (extensionContext?.inputItems as? [NSExtensionItem] ?? [])
      .flatMap { $0.attachments ?? [] }
    let photos = providers.filter { $0.hasItemConformingToTypeIdentifier(UTType.image.identifier) }
    let webProvider = providers.first { $0.hasItemConformingToTypeIdentifier(UTType.url.identifier) }
    importPhotos(Array(photos.prefix(SharedWardrobePhotoStore.maxBatch)), index: 0, success: 0,
                 skipped: max(0, photos.count - SharedWardrobePhotoStore.maxBatch), webProvider: webProvider)
  }

  /// 제공자가 임시 파일을 연 콜백 안에서 복사와 검증을 끝낸다. 여러 사진은 한 장씩 처리해 확장 메모리 사용을 제한한다.
  private func importPhotos(_ providers: [NSItemProvider], index: Int, success: Int, skipped: Int, webProvider: NSItemProvider?) {
    guard index < providers.count else {
      // Safari가 이미지와 링크를 함께 전달할 수 있다. 사진을 하나라도 담았다면 링크를 다시 받지 않는다.
      if success == 0, let webProvider {
        importWebImage(webProvider)
      } else {
        showResult(success: success, skipped: skipped)
      }
      return
    }
    let provider = providers[index]
    let typeIdentifier = provider.registeredTypeIdentifiers.first {
      UTType($0)?.conforms(to: .image) == true && $0 != UTType.image.identifier
    } ?? UTType.image.identifier
    provider.loadFileRepresentation(forTypeIdentifier: typeIdentifier) { [weak self] location, _ in
      guard let self else { return }
      var imported = false
      if let location {
        do {
          try SharedWardrobePhotoStore.enqueue(location)
          imported = true
        } catch { /* 원본은 건드리지 않고 다음 사진을 시도한다. */ }
      }
      self.importPhotos(providers, index: index + 1, success: success + (imported ? 1 : 0), skipped: skipped + (imported ? 0 : 1), webProvider: webProvider)
    }
  }

  /// 실제 로컬 사진이 없는 공유에서만 URL을 읽는다. 페이지 HTML이나 인증이 필요한 주소는 수집하지 않는다.
  private func importWebImage(_ provider: NSItemProvider) {
    provider.loadItem(forTypeIdentifier: UTType.url.identifier, options: nil) { [weak self] item, _ in
      guard let self else { return }
      let url = (item as? URL) ?? (item as? String).flatMap(URL.init(string:))
      guard let url, SharedWebImageDownload.supports(url) else {
        self.showResult(success: 0, skipped: 0, webLink: true)
        return
      }
      SharedWebImageDownload.start(url: url, maxBytes: SharedWardrobePhotoStore.maxBytes) { [weak self] file in
        guard let self else { return }
        var imported = false
        if let file {
          do {
            try SharedWardrobePhotoStore.enqueue(file)
            imported = true
          } catch { /* 파일의 실제 이미지 형식·크기·보관 한도는 기존 저장소에서 확인한다. */ }
        }
        self.showResult(success: imported ? 1 : 0, skipped: 0, webLink: true)
      }
    }
  }

  private func showResult(success: Int, skipped: Int, webLink: Bool = false) {
    DispatchQueue.main.async {
      self.activity.stopAnimating()
      self.message.text = success > 0
        ? "\(success)장의 사진을 담았어요.\n웨어룸을 열면 확인할 수 있어요." + (skipped > 0 ? "\n\(skipped)장은 형식, 크기 또는 대기 공간 문제로 가져오지 못했어요." : "")
        : webLink ? "이미지 링크를 가져오지 못했어요.\n사진 자체를 공유하거나 화면을 캡처해 공유해주세요."
        : "가져올 수 있는 사진이 없어요.\n사진 형식·크기와 보관 대기 공간을 확인해주세요."
      self.close.isEnabled = true
    }
  }

  @objc private func finish() {
    extensionContext?.completeRequest(returningItems: nil, completionHandler: nil)
  }
}

#endif

/// 사용자가 공유한 HTTPS 이미지 주소만 기기에서 조회한다. 서버·브라우저 쿠키·인증 정보를 사용하지 않고
/// 응답 크기와 형식을 확인하며 임시 파일을 작성한 뒤 콜백이 끝나면 정리한다.
final class SharedWebImageDownload: NSObject, URLSessionDataDelegate, @unchecked Sendable {
  private let maxBytes: Int
  private let completion: (URL?) -> Void
  private let file: URL
  private let writer: FileHandle
  private var received = 0
  private var redirects = 0
  private var acceptedResponse = false
  private var failed = false

  private init(file: URL, writer: FileHandle, maxBytes: Int, completion: @escaping (URL?) -> Void) {
    self.file = file
    self.writer = writer
    self.maxBytes = maxBytes
    self.completion = completion
  }

  /// 공유한 주소와 리디렉션 모두 인증 없는 HTTPS 웹 호스트로 제한한다.
  static func supports(_ url: URL) -> Bool {
    guard url.scheme?.lowercased() == "https",
          url.user == nil, url.password == nil,
          url.port == nil || url.port == 443,
          let host = url.host?.lowercased(),
          host.contains("."), !host.hasSuffix(".local"), !host.hasSuffix(".localhost"),
          !host.hasSuffix(".internal"), !host.hasSuffix(".home.arpa"),
          host.range(of: "^[a-z0-9-]+(\\.[a-z0-9-]+)+$", options: .regularExpression) != nil,
          host.range(of: "[a-z]", options: .regularExpression) != nil,
          let suffix = host.split(separator: ".").last, suffix.contains(where: { $0.isLetter }) else { return false }
    return true
  }

  /// 이미지 MIME과 선언된 응답 길이를 확인한다. 길이를 알 수 없어도 수신 중 상한을 적용한다.
  static func accepts(_ response: URLResponse, maxBytes: Int) -> Bool {
    guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode),
          let url = http.url, supports(url),
          let mime = http.mimeType?.lowercased(),
          ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/heic", "image/heif"].contains(mime) else { return false }
    return http.expectedContentLength < 0 || (http.expectedContentLength > 0 && http.expectedContentLength <= Int64(maxBytes))
  }

  static func start(url: URL, maxBytes: Int, configuration: URLSessionConfiguration = .ephemeral, completion: @escaping (URL?) -> Void) {
    guard supports(url) else { completion(nil); return }
    let file = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    guard FileManager.default.createFile(atPath: file.path, contents: nil),
          let writer = try? FileHandle(forWritingTo: file) else {
      try? FileManager.default.removeItem(at: file)
      completion(nil)
      return
    }
    let delegate = SharedWebImageDownload(file: file, writer: writer, maxBytes: maxBytes, completion: completion)
    configuration.httpShouldSetCookies = false
    configuration.httpCookieStorage = nil
    configuration.urlCredentialStorage = nil
    configuration.urlCache = nil
    configuration.requestCachePolicy = .reloadIgnoringLocalCacheData
    configuration.timeoutIntervalForRequest = 10
    configuration.timeoutIntervalForResource = 20
    let queue = OperationQueue()
    queue.maxConcurrentOperationCount = 1
    let session = URLSession(configuration: configuration, delegate: delegate, delegateQueue: queue)
    var request = URLRequest(url: url)
    request.setValue("image/*", forHTTPHeaderField: "Accept")
    session.dataTask(with: request).resume()
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, didReceive challenge: URLAuthenticationChallenge,
                  completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void) {
    // 일반 TLS 인증서 검증은 시스템에 맡기되 원격 인증·클라이언트 인증서 요청은 거절한다.
    if challenge.protectionSpace.authenticationMethod == NSURLAuthenticationMethodServerTrust {
      completionHandler(.performDefaultHandling, nil)
    } else {
      failed = true
      completionHandler(.cancelAuthenticationChallenge, nil)
    }
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                  newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
    guard redirects < 3, let url = request.url, Self.supports(url) else {
      failed = true
      completionHandler(nil)
      return
    }
    redirects += 1
    var next = URLRequest(url: url)
    next.setValue("image/*", forHTTPHeaderField: "Accept")
    completionHandler(next)
  }

  func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive response: URLResponse,
                  completionHandler: @escaping (URLSession.ResponseDisposition) -> Void) {
    acceptedResponse = Self.accepts(response, maxBytes: maxBytes)
    completionHandler(acceptedResponse ? .allow : .cancel)
  }

  func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
    guard acceptedResponse, !failed, data.count <= maxBytes - received else {
      failed = true
      dataTask.cancel()
      return
    }
    do {
      try writer.write(contentsOf: data)
      received += data.count
    } catch {
      failed = true
      dataTask.cancel()
    }
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
    defer {
      try? FileManager.default.removeItem(at: file)
      session.finishTasksAndInvalidate()
    }
    do { try writer.close() } catch { failed = true }
    completion(error == nil && acceptedResponse && !failed && received > 0 ? file : nil)
  }
}
