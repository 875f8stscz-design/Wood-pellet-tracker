import SwiftUI
import Charts

struct StatsView: View {
    @EnvironmentObject var store: CloudKitStore
    @State private var range: StatsRange = .month

    enum StatsRange: String, CaseIterable, Identifiable {
        case week = "7 days"
        case month = "30 days"
        case threeMonths = "90 days"
        case year = "1 year"
        case all = "All"

        var id: String { rawValue }

        var days: Int? {
            switch self {
            case .week: return 7
            case .month: return 30
            case .threeMonths: return 90
            case .year: return 365
            case .all: return nil
            }
        }
    }

    var body: some View {
        let snapshot = BunkerMath.analyse(entries: store.entries, settings: store.settings)
        let intervals = filtered(snapshot.intervals, range: range)
        let totalBags = intervals.reduce(0) { $0 + $1.bagsBurned }
        let totalKg = totalBags * store.settings.bagWeightKg
        let totalCost = totalBags * store.settings.pricePerBag
        let refills = store.entries.filter {
            $0.kind == .refill && isInRange($0.date, range: range)
        }.count
        let days = max(1, intervals.map { Calendar.current.dateComponents([.day], from: $0.start, to: $0.end).day ?? 0 }.reduce(0, +))

        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Picker("Range", selection: $range) {
                    ForEach(StatsRange.allCases) { r in
                        Text(r.rawValue).tag(r)
                    }
                }
                .pickerStyle(.segmented)

                LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 12) {
                    StatCard(title: "Pellets burned", value: "\(totalKg, specifier: "%.0f") kg", detail: "\(totalBags, specifier: "%.1f") bags")
                    StatCard(title: "Cost", value: totalCost > 0 ? "\(totalCost, format: .currency(code: Locale.current.currency?.identifier ?? "EUR"))" : "—", detail: "\(refills) refills")
                    StatCard(title: "Average", value: "\(totalKg / Double(days), specifier: "%.1f") kg/day", detail: "over \(days) days")
                    StatCard(title: "Bunker now", value: snapshot.stockAfterLastRefill.map { "\($0, specifier: "%.1f") bags" } ?? "unknown", detail: "after last refill")
                }

                if !buckets.isEmpty {
                    Chart(buckets, id: \.label) { bucket in
                        BarMark(
                            x: .value("Period", bucket.label),
                            y: .value("kg", bucket.kg)
                        )
                    }
                    .frame(height: 220)
                    .chartXAxis {
                        AxisMarks(values: .automatic(desiredCount: 6))
                    }

                    Text("Pellets burned per \(range == .week || range == .month ? "day" : range == .threeMonths ? "week" : "month")")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                } else {
                    Text("No consumption data yet. Consumption is calculated from refills: if the bunker was full and only A bags fit, A bags were burned since the previous refill.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }

                if !intervals.isEmpty {
                    Section("Recent refills") {
                        ForEach(intervals.sorted { $0.end > $1.end }.prefix(10)) { interval in
                            HStack {
                                Text("\(interval.end, format: .dateTime.day().month())")
                                Spacer()
                                Text("\(interval.bagsBurned, specifier: "%.1f") bags · \(interval.bagsBurned * store.settings.bagWeightKg, specifier: "%.0f") kg")
                                    .foregroundStyle(.secondary)
                            }
                            .font(.subheadline)
                        }
                    }
                }
            }
            .padding()
        }
        .navigationTitle("Statistics")
        .refreshable {
            await store.refresh()
        }
    }

    private var buckets: [(label: String, kg: Double)] {
        let snapshot = BunkerMath.analyse(entries: store.entries, settings: store.settings)
        let intervals = filtered(snapshot.intervals, range: range)
        let calendar = Calendar.current
        let dateFormatter: DateFormatter = {
            let f = DateFormatter()
            f.dateFormat = range == .threeMonths ? "'W'w" : range == .year || range == .all ? "MMM" : "d MMM"
            return f
        }()

        var grouped: [Date: Double] = [:]
        for interval in intervals {
            let key: Date
            switch range {
            case .week, .month:
                key = calendar.startOfDay(for: interval.end)
            case .threeMonths:
                key = calendar.date(from: calendar.dateComponents([.yearForWeekOfYear, .weekOfYear], from: interval.end)) ?? interval.end
            case .year, .all:
                key = calendar.date(from: calendar.dateComponents([.year, .month], from: interval.end)) ?? interval.end
            }
            grouped[key, default: 0] += interval.bagsBurned * store.settings.bagWeightKg
        }
        return grouped.sorted { $0.key < $1.key }.map { (dateFormatter.string(from: $0.key), $0.value) }
    }

    private func filtered(_ intervals: [ConsumptionInterval], range: StatsRange) -> [ConsumptionInterval] {
        guard let days = range.days else { return intervals }
        let cutoff = Calendar.current.date(byAdding: .day, value: -days, to: Date()) ?? Date.distantPast
        return intervals.filter { $0.end >= cutoff }
    }

    private func isInRange(_ date: Date, range: StatsRange) -> Bool {
        guard let days = range.days else { return true }
        let cutoff = Calendar.current.date(byAdding: .day, value: -days, to: Date()) ?? Date.distantPast
        return date >= cutoff
    }
}

struct StatCard: View {
    let title: String
    let value: String
    let detail: String

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title)
                .font(.caption)
                .foregroundStyle(.secondary)
            Text(value)
                .font(.title3.bold())
            Text(detail)
                .font(.caption2)
                .foregroundStyle(.secondary)
        }
        .padding()
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(.ultraThinMaterial)
        .clipShape(RoundedRectangle(cornerRadius: 12))
    }
}
