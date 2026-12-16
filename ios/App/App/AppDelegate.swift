import UIKit
import Capacitor
import AVFoundation

class AppDelegate: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // サイレントスイッチ（消音）に従い、他アプリの音楽も止めない。iOS 16.4 以上は Web 側の
        // navigator.audioSession.type = 'ambient'（shared-ui の bgm.ts）も同じことをする。
        try? AVAudioSession.sharedInstance().setCategory(.ambient, mode: .default, options: [.mixWithOthers])
        try? AVAudioSession.sharedInstance().setActive(true)
        // アプリに戻ったら音声セッションをもう一度有効にする（2026-12-16）。背面に行くと iOS が無効にし、
        // そのままだと戻ってから BGM・効果音が鳴らないことがある。Web 側は shared-ui の audio-wake.ts が受け持つ。
        NotificationCenter.default.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { _ in
            _ = try? AVAudioSession.sharedInstance().setActive(true)
        }
        return true
    }

    func application(
        _ application: UIApplication,
        configurationForConnecting connectingSceneSession: UISceneSession,
        options: UIScene.ConnectionOptions
    ) -> UISceneConfiguration {
        let configuration = UISceneConfiguration(name: nil, sessionRole: connectingSceneSession.role)
        configuration.delegateClass = SceneDelegate.self
        return configuration
    }

    func application(
        _ application: UIApplication,
        supportedInterfaceOrientationsFor window: UIWindow?
    ) -> UIInterfaceOrientationMask {
        ApplicationDelegateProxy.shared.application(application, supportedInterfaceOrientationsFor: window)
    }
}
