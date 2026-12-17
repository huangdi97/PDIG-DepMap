import XCTest
import PDIGCore
@testable import PDIGApp

/// 身份锚点治理写路径（spec identity-anchor-subtype-v1 §21/§22，与 web/Android 同款纪律）。
/// 运行于 macOS runner（swift test），不依赖任何 UI。
final class IdentityAnchorWritePathsTests: XCTestCase {
    private func makeRepo() throws -> (GraphRepository, SqliteDriver) {
        let directory = FileManager.default.temporaryDirectory
            .appendingPathComponent("pdig-identity-writes-\(UUID().uuidString)", isDirectory: true)
        let driver = try SqliteProvider.openDatabase(atDirectory: directory)
        let repository = try GraphRepository(driver: driver, nowIso: "2026-10-21T00:00:00.000Z")
        // anchor-1：phone + identifier（Android/三端创建通路的典型形态）
        // plain：非锚点（kind gate 用）
        // subtype-only：模拟 web 创建的 identifier-less 锚点（跨端恢复可达）
        let withIdentifier = #"{"identity_anchor_profile":{"version":1,"subtype":"phone_number","verification_basis_type":"user_confirmed","confirmed_at":"2026-10-21T00:00:00Z","identifier":{"value":"13900000000","verification_basis_type":"user_confirmed","confirmed_at":"2026-10-21T00:00:00Z"}}}"#
        let subtypeOnly = #"{"identity_anchor_profile":{"version":1,"subtype":"phone_number","verification_basis_type":"user_confirmed","confirmed_at":"2026-10-21T00:00:00Z","evidence_refs":["web:manual-entry"]}}"#
        try repository.replaceGraph(GraphSnapshot(nodes: [
            DepNode(id: "anchor-1", kind: .identityAnchor, name: "主号", fieldsJson: withIdentifier),
            DepNode(id: "subtype-only", kind: .identityAnchor, name: "未填号码", fieldsJson: subtypeOnly),
            DepNode(id: "plain", kind: .account, name: "普通账户"),
        ]))
        return (repository, driver)
    }

    private func revision(_ driver: SqliteDriver) throws -> Int {
        guard let row = try driver.prepare("SELECT value FROM meta WHERE key = ?")
            .get([.text(GraphRevision.graphRevisionKey)]) else { return 0 }
        return GraphRevision.parseStoredRevision(row.str("value"))
    }

    private func currentFields(_ repository: GraphRepository, id: String) throws -> String {
        try repository.loadSnapshot().node(id: id)?.fieldsJson ?? "{}"
    }

    func testSubtypeReconfirmationPreservesIdentifierAndBumpsOnce() throws {
        let (repository, driver) = try makeRepo()
        let baseline = try revision(driver)

        // §21：分类修正 phone → email；identifier 原样保留
        try repository.setIdentitySubtype(
            nodeId: "anchor-1", subtypeWire: "email_address", nowIso: "2026-10-22T00:00:00.000Z"
        )
        var fields = try currentFields(repository, id: "anchor-1")
        XCTAssertTrue(fields.contains("\"subtype\":\"email_address\""))
        XCTAssertTrue(fields.contains("\"value\":\"13900000000\""))
        XCTAssertEqual(try revision(driver), baseline + 1)

        // 跨 subtype 翻转往返（email → phone）：raw 保真，identifier 不丢
        try repository.setIdentitySubtype(
            nodeId: "anchor-1", subtypeWire: "phone_number", nowIso: "2026-10-23T00:00:00.000Z"
        )
        fields = try currentFields(repository, id: "anchor-1")
        XCTAssertTrue(fields.contains("\"subtype\":\"phone_number\""))
        XCTAssertTrue(fields.contains("\"value\":\"13900000000\""))
        XCTAssertEqual(try revision(driver), baseline + 2)
    }

    func testIdentifierAddPathOnceThenImmutable() throws {
        let (repository, driver) = try makeRepo()
        let baseline = try revision(driver)

        // §22 add path：null → confirmed（trim 生效），revision 恰好一次
        try repository.setIdentityIdentifier(
            nodeId: "subtype-only", value: " 13900000000 ", nowIso: "2026-10-22T00:00:00.000Z"
        )
        var fields = try currentFields(repository, id: "subtype-only")
        XCTAssertTrue(fields.contains("\"value\":\"13900000000\""))
        XCTAssertEqual(try revision(driver), baseline + 1)

        // §22 性质 1：已确认 identifier 不可变 —— 再次补录被拒绝且不落盘不 bump
        XCTAssertThrowsError(
            try repository.setIdentityIdentifier(
                nodeId: "subtype-only", value: "13911111111", nowIso: "2026-10-23T00:00:00.000Z"
            )
        ) { error in
            XCTAssertTrue("\(error)".contains("immutable"))
        }
        fields = try currentFields(repository, id: "subtype-only")
        XCTAssertTrue(fields.contains("\"value\":\"13900000000\""))
        XCTAssertFalse(fields.contains("\"value\":\"13911111111\""))
        XCTAssertEqual(try revision(driver), baseline + 1)
    }

    func testWritesAreFailClosedAndKindGated() throws {
        let (repository, _) = try makeRepo()
        // 非 identity_anchor：两个写路径都拒绝
        XCTAssertThrowsError(
            try repository.setIdentitySubtype(nodeId: "plain", subtypeWire: "phone_number")
        ) { error in
            XCTAssertTrue("\(error)".contains("identity anchors only"))
        }
        XCTAssertThrowsError(
            try repository.setIdentityIdentifier(nodeId: "plain", value: "13900000000")
        ) { error in
            XCTAssertTrue("\(error)".contains("identity anchors only"))
        }
        // 非法 subtype：写前拒绝
        XCTAssertThrowsError(
            try repository.setIdentitySubtype(nodeId: "anchor-1", subtypeWire: "not_a_subtype")
        ) { error in
            XCTAssertTrue("\(error)".contains("unknown identity subtype"))
        }
    }
}