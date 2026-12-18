import UIKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?
    ) -> Bool {
        let arabic = Locale.preferredLanguages.first?.hasPrefix("ar") == true
        application.shortcutItems = [
            UIApplicationShortcutItem(type: "directory", localizedTitle: arabic ? "دليل الأطباء" : "Medical directory",
                                      localizedSubtitle: nil, icon: UIApplicationShortcutIcon(systemImageName: "list.bullet"), userInfo: nil),
            UIApplicationShortcutItem(type: "portal", localizedTitle: arabic ? "سجل المريض" : "Patient records",
                                      localizedSubtitle: nil, icon: UIApplicationShortcutIcon(systemImageName: "folder"), userInfo: nil)
        ]
        return true
    }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private var browser: HealthViewController?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        guard let config = Bundle.main.url(forResource: "server", withExtension: "json"),
              let data = try? Data(contentsOf: config),
              let server = try? JSONDecoder().decode(Server.self, from: data),
              server.origin.scheme == "https", server.origin.host != nil else {
            fatalError("Family Health requires a valid HTTPS server configuration.")
        }
        let browser = HealthViewController(origin: server.origin)
        self.browser = browser
        let window = UIWindow(windowScene: scene)
        window.rootViewController = browser
        window.makeKeyAndVisible()
        self.window = window
        if let shortcut = options.shortcutItem {
            browser.openShortcut(shortcut.type)
        }
    }

    func windowScene(_ windowScene: UIWindowScene, performActionFor shortcut: UIApplicationShortcutItem,
                     completionHandler: @escaping (Bool) -> Void) {
        completionHandler(browser?.openShortcut(shortcut.type) ?? false)
    }

    func sceneWillResignActive(_ scene: UIScene) {
        browser?.setPrivacyCover(visible: true)
    }

    func sceneDidBecomeActive(_ scene: UIScene) {
        browser?.setPrivacyCover(visible: false)
    }

    private struct Server: Decodable {
        let origin: URL
    }
}
