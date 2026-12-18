import UIKit
import WebKit

final class HealthViewController: UIViewController, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    private let origin: URL
    private let webView = WKWebView()
    private let cover = UIView()
    private var downloads: [ObjectIdentifier: URL] = [:]
    private let downloadDirectory = FileManager.default.temporaryDirectory.appendingPathComponent(
        "FamilyHealthExports", isDirectory: true
    )
    private static var cleanedPreviousExports = false

    init(origin: URL) {
        self.origin = origin
        super.init(nibName: nil, bundle: nil)
    }

    required init?(coder: NSCoder) { return nil }

    override func viewDidLoad() {
        super.viewDidLoad()
        if !Self.cleanedPreviousExports {
            try? FileManager.default.removeItem(at: downloadDirectory)
            Self.cleanedPreviousExports = true
        }
        view.backgroundColor = .systemBackground
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(webView)
        let safe = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: safe.topAnchor),
            webView.leadingAnchor.constraint(equalTo: safe.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: safe.trailingAnchor),
            webView.bottomAnchor.constraint(equalTo: safe.bottomAnchor)
        ])
        webView.allowsBackForwardNavigationGestures = true

        cover.backgroundColor = UIColor(red: 0.08, green: 0.40, blue: 0.44, alpha: 1)
        cover.frame = view.bounds
        cover.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        cover.isHidden = true
        view.addSubview(cover)
        webView.load(URLRequest(url: origin))
    }

    func setPrivacyCover(visible: Bool) {
        cover.isHidden = !visible
    }

    @discardableResult
    func openShortcut(_ path: String) -> Bool {
        guard path == "directory" || path == "portal" else { return false }
        loadViewIfNeeded()
        let current = webView.url?.pathComponents.dropFirst().first
        let preferred = Locale.preferredLanguages.first?.hasPrefix("ar") == true ? "ar" : "en"
        let locale = current.flatMap { ["ar", "en"].contains($0) ? $0 : nil } ?? preferred
        webView.load(URLRequest(url: origin.appendingPathComponent(locale).appendingPathComponent(path)))
        return true
    }

    private func isAppURL(_ url: URL) -> Bool {
        url.scheme == "https" && url.host?.lowercased() == origin.host?.lowercased() &&
            (url.port ?? 443) == (origin.port ?? 443) && url.user == nil && url.password == nil
    }

    private func isMedicalDownload(_ url: URL) -> Bool {
        isAppURL(url) && url.path.hasPrefix("/api/patient-documents/")
    }

    private func openExternal(_ url: URL) {
        let hosts = ["wa.me", "play.google.com", "apps.apple.com"]
        if url.scheme == "https", let host = url.host, hosts.contains(host),
           url.user == nil, url.password == nil, (url.port ?? 443) == 443 {
            UIApplication.shared.open(url)
        } else if url.scheme == "tel", url.absoluteString.range(of: #"^tel:\+?[0-9]+$"#, options: .regularExpression) != nil {
            UIApplication.shared.open(url)
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if isAppURL(url) {
            if action.shouldPerformDownload {
                decisionHandler(isMedicalDownload(url) ? .download : .cancel)
            } else {
                decisionHandler(.allow)
            }
        } else if action.targetFrame?.isMainFrame == false && url.scheme == "data" {
            decisionHandler(.allow)
        } else {
            if action.navigationType == .linkActivated, action.targetFrame?.isMainFrame != false {
                openExternal(url)
            }
            decisionHandler(.cancel)
        }
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if action.targetFrame == nil, let url = action.request.url {
            if isAppURL(url) {
                webView.load(action.request)
            } else if action.navigationType == .linkActivated {
                openExternal(url)
            }
        }
        return nil
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        guard let url = response.response.url else { decisionHandler(.cancel); return }
        if response.isForMainFrame, let http = response.response as? HTTPURLResponse,
           http.statusCode == 200, isMedicalDownload(url),
           http.value(forHTTPHeaderField: "Content-Disposition")?.hasPrefix("attachment") == true {
            decisionHandler(.download)
        } else {
            decisionHandler(isAppURL(url) || (!response.isForMainFrame && url.scheme == "data") ? .allow : .cancel)
        }
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload, willPerformHTTPRedirection response: HTTPURLResponse,
                  newRequest request: URLRequest, decisionHandler: @escaping (WKDownload.RedirectPolicy) -> Void) {
        decisionHandler(.cancel)
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse,
                  suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        guard let url = response.url, isMedicalDownload(url),
              (response as? HTTPURLResponse)?.statusCode == 200 else { completionHandler(nil); return }
        let folder = downloadDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        let name = (suggestedFilename as NSString).lastPathComponent
        guard !["", ".", "..", "/"].contains(name) else { completionHandler(nil); return }
        do {
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true,
                                                    attributes: [.protectionKey: FileProtectionType.complete])
            let file = folder.appendingPathComponent(name)
            downloads[ObjectIdentifier(download)] = file
            completionHandler(file)
        } catch {
            completionHandler(nil)
        }
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let file = downloads.removeValue(forKey: ObjectIdentifier(download)) else { return }
        guard presentedViewController == nil else {
            try? FileManager.default.removeItem(at: file.deletingLastPathComponent())
            return
        }
        let share = UIActivityViewController(activityItems: [file], applicationActivities: nil)
        share.popoverPresentationController?.sourceView = view
        share.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
        share.completionWithItemsHandler = { _, _, _, _ in
            try? FileManager.default.removeItem(at: file.deletingLastPathComponent())
        }
        present(share, animated: true)
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        if let file = downloads.removeValue(forKey: ObjectIdentifier(download)) {
            try? FileManager.default.removeItem(at: file.deletingLastPathComponent())
        }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        let failure = error as NSError
        guard failure.domain == NSURLErrorDomain, failure.code != NSURLErrorCancelled,
              presentedViewController == nil else { return }
        let alert = UIAlertController(title: "صحة الأسرة | Family Health",
                                      message: "تحقق من اتصالك بالإنترنت. Check your internet connection.",
                                      preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "إعادة المحاولة / Retry", style: .default) { [weak self] _ in
            guard let self else { return }
            let failed = failure.userInfo[NSURLErrorFailingURLErrorKey] as? URL
            let url = failed.flatMap { self.isAppURL($0) ? $0 : nil } ?? self.origin
            self.webView.load(URLRequest(url: url))
        })
        alert.addAction(UIAlertAction(title: "إغلاق / Close", style: .cancel))
        present(alert, animated: true)
    }
}
