import Foundation
import PDIGCore

/// Independent test projections. No plaintext storage or implicit reality writes.
struct LabItem {
    enum Invalid: Error { case date, cycle, amount, unsupportedCapability }

    var owner: String
    var type: String
    var values: [String: String]
    var trash = false
    var rank = 0

    func archived(_ day: String) -> Bool {
        guard type == "sim", values["auto"] == "是", let expiry = values["expires"] else { return false }
        return expiry < day
    }

    private static var calendar: Calendar {
        var result = Calendar(identifier: .gregorian)
        result.timeZone = TimeZone(secondsFromGMT: 0)!
        return result
    }

    private static func day(_ value: String) throws -> Date {
        let n = value.split(separator: "-").compactMap { Int($0) }
        guard n.count == 3, (1900...2200).contains(n[0]),
              let d = calendar.date(from: DateComponents(year: n[0], month: n[1], day: n[2])),
              iso(d) == value else { throw Invalid.date }
        return d
    }

    private static func iso(_ date: Date) -> String {
        let c = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", c.year!, c.month!, c.day!)
    }

    func dates(_ start: String, _ end: String) throws -> [String] {
        guard !trash, type == "sub" else { return [] }
        let first = try Self.day(values["date"] ?? "")
        let lower = try Self.day(start)
        let upper = try min(Self.day(end), Self.day(values["end"] ?? end))
        let steps = ["每周": 0, "每月": 1, "每季": 3, "每半年": 6, "每年": 12]
        guard let step = steps[values["cycle"] ?? ""] else { throw Invalid.cycle }
        var result: [String] = []
        let cal = Self.calendar
        for index in 0...16000 {
            guard let next = cal.date(byAdding: step == 0 ? .day : .month,
                                      value: index * (step == 0 ? 7 : step), to: first) else { throw Invalid.date }
            if next > upper { break }
            if next >= lower { result.append(Self.iso(next)) }
        }
        return result
    }

    /// Minor units grouped by instrument and original currency.
    static func totals(_ rows: [Self], _ month: String) throws -> [String: Int64] {
        let first = try day(month + "-01")
        guard let range = calendar.range(of: .day, in: .month, for: first) else { throw Invalid.date }
        var sums = [String: Int64]()
        for row in rows {
            let times = try row.dates(month + "-01", month + "-" + String(range.count)).count
            if times == 0 { continue }
            guard let raw = row.values["amount"], let currency = row.values["currency"],
                  raw.range(of: #"^[0-9]{1,9}(\.[0-9]{1,2})?$"#, options: .regularExpression) != nil
            else { throw Invalid.amount }
            let pieces = raw.components(separatedBy: ".")
            let digits = (pieces.count > 1 ? pieces[1] : "") + "00"
            guard let cents = Int64(pieces[0] + String(digits.prefix(2))) else { throw Invalid.amount }
            let key = row.owner + "/" + currency
            let (total, overflow) = sums[key, default: 0].addingReportingOverflow(cents * Int64(times))
            if overflow { throw Invalid.amount }
            sums[key] = total
        }
        return sums
    }

    static func timeline(_ rows: [Self], _ month: String) throws -> [String] {
        let first = try day(month + "-01")
        guard let span = calendar.range(of: .day, in: .month, for: first) else { throw Invalid.date }
        var lines = [String]()
        for row in rows where !row.trash {
            let v = row.values
            let title = row.owner + " · " + (v["name"] ?? "")
            let currency = v["currency"] ?? ""
            let amount = v["amount"] ?? ""
            for due in try row.dates(month + "-01", month + "-" + String(span.count)) {
                lines.append(due + "  预计扣费 · " + title + " " + currency + " " + amount)
            }
            for (field,label) in [("trial","试用截止"),("expires","激活截止"),("next","下次保号")] {
                if let date = v[field], date.hasPrefix(month + "-") {
                    lines.append(date + "  " + label + " · " + title)
                }
            }
            if row.type != "sub", let date = v["date"], date.hasPrefix(month + "-") {
                var detail = "已保号"
                if row.type == "topup" { detail = "充值 " + currency + " " + amount }
                if row.type == "plan" {
                    detail = "月租 " + currency + " " + (v["cost"] ?? "") + " · 余额 " + (v["balance"] ?? "")
                }
                lines.append(date + "  " + detail + " · " + title)
            }
        }
        return lines.sorted()
    }

    static func scenarios(_ graph: ImpactGraph, _ keys: [ImpactStateKey]) throws -> [ImpactResult] {
        guard keys.allSatisfy({ $0.capability == .payment }) else { throw Invalid.unsupportedCapability }
        var result = [ImpactKernel.simulateScenario(graph: graph, unavailable: keys)]
        for key in keys {
            result.append(ImpactKernel.simulateScenario(graph: graph, unavailable: keys.filter { $0 != key }))
        }
        return result
    }
}
