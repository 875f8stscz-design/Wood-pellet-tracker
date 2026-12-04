import Foundation
import CloudKit
import Combine

enum SyncStatus: Equatable {
    case idle
    case syncing
    case synced(Date)
    case error(String)

    var label: String {
        switch self {
        case .idle: return "Not synced yet"
        case .syncing: return "Syncing…"
        case .synced(let date):
            let formatter = DateFormatter()
            formatter.timeStyle = .short
            return "Synced at \(formatter.string(from: date))"
        case .error(let message): return message
        }
    }
}

@MainActor
final class CloudKitStore: ObservableObject {
    static let shared = CloudKitStore()

    private let container: CKContainer
    private let database: CKDatabase

    private let entryRecordType = "Entry"
    private let settingsRecordType = "Settings"
    private let settingsRecordName = "app-settings"

    @Published var entries: [Entry] = []
    @Published var settings = AppSettings()
    @Published var status: SyncStatus = .idle
    @Published var accountStatus: CKAccountStatus = .couldNotDetermine

    var isSignedInToiCloud: Bool {
        accountStatus == .available
    }

    init() {
        container = CKContainer(identifier: "iCloud.com.pellettracker.PelletTracker")
        database = container.publicCloudDatabase
    }

    func configure() async {
        await checkAccountStatus()
        guard accountStatus == .available else { return }
        await refresh()
    }

    func checkAccountStatus() async {
        do {
            accountStatus = try await container.accountStatus()
            if accountStatus != .available {
                status = .error("Sign in to iCloud in Settings to share data with Asta.")
            }
        } catch {
            accountStatus = .couldNotDetermine
            status = .error("Could not check iCloud account: \(error.localizedDescription)")
        }
    }

    func refresh() async {
        guard accountStatus == .available else {
            await checkAccountStatus()
            return
        }
        status = .syncing
        do {
            async let settingsRecord = fetchRecord(recordType: settingsRecordType, name: settingsRecordName)
            async let entryRecords = fetchAllRecords(recordType: entryRecordType)
            let (savedSettings, savedEntries) = try await (settingsRecord, entryRecords)

            if let savedSettings {
                settings = Self.settings(from: savedSettings)
            }
            entries = savedEntries
                .compactMap(Self.entry(from:))
                .sorted { $0.date > $1.date }
            status = .synced(Date())
        } catch {
            status = .error(friendlyMessage(for: error))
        }
    }

    @discardableResult
    func saveEntry(
        kind: EntryKind,
        date: Date,
        bagsAdded: Int?,
        filledToMax: Bool?,
        bagsBefore: Int?,
        coilsDelta: Int?,
        temperatureC: Double?,
        note: String?,
        existingID: String? = nil
    ) async -> Bool {
        do {
            let record: CKRecord
            if let existingID {
                record = try await fetchRecord(recordType: entryRecordType, name: existingID)
            } else {
                record = CKRecord(recordType: entryRecordType)
                record["createdAt"] = Date() as CKRecordValue
            }
            record["kind"] = kind.rawValue as CKRecordValue
            record["date"] = date as CKRecordValue
            record["bagsAdded"] = bagsAdded as CKRecordValue?
            record["filledToMax"] = filledToMax as CKRecordValue?
            record["bagsBefore"] = bagsBefore as CKRecordValue?
            record["coilsDelta"] = coilsDelta as CKRecordValue?
            record["temperatureC"] = temperatureC as CKRecordValue?
            record["note"] = (note?.isEmpty == false ? note : nil) as CKRecordValue?
            record["updatedAt"] = Date() as CKRecordValue
            try await database.save(record)
            await refresh()
            return true
        } catch {
            status = .error(friendlyMessage(for: error))
            return false
        }
    }

    func deleteEntry(_ entry: Entry) async {
        do {
            try await database.deleteRecord(withID: CKRecord.ID(recordName: entry.id))
            await refresh()
        } catch {
            status = .error(friendlyMessage(for: error))
        }
    }

