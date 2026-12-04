import Foundation

struct ConsumptionInterval: Identifiable, Equatable {
    let id: String
    let start: Date
    let end: Date
    let bagsBurned: Double
}

struct BunkerSnapshot: Equatable {
    var stockAfterLastRefill: Double?
    var lastRefillDate: Date?
    var lastObservedBagsBefore: Int?
    var intervals: [ConsumptionInterval]
    var currentCoils: Int
}

enum BunkerMath {
    static func analyse(entries: [Entry], settings: AppSettings) -> BunkerSnapshot {
        let sorted = entries.sorted { $0.date < $1.date }
        let capacity = Double(settings.bunkerCapacityBags)

        var stock: Double? = settings.initialStockBags
        var intervals: [ConsumptionInterval] = []
        var lastRefillDate: Date?
        var lastObservedBefore: Int?
        var lastStockAfter: Double?

        for entry in sorted {
            guard entry.kind == .refill else { continue }

            let added = Double(entry.bagsAdded ?? 0)
            let before: Double? = {
                if let bagsBefore = entry.bagsBefore { return Double(bagsBefore) }
                if entry.filledToMax == true { return capacity - added }
                return nil
            }()

            if let before {
                lastObservedBefore = Int(before.rounded())
                if let previousStock = stock {
                    let start = lastRefillDate ?? entry.createdAt
                    let burned = max(0, previousStock - before)
                    intervals.append(ConsumptionInterval(
                        id: entry.id,
                        start: start,
                        end: entry.date,
                        bagsBurned: burned
                    ))
                }
            }

            if entry.filledToMax == true {
                stock = capacity
            } else if let before {
                stock = min(capacity, before + added)
            } else {
                stock = nil
            }

            lastStockAfter = stock
            lastRefillDate = entry.date
        }

        let coilsDelta = sorted
            .filter { $0.kind == .spiralChange }
            .reduce(0) { $0 + ($1.coilsDelta ?? 0) }
        let currentCoils = settings.baseCoils + coilsDelta

        return BunkerSnapshot(
            stockAfterLastRefill: lastStockAfter,
            lastRefillDate: lastRefillDate,
            lastObservedBagsBefore: lastObservedBefore,
            intervals: intervals,
            currentCoils: currentCoils
        )
    }
}
