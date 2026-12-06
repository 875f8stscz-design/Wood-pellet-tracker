import SwiftUI

struct EntryFormView: View {
    @EnvironmentObject var store: CloudKitStore
    @Environment(\.dismiss) private var dismiss

    let existingEntry: Entry?

    @State private var kind: EntryKind = .refill
    @State private var date: Date = Date()
    @State private var bagsAdded: Int = 1
    @State private var filledToMax: Bool = true
    @State private var knowsBagsBefore: Bool = false
    @State private var bagsBefore: Int = 0
    @State private var coilAction: CoilAction = .removed
    @State private var coilCount: Int = 2
    @State private var hasTemperature: Bool = false
    @State private var temperatureC: Double = 10
    @State private var note: String = ""
    @State private var saving = false

    enum CoilAction: String, CaseIterable, Identifiable {
        case removed, inserted
        var id: String { rawValue }
        var label: String { self == .removed ? "Removed" : "Inserted" }
    }

    var body: some View {
        Form {
            Section("What happened") {
                Picker("Type", selection: $kind) {
                    ForEach(EntryKind.allCases) { kind in
                        Text(kind.label).tag(kind)
                    }
                }
                .pickerStyle(.segmented)

                DatePicker("Date & time", selection: $date)
            }

            switch kind {
            case .refill:
                Section("Refill") {
                    Stepper("Bags added: \(bagsAdded)", value: $bagsAdded, in: 1...99)
                    Toggle("Bunker filled to max", isOn: $filledToMax)
                    Toggle("I know how many bags were left", isOn: $knowsBagsBefore)
                    if knowsBagsBefore {
                        Stepper("Bags in bunker before refill: \(bagsBefore)",
                                value: $bagsBefore, in: 0...99)
                    }
                }
            case .spiralChange:
                Section("Coils") {
                    Picker("Action", selection: $coilAction) {
                        ForEach(CoilAction.allCases) { action in
                            Text(action.label).tag(action)
                        }
                    }
                    .pickerStyle(.segmented)
                    Stepper("Number of coils: \(coilCount)", value: $coilCount, in: 1...16)
                }
            case .note:
                EmptyView()
            }

            Section("Optional") {
                Toggle("Outdoor temperature", isOn: $hasTemperature)
                if hasTemperature {
                    Stepper("\(temperatureC, specifier: "%.0f") °C",
                            value: $temperatureC, in: -30...45, step: 1)
                }
                TextField("Note", text: $note, axis: .vertical)
            }
        }
        .navigationTitle(existingEntry == nil ? "New entry" : "Edit entry")
        .toolbar {
            ToolbarItem(placement: .cancellationAction) {
                Button("Cancel") { dismiss() }
            }
            ToolbarItem(placement: .confirmationAction) {
                Button("Save") {
                    Task { await save() }
                }
                .disabled(saving)
            }
        }
        .onAppear(perform: prefill)
    }

    private func prefill() {
        guard let entry = existingEntry else { return }
        kind = entry.kind
        date = entry.date
        bagsAdded = entry.bagsAdded ?? 1
        filledToMax = entry.filledToMax ?? true
        if let bagsBefore = entry.bagsBefore {
            knowsBagsBefore = true
            self.bagsBefore = bagsBefore
        }
        if let delta = entry.coilsDelta {
            coilAction = delta < 0 ? .removed : .inserted
            coilCount = abs(delta)
        }
        if let temp = entry.temperatureC {
            hasTemperature = true
            temperatureC = temp
        }
        note = entry.note ?? ""
    }

    private func save() async {
        saving = true
        defer { saving = false }
        let coilsDelta: Int? = kind == .spiralChange
            ? (coilAction == .removed ? -coilCount : coilCount)
            : nil
        let ok = await store.saveEntry(
            kind: kind,
            date: date,
            bagsAdded: kind == .refill ? bagsAdded : nil,
            filledToMax: kind == .refill ? filledToMax : nil,
            bagsBefore: kind == .refill && knowsBagsBefore ? bagsBefore : nil,
            coilsDelta: coilsDelta,
            temperatureC: hasTemperature ? temperatureC : nil,
            note: note,
            existingID: existingEntry?.id
        )
        if ok { dismiss() }
    }
}
