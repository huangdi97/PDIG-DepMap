import SwiftUI
import PDIGCore

private struct LabCatalog: Decodable {
    struct FormSpec: Decodable, Identifiable {
        let id: String
        let title: String
        let scope: String
        let fields: [String]
    }
    struct Preset: Decodable {
        let name: String
        let group: String
        let glyph: String
        var identity: String { group + "/" + name }
    }
    let forms: [FormSpec]
    let fields: [String: String]
    let options: [String: [String]]
    let presets: [Preset]

    static func load() throws -> Self {
        #if SWIFT_PACKAGE
        let bundle = Bundle.module
        #else
        let bundle = Bundle.main
        #endif
        guard let url = bundle.url(forResource: "inventory", withExtension: "json") else {
            throw CocoaError(.fileNoSuchFile)
        }
        return try JSONDecoder().decode(Self.self, from: Data(contentsOf: url))
    }
}

/// Debug-only launch route, separate bundle, no AppSession and no persistent store.
struct InventoryLabView: View {
    @State private var catalog: LabCatalog?
    @State private var rows = [LabItem]()
    @State private var selected = 0
    @State private var page = "资料"
    @State private var owner = ""
    @State private var fields = [String: String]()
    @State private var query = ""
    @State private var error = ""
    @State private var service = ""
    @State private var sources = Set<String>()
    @State private var disabled = Set<String>()
    @State private var edges = [Dependency]()
    @State private var month = String(Date().ISO8601Format().prefix(7))

    private var cards: [String] {
        Set(rows.filter { !$0.trash && $0.type == "sub" }.map(\.owner)).sorted()
    }

    var body: some View {
        NavigationStack {
            Form {
                Text("仅使用虚构资料。内容只保留在内存中，退出进程即清空。")
                Picker("视图", selection: $page) {
                    ForEach(["资料", "费用", "模拟", "回收站"], id: \.self) { Text($0) }
                }.pickerStyle(.segmented)
                if !error.isEmpty { Text(error).foregroundColor(.red) }
                if let spec = catalog, spec.forms.indices.contains(selected) {
                    if page == "资料" { editor(spec, spec.forms[selected]) }
                    if page == "资料" || page == "回收站" { records(spec) }
                    if page == "费用" { charges }
                    if page == "模拟" { simulation }
                }
            }
            .navigationTitle("号卡实验室")
            .onAppear {
                do {
                    let spec = try LabCatalog.load()
                    catalog = spec
                    reset(spec, 0)
                } catch { self.error = "无法读取预设库" }
            }
        }
    }

    private func reset(_ spec: LabCatalog, _ index: Int) {
        fields = [:]
        error = ""
        for field in spec.forms[index].fields {
            if let first = spec.options[field]?.first { fields[field] = first }
            if field == "date" { fields[field] = String(Date().ISO8601Format().prefix(10)) }
            if field == "cycle" { fields[field] = "每月" }
        }
    }

    @ViewBuilder
    private func editor(_ spec: LabCatalog, _ form: LabCatalog.FormSpec) -> some View {
        Section("添加资料") {
            Picker("类别", selection: $selected) {
                ForEach(spec.forms.indices, id: \.self) { Text(spec.forms[$0].title).tag($0) }
            }.onChange(of: selected) { reset(spec, $0) }
            TextField(form.scope == "phone" ? "测试号码昵称" : "测试卡或服务昵称", text: $owner)
            TextField("搜索应用、运营商或银行预设", text: $query)
            if !query.isEmpty {
                ForEach(spec.presets.filter { $0.name.localizedCaseInsensitiveContains(query) }.prefix(8), id: \.identity) { p in
                    Button(p.glyph + " · " + p.name) {
                        if p.group == "运营商", form.fields.contains("carrier") { fields["carrier"] = p.name }
                        else if p.group == "应用", form.fields.contains("name") { fields["name"] = p.name }
                        else { owner = p.name }
                        query = ""
                    }
                }
            }
            ForEach(form.fields, id: \.self) { raw in
                let key = raw.replacingOccurrences(of: "?", with: "")
                let name = (spec.fields[key] ?? key) + (raw.hasSuffix("?") ? "（可选）" : "")
                let value = Binding<String>(get: { fields[key] ?? "" }, set: { fields[key] = $0 })
                if let options = spec.options[key] {
                    Picker(name, selection: value) {
                        ForEach(options, id: \.self) { Text($0) }
                    }
                } else {
                    TextField(key == "date" && form.id == "sub" ? "首次扣费日" : name, text: value)
                }
            }
            Text("日期格式 YYYY-MM-DD").font(.caption)
            Button("确认添加") { save(spec, form) }
        }
    }

