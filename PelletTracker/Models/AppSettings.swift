import Foundation

struct AppSettings: Equatable {
    var brand: String = ""
    var bagWeightKg: Double = 16
    var bunkerCapacityBags: Int = 13
    var minBagsWarning: Int = 1
    var pricePerBag: Double = 0
    var baseCoils: Int = 16
    var initialStockBags: Double? = nil

    var capacityKg: Double {
        Double(bunkerCapacityBags) * bagWeightKg
    }
}
