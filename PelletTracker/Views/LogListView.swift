import SwiftUI

struct LogListView: View {
    @EnvironmentObject var store: CloudKitStore
    @State private var formItem: FormItem?

    var body: some View {
        List {
            Section {
                BunkerStatusView()
            }

            if store.entries.isEmpty {
                Section {
                    Text("No entries yet. Tap + to log your first pellet refill.")
                        .foregroundStyle(.secondary)
                }
            }

            ForEach(groupedEntries.keys.sorted(by: >), id: \.self) { day in
                Section(day, format: .dateTime.day().month().year()) {
                    ForEach(groupedEntries[day] ?? []) { entry in
                        EntryRow(entry: entry)
                            .contentShape(Rectangle())
                            .onTapGesture { formItem = FormItem(entry: entry) }
                            .swipeActions(edge: .trailing, allowsFullSwipe: true) {
                                Button(role: .destructive) {
                                    Task { await store.deleteEntry(entry) }
                                } label: {
                                    Label("Delete", systemImage: "trash")
                                }
                            }
                    }
                }
            }
        }
        .navigationTitle("Pellet log")
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Button {
                    formItem = FormItem(entry: nil)
                } label: {
                    Label("Add", systemImage: "plus")
                }
            }
        }
        .refreshable {
            await store.refresh()
        }
        .sheet(item: $formItem) { item in
            NavigationStack {
                EntryFormView(existingEntry: item.entry)
            }
        }
        .safeAreaInset(edge: .bottom) {
            if !store.isSignedInToiCloud {
                Label("Sign in to iCloud to sync with Asta", systemImage: "icloud.slash")
                    .font(.footnote)
                    .padding(8)
                    .frame(maxWidth: .infinity)
                    .background(.ultraThinMaterial)
            }
        }
    }

    private var groupedEntries: [Date: [Entry]] {
        Dictionary(grouping: store.entries) { Calendar.current.startOfDay(for: $0.date) }
    }
}

struct FormItem: Identifiable {
    let id = UUID()
    let entry: Entry?
}

struct EntryRow: View {
    @EnvironmentObject var store: CloudKitStore
    let entry: Entry

    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: entry.kind.systemImage)
                .foregroundStyle(.tint)
                .frame(width: 24)

            VStack(alignment: .leading, spacing: 2) {
                Text(entry.kind.label)
                    .font(.headline)
                Text(summary)
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }

            Spacer()

            Text(entry.date, format: .dateTime.hour().minute())
                .font(.caption)
                .foregroundStyle(.secondary)
        }
    }

    private var summary: String {
        var parts: [String] = []
        switch entry.kind {
        case .refill:
            if let bags = entry.bagsAdded {
                let kg = Double(bags) * store.settings.bagWeightKg
                parts.append("+\(bags) bags (\(kg, specifier: "%.0f") kg)")
            }
            if entry.filledToMax == true {
                parts.append("filled to max")
            } else if entry.filledToMax == false {
                parts.append("partial fill")
            }
            if let before = entry.bagsBefore {
                parts.append("\(before) left before")
            }
        case .spiralChange:
            if let delta = entry.coilsDelta {
                if delta < 0 {
                    parts.append("\(-delta) coils removed")
                } else if delta > 0 {
                    parts.append("\(delta) coils inserted")
                }
            }
        case .note:
            if let note = entry.note, !note.isEmpty {
                parts.append(note)
            }
        }
        if let temp = entry.temperatureC {
            parts.append("\(temp, specifier: "%.0f") °C")
        }
        if let note = entry.note, entry.kind != .note, !note.isEmpty {
            parts.append(note)
        }
        return parts.joined(separator: " · ")
    }
}
