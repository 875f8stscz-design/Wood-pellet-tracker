import SwiftUI

struct BunkerStatusView: View {
    @EnvironmentObject var store: CloudKitStore

    var body: some View {
        let snapshot = BunkerMath.analyse(entries: store.entries, settings: store.settings)
        let capacity = Double(store.settings.bunkerCapacityBags)

        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Label("Bunker", systemImage: "tray.full")
                    .font(.headline)
                Spacer()
                if let date = snapshot.lastRefillDate {
                    Text("last refill \(date, format: .dateTime.day().month())")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }

            if let stock = snapshot.stockAfterLastRefill {
                ProgressView(value: min(stock, capacity), total: capacity)
                Text("≈ \(stock, specifier: "%.1f") bags (\(stock * store.settings.bagWeightKg, specifier: "%.0f") kg) after last refill · capacity \(Int(capacity)) bags")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            } else {
                Text("Bunker level unknown — log a refill filled to max to calibrate.")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }

            if let before = snapshot.lastObservedBagsBefore,
               before <= store.settings.minBagsWarning {
                Label("Bunker was nearly empty at the last refill — refill in time, the flame must not reach the bunker.",
                      systemImage: "exclamationmark.triangle.fill")
                    .font(.caption)
                    .foregroundStyle(.red)
            }

            Text("Coils in place: \(snapshot.currentCoils) of \(store.settings.baseCoils)")
                .font(.caption)
                .foregroundStyle(.secondary)
        }
        .padding(.vertical, 4)
    }
}
