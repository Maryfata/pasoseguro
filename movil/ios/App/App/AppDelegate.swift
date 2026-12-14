import UIKit
import Capacitor

class AppDelegate: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        protegeDatos()
        return true
    }

    // Lo que anota la persona vive en el almacenamiento del WebView (Library/WebKit). Ni iCloud ni la copia de la computadora
    // se lo llevan, y con el teléfono bloqueado queda cifrado (igual que en Android con allowBackup="false").
    private func protegeDatos() {
        let fm = FileManager.default
        guard let biblioteca = fm.urls(for: .libraryDirectory, in: .userDomainMask).first else { return }
        for nombre in ["WebKit", "Caches/WebKit"] {
            var carpeta = biblioteca.appendingPathComponent(nombre, isDirectory: true)
            try? fm.createDirectory(at: carpeta, withIntermediateDirectories: true, attributes: [.protectionKey: FileProtectionType.completeUnlessOpen])
            try? fm.setAttributes([.protectionKey: FileProtectionType.completeUnlessOpen], ofItemAtPath: carpeta.path)
            var valores = URLResourceValues()
            valores.isExcludedFromBackup = true
            try? carpeta.setResourceValues(valores)
        }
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