    func saveSettings(_ newSettings: AppSettings) async {
        do {
            let record = try await fetchRecord(recordType: settingsRecordType, name: settingsRecordName)
            record["brand"] = (newSettings.brand.isEmpty ? nil : newSettings.brand) as CKRecordValue?
            record["bagWeightKg"] = newSettings.bagWeightKg as CKRecordValue
            record["bunkerCapacityBags"] = newSettings.bunkerCapacityBags as CKRecordValue
            record["minBagsWarning"] = newSettings.minBagsWarning as CKRecordValue
            record["pricePerBag"] = newSettings.pricePerBag as CKRecordValue
            record["baseCoils"] = newSettings.baseCoils as CKRecordValue
            record["initialStockBags"] = newSettings.initialStockBags as CKRecordValue?
            record["updatedAt"] = Date() as CKRecordValue
            try await database.save(record)
            settings = newSettings
            status = .synced(Date())
        } catch {
            status = .error(friendlyMessage(for: error))
        }
    }

    // MARK: - CloudKit helpers

    private func fetchRecord(recordType: String, name: String) async throws -> CKRecord {
        do {
            return try await database.fetchRecord(withID: CKRecord.ID(recordName: name))
        } catch let error as CKError where error.code == .unknownItem {
            return CKRecord(recordType: recordType, recordID: CKRecord.ID(recordName: name))
        }
    }

    private func fetchAllRecords(recordType: String) async throws -> [CKRecord] {
        let query = CKQuery(recordType: recordType, predicate: NSPredicate(value: true))
        query.sortDescriptors = [NSSortDescriptor(key: "date", ascending: false)]
        return try await withCheckedContinuation { continuation in
            database.records(matching: query, resultsLimit: CKQueryOperation.maximumResults) { result in
                switch result {
                case .success(let matchResults):
                    let records = matchResults.compactMap { _, value in
                        if case .success(let record) = value { return record }
                        return nil
                    }
                    continuation.resume(returning: records)
                case .failure(let error):
                    continuation.resume(throwing: error)
                }
            }
        }
    }

    private func friendlyMessage(for error: Error) -> String {
        if let ckError = error as? CKError {
            switch ckError.code {
            case .notAuthenticated:
                return "Not signed in to iCloud. Sign in in Settings, then pull to refresh."
            case .networkUnavailable, .networkFailure:
                return "No network connection. Pull to refresh when you are back online."
            case .quotaExceeded:
                return "iCloud storage quota exceeded."
            default:
                return "iCloud error: \(ckError.localizedDescription)"
            }
        }
        return error.localizedDescription
    }

    // MARK: - Record mapping

    private static func entry(from record: CKRecord) -> Entry? {
        guard let kindRaw = record["kind"] as? String,
              let kind = EntryKind(rawValue: kindRaw),
              let date = record["date"] as? Date else { return nil }
        return Entry(
            id: record.recordID.recordName,
            kind: kind,
            date: date,
            bagsAdded: record["bagsAdded"] as? Int,
            filledToMax: record["filledToMax"] as? Bool,
            bagsBefore: record["bagsBefore"] as? Int,
            coilsDelta: record["coilsDelta"] as? Int,
            temperatureC: record["temperatureC"] as? Double,
            note: record["note"] as? String,
            createdAt: (record["createdAt"] as? Date) ?? date,
            updatedAt: (record["updatedAt"] as? Date) ?? date
        )
    }

    private static func settings(from record: CKRecord) -> AppSettings {
        AppSettings(
            brand: (record["brand"] as? String) ?? "",
            bagWeightKg: (record["bagWeightKg"] as? Double) ?? 16,
            bunkerCapacityBags: (record["bunkerCapacityBags"] as? Int) ?? 13,
            minBagsWarning: (record["minBagsWarning"] as? Int) ?? 1,
            pricePerBag: (record["pricePerBag"] as? Double) ?? 0,
            baseCoils: (record["baseCoils"] as? Int) ?? 16,
            initialStockBags: record["initialStockBags"] as? Double
        )
    }
}
