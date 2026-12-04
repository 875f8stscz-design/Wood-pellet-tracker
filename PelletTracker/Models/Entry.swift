import Foundation

enum EntryKind: String, CaseIterable, Identifiable, Codable {
    case refill
    case spiralChange = "spiral"
    case note

    var id: String { rawValue }

    var label: String {
        switch self {
        case .refill: return "Refill"
        case .spiralChange: return "Coils changed"
        case .note: return "Note / temperature"
        }
    }

    var systemImage: String {
        switch self {
        case .refill: return "bag.fill"
        case .spiralChange: return "number.circle"
        case .note: return "note.text"
        }
    }
}

struct Entry: Identifiable, Equatable {
    let id: String
    var kind: EntryKind
    var date: Date
    var bagsAdded: Int?
    var filledToMax: Bool?
    var bagsBefore: Int?
    var coilsDelta: Int?
    var temperatureC: Double?
    var note: String?
    var createdAt: Date
    var updatedAt: Date
}
