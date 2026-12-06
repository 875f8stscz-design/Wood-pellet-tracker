import SwiftUI

struct SettingsView: View {
    @EnvironmentObject var store: CloudKitStore
    @State private var draft: AppSettings = AppSettings()
    @State private var initialStockText: String = ""
    @State private var saved = false

    var body: some View {
        Form {
            Section("Pellets") {
                TextField("Brand / type", text: $draft.brand)
                Stepper(value: $draft.bagWeightKg, in: 1...50, step: 0.5) {
                    Text("Bag weight: \(draft.bagWeightKg, specifier: "%.1f") kg")
                }
                TextField("Price per bag", value: $draft.pricePerBag, format: .currency(code: Locale.current.currency?.identifier ?? "EUR"))
                    .keyboardType(.decimalPad)
            }

            Section("Bunker") {
                Stepper("Capacity: \(draft.bunkerCapacityBags) bags", value: $draft.bunkerCapacityBags, in: 1...99)
                Stepper("Warn at or below: \(draft.minBagsWarning) bags", value: $draft.minBagsWarning, in: 0...99)
                Stepper("Coils total: \(draft.baseCoils)", value: $draft.baseCoils, in: 1...64)
                TextField("Initial stock (bags, optional)", text: $initialStockText)
                    .keyboardType(.decimalPad)
            }

            Section("iCloud sync") {
                LabeledContent("Account", value: store.isSignedInToiCloud ? "Signed in" : "Not signed in")
                LabeledContent("Status", value: store.status.label)
                Button {
                    Task { await store.refresh() }
                } label: {
                    Label("Refresh now", systemImage: "arrow.clockwise")
                }
                Text("Both phones must be signed in to iCloud. Entries are stored in the app's shared iCloud container, so you and Asta always see the same data.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }

            Section {
                Button {
                    applyInitialStock()
                    Task {
                        await store.saveSettings(draft)
                        saved = true
                        try? await Task.sleep(nanoseconds: 1_500_000_000)
                        saved = false
                    }
                } label: {
                    Label(saved ? "Saved" : "Save settings", systemImage: saved ? "checkmark" : "square.and.arrow.down")
                }
            }
        }
        .navigationTitle("Settings")
        .onAppear {
            draft = store.settings
            initialStockText = store.settings.initialStockBags.map { String($0) } ?? ""
        }
    }

    private func applyInitialStock() {
        draft.initialStockBags = Double(initialStockText.trimmingCharacters(in: .whitespaces))
    }
}
