import SwiftUI

@main
struct PelletTrackerApp: App {
    @StateObject private var store = CloudKitStore.shared

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environmentObject(store)
                .task {
                    await store.configure()
                }
        }
    }
}
