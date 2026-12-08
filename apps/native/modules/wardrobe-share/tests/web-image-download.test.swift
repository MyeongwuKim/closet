import Foundation

/// 네트워크 없이 URLSession의 실제 응답·스트리밍 콜백을 검사한다.
final class MockImageProtocol: URLProtocol, @unchecked Sendable {
  override class func canInit(with request: URLRequest) -> Bool { true }
  override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }

  override func startLoading() {
    guard let url = request.url else { return }
    let cases: [String: (Int, [String: String], [Data])] = [
      "/image": (200, ["Content-Type": "image/png", "Content-Length": "4"], [Data([1, 2]), Data([3, 4])]),
      "/html": (200, ["Content-Type": "text/html"], [Data("<html>".utf8)]),
      "/large": (200, ["Content-Type": "image/jpeg", "Content-Length": "100"], []),
      "/stream": (200, ["Content-Type": "image/webp"], [Data(repeating: 1, count: 6), Data(repeating: 2, count: 6)]),
      "/error": (404, ["Content-Type": "image/png"], [Data([1])]),
      "/empty": (200, ["Content-Type": "image/png"], []),
    ]
    let (status, headers, chunks) = cases[url.path]!
    let response = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers)!
    client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
    for chunk in chunks { client?.urlProtocol(self, didLoad: chunk) }
    client?.urlProtocolDidFinishLoading(self)
  }

  override func stopLoading() {}
}

@main
struct WebImageDownloadTest {
  static func main() {
    for value in ["https://cdn.example.com/photo.png", "https://cdn.example.com/image?size=large", "https://shop.example.com:443/image"] {
      precondition(SharedWebImageDownload.supports(URL(string: value)!))
    }
    for value in ["http://cdn.example.com/image", "file:///tmp/picture.png", "https://user:pass@cdn.example.com/image", "https://localhost/image", "https://device.local/image", "https://127.0.0.1/image", "https://[::1]/image", "https://cdn.example.com:8443/image"] {
      precondition(!SharedWebImageDownload.supports(URL(string: value)!))
    }
    for (path, expected) in [("/image", Data([1, 2, 3, 4])), ("/html", nil), ("/large", nil), ("/stream", nil), ("/error", nil), ("/empty", nil)] {
      let configuration = URLSessionConfiguration.ephemeral
      configuration.protocolClasses = [MockImageProtocol.self]
      let done = DispatchSemaphore(value: 0)
      var actual: Data?
      SharedWebImageDownload.start(url: URL(string: "https://cdn.example.com" + path)!, maxBytes: 10, configuration: configuration) { file in
        actual = file.flatMap { try? Data(contentsOf: $0) }
        done.signal()
      }
      precondition(done.wait(timeout: .now() + 5) == .success, "다운로드 콜백이 완료되지 않음: \(path)")
      precondition(actual == expected, "응답 검증 실패: \(path)")
    }
    print("웹 이미지 URL·응답·스트리밍 제한 검사 통과")
  }
}
