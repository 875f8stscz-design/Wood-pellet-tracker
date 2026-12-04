import SwiftUI

struct ContentView: View {
    @EnvironmentObject var store: CloudKitStore

    var body: some View {
        TabView {
            NavigationStack {
                LogListView()
            }
            .tabItem { Label("Log", systemImage: "list.bullet.clipboard") }

            NavigationStack {
                StatsView()
            }
            .tabItem { Label("Stats", systemImage: "chart.bar") }

            NavigationStack {
                SettingsView()
            }
            .tabItem { Label("Settings", systemImage: "gear") }
        }
    }
}