    private func save(_ spec: LabCatalog, _ form: LabCatalog.FormSpec) {
        let values = fields.mapValues { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.value.isEmpty }
        let name = owner.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !name.isEmpty, form.fields.allSatisfy({ $0.hasSuffix("?") || values[$0] != nil }),
              ([name] + Array(values.values)).allSatisfy({
                $0.count <= 48 && $0.range(of: #"(?i)(\d[ -]*){11,}|密码|激活码|iccid|lpa:|验证码"#,
                                           options: .regularExpression) == nil
              }) else { error = "请补齐必填项，仅填写测试昵称"; return }
        let fmt = DateFormatter()
        fmt.locale = Locale(identifier: "en_US_POSIX")
        fmt.calendar = Calendar(identifier: .gregorian)
        fmt.dateFormat = "yyyy-MM-dd"
        for key in ["date","trial","end","next","expires"] {
            if let raw = values[key] {
                guard let date = fmt.date(from: raw), fmt.string(from: date) == raw else {
                    error = "请检查日期"; return
                }
            }
        }
        for key in ["amount","cost","balance"] {
            if let amount = values[key], amount.range(of: #"^[0-9]{1,9}(\.[0-9]{1,2})?$"#, options: .regularExpression) == nil {
                error = "请检查金额"; return
            }
        }
        if values["auto"] == "是" && values["expires"] == nil ||
            (values["trial"] ?? "") > (values["date"] ?? "") ||
            (values["end"] ?? "9999") < (values["date"] ?? "") {
            error = "请检查期限"; return
        }
        let candidate = LabItem(owner: name, type: form.id, values: values)
        if occupied(candidate) { error = "请检查设备和槽位"; return }
        rows.append(candidate)
        reset(spec, selected)
    }

    private func occupied(_ item: LabItem) -> Bool {
        let today = String(Date().ISO8601Format().prefix(10))
        guard item.type == "sim", let slot = item.values["slot"], !item.archived(today) else { return false }
        guard let device = item.values["device"] else { return true }
        return rows.contains { !$0.trash && $0.type == "sim" && !$0.archived(today) &&
            $0.values["device"] == device && $0.values["slot"] == slot }
    }

    private func records(_ spec: LabCatalog) -> some View {
        Section("测试记录") {
            ForEach(rows.indices, id: \.self) { i in
                let row = rows[i]
                if row.trash == (page == "回收站") {
                    VStack(alignment: .leading) {
                        Text(row.owner + " · " + (spec.forms.first { $0.id == row.type }?.title ?? ""))
                        if row.archived(String(Date().ISO8601Format().prefix(10))) { Text("已归档") }
                        Text(row.values.keys.sorted().map { (spec.fields[$0] ?? $0) + " " + (row.values[$0] ?? "") }
                            .joined(separator: " · ")).font(.caption)
                        Button(row.trash ? "恢复" : "移除") {
                            if row.trash && occupied(row) { error = "槽位已被占用"; return }
                            error = ""
                            rows[i].trash.toggle()
                            disabled = []; sources = []
                        }
                    }
                }
            }
        }
    }

    private var charges: some View {
        Section("预计按卡扣费") {
            TextField("YYYY-MM", text: $month)
            if let totals = try? LabItem.totals(rows, month) {
                if totals.isEmpty { Text("本月无订阅") }
                ForEach(totals.keys.sorted(), id: \.self) { key in
                    let n = totals[key] ?? 0
                    Text(key + " · " + String(n / 100) + String(format: ".%02d", Int(n % 100)))
                }
                if let lines = try? LabItem.timeline(rows, month) {
                    Text("时间线").font(.headline)
                    ForEach(lines.indices, id: \.self) { Text(lines[$0]) }
                }
            } else { Text("请检查月份与金额") }
        }
    }

    private var simulation: some View {
        Section("选择订阅卡，逐项确认实际扣款关系") {
            TextField("测试服务昵称", text: $service)
            ForEach(cards, id: \.self) { card in
                Toggle(card, isOn: membership($sources, card))
            }
            Button("确认勾选的绑定 · 强度未知") {
                for card in sources.sorted() {
                    let source = "卡 · " + card
                    let target = "服务 · " + service
                    if !edges.contains(where: { $0.from == source && $0.to == target }) {
                        edges.append(Dependency(id: UUID().uuidString, from: source, relation: .merchantAgreement,
                                                to: target, capability: .payment, criticality: .unknown))
                    }
                }
                sources = []
            }.disabled(service.isEmpty || service.count > 48 || service.range(of: #"\d{11,}"#, options: .regularExpression) != nil)
            ForEach(edges, id: \.id) { Text($0.from + " → " + $0.to) }
            Text("选择要同时停用的卡")
            ForEach(cards, id: \.self) { card in Toggle(card, isOn: membership($disabled, card)) }
            if !disabled.isEmpty { Text(report) }
        }
    }

    private func membership(_ set: Binding<Set<String>>, _ name: String) -> Binding<Bool> {
        Binding(get: { set.wrappedValue.contains(name) }, set: { value in
            if value { set.wrappedValue.insert(name) } else { set.wrappedValue.remove(name) }
        })
    }

    private var report: String {
        let keys = disabled.sorted().map { ImpactStateKey("卡 · " + $0, .payment) }
        guard let cases = try? LabItem.scenarios(ImpactGraph(dependencies: edges), keys) else { return "无法模拟" }
        return cases.enumerated().map { index, item in
            let title = index == 0 ? "同时停用" : "仅恢复 " + keys[index-1].nodeId
            let lines = item.targets.map { $0.nodeName + " · " + $0.reasonText }
            return title + "\n" + (lines.isEmpty ? "未列出其他影响" : lines.joined(separator: "\n"))
        }.joined(separator: "\n\n")
    }
}
