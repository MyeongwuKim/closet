import UIKit
import UniformTypeIdentifiers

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
      .filter { $0.hasItemConformingToTypeIdentifier(UTType.image.identifier) }
    importPhotos(Array(providers.prefix(SharedWardrobePhotoStore.maxBatch)), index: 0, success: 0, skipped: max(0, providers.count - SharedWardrobePhotoStore.maxBatch))
  }

  /// 제공자가 임시 파일을 연 콜백 안에서 복사와 검증을 끝낸다. 여러 사진은 한 장씩 처리해 확장 메모리 사용을 제한한다.
  private func importPhotos(_ providers: [NSItemProvider], index: Int, success: Int, skipped: Int) {
    guard index < providers.count else {
      DispatchQueue.main.async {
        self.activity.stopAnimating()
        self.message.text = success > 0
          ? "\(success)장의 사진을 담았어요.\n웨어룸을 열면 확인할 수 있어요." + (skipped > 0 ? "\n\(skipped)장은 형식, 크기 또는 대기 공간 문제로 가져오지 못했어요." : "")
          : "가져올 수 있는 사진이 없어요.\n사진 형식·크기와 보관 대기 공간을 확인해주세요."
        self.close.isEnabled = true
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
      self.importPhotos(providers, index: index + 1, success: success + (imported ? 1 : 0), skipped: skipped + (imported ? 0 : 1))
    }
  }

  @objc private func finish() {
    extensionContext?.completeRequest(returningItems: nil, completionHandler: nil)
  }
}
