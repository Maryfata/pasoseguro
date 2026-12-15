import SwiftUI
import Capacitor

@main
struct CapacitorApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate
    @Environment(\.scenePhase) private var fase

    var body: some Scene {
        WindowGroup {
            ZStack {
                CapacitorView()
                    .ignoresSafeArea()
                // En el selector de apps no se ven glucosas, medicinas ni fotos: al salir de la app se tapa con el fondo de la marca.
                if fase != .active {
                    Color("FondoPrivacidad")
                        .ignoresSafeArea()
                        .overlay(Text("PasoSeguro").font(.title2.weight(.semibold)).foregroundStyle(Color("TintaPrivacidad")))
                }
            }
            .onOpenURL { url in
                SceneDelegateProxy.shared.handle(openURL: url)
            }
            .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
                SceneDelegateProxy.shared.handle(userActivity: activity)
            }
        }
    }
}
