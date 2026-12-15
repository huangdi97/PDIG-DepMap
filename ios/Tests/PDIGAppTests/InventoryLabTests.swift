import XCTest
import PDIGCore
@testable import PDIGApp

final class InventoryLabTests: XCTestCase {
    func testProjection() throws {
        let sub = LabItem(owner: "c1", type: "sub", values: [
            "date": "2028-01-31", "cycle": "每月", "amount": "9.99", "currency": "CNY"])
        XCTAssertEqual(try sub.dates("2028-02-01", "2028-03-31"), ["2028-02-29", "2028-03-31"])
        var extra = sub
        extra.values["amount"] = "0.01"
        var usd = sub
        usd.values["amount"] = "3.00"
        usd.values["currency"] = "USD"
        XCTAssertEqual(try LabItem.totals([sub, extra, usd], "2028-02"), ["c1/CNY": 1000, "c1/USD": 300])
        XCTAssertEqual(try LabItem.timeline([sub], "2028-02").count, 1)
        XCTAssertTrue(try LabItem.timeline([sub], "2028-02")[0].hasPrefix("2028-02-29"))
        let sim = LabItem(owner: "p", type: "sim", values: ["expires":"2028-02-29", "auto":"是"])
        XCTAssertFalse(sim.archived("2028-02-29"))
        XCTAssertTrue(sim.archived("2028-03-01"))
    }

    func testComparison() throws {
        let reports = try LabItem.scenarios(ImpactGraph(), [ImpactStateKey("a", .payment), ImpactStateKey("b", .payment)])
        XCTAssertEqual(reports.count, 3)
        XCTAssertEqual(reports[1].unavailable, [ImpactStateKey("b", .payment)])
    }
}
