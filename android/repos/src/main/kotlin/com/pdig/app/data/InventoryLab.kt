package com.pdig.app.data

import com.pdig.core.db.SqliteDriver
import com.pdig.core.domain.governedMaintenanceProfile
import com.pdig.core.domain.nextMaintenanceOccurrence
import com.pdig.core.generated.NodeKind
import com.pdig.core.json.*
import java.math.BigDecimal
import java.time.*
import java.time.temporal.ChronoUnit
import java.util.UUID

data class LabRow(
    val owner: String, val type: String, val values: Map<String,String>,
    val id: String = UUID.randomUUID().toString(), val trash: Boolean = false, val rank: Long = 0,
) {
    operator fun get(field: String) = values[field].orEmpty()

    fun archived(today: LocalDate) = type == "sim" && this["auto"] == "是" &&
        this["expires"].isNotEmpty() && LocalDate.parse(this["expires"]) < today

    fun dates(start: LocalDate, until: LocalDate): List<LocalDate> {
        if (type != "sub" || trash || start > until) return emptyList()
        val anchor = LocalDate.parse(this["date"])
        val end = minOf(until, values["end"]?.let(LocalDate::parse) ?: until)
        if (anchor > end) return emptyList()
        val months = when(this["cycle"]) {
            "每周" -> 0L
            "每月" -> 1L
            "每季" -> 3L
            "每半年" -> 6L
            "每年" -> 12L
            else -> error("未知周期")
        }
        var i = maxOf(0L, if (months == 0L) ChronoUnit.WEEKS.between(anchor,start)
            else ChronoUnit.MONTHS.between(anchor,start) / months)
        return buildList {
            while (true) {
                val day = if (months == 0L) anchor.plusWeeks(i) else anchor.plusMonths(i * months)
                if (day > end) break
                if (day >= start) add(day)
                i++
            }
        }
    }

    internal fun json() = Json.Obj(listOf(
        "id" to Json.Str(id), "type" to Json.Str(type), "rank" to Json.Num(rank.toString()),
        "trash" to Json.Bool(trash), "values" to Json.Obj(values.map { it.key to Json.Str(it.value) })
    ))
}

fun labTotals(rows: List<LabRow>, month: YearMonth): Map<String,String> = rows
    .flatMap { row -> row.dates(month.atDay(1),month.atEndOfMonth()).map {
        row.owner + "/" + row["currency"] to row["amount"].toBigDecimal()
    } }.groupBy({it.first},{it.second}).mapValues { (_,amounts) ->
        amounts.fold(BigDecimal.ZERO, BigDecimal::add).setScale(2).toPlainString()
    }

fun labCalendar(days: List<LocalDate>, stamp: String): String {
    require(stamp.matches(Regex("[0-9]{8}T[0-9]{6}Z")))
    val lines = mutableListOf("BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//PDIG//Inventory Lab//ZH")
    for (day in days.distinct().sorted()) {
        val date = day.toString().replace("-","")
        lines += listOf("BEGIN:VEVENT","UID:pdig-$date@inventory.invalid","DTSTAMP:$stamp",
            "DTSTART;VALUE=DATE:$date","DTEND;VALUE=DATE:"+day.plusDays(1).toString().replace("-",""),
            "SUMMARY:个人维护提醒","CLASS:PRIVATE","END:VEVENT")
    }
    return (lines + "END:VCALENDAR").joinToString("\r\n",postfix = "\r\n")
}

private fun Json.str() = (this as Json.Str).value
private fun Json.obj() = this as Json.Obj
private fun Json.array() = (this as Json.Arr).items
data class LabForm(val id: String, val title: String, val scope: String, val fields: List<String>)
data class LabPreset(val name: String, val group: String, val glyph: String, val tint: Int)

class InventoryLabRepository(
    private val db: SqliteDriver, private val graph: GraphRepository, catalog: String,
) {
    private val spec = JsonParser.parse(catalog).obj()
    val forms = spec.require("forms").array().map {
        val f = it.array()
        LabForm(f[0].str(), f[1].str(), f[2].str(), f[3].array().map { field -> field.str() })
    }
    val labels = spec.require("fields").obj().fields.associate { it.first to it.second.str() }
    val options = spec.require("options").obj().fields.associate { it.first to it.second.array().map { v -> v.str() } }
    val presets = spec.require("presets").array().map {
        val p = it.obj()
        LabPreset(p.require("name").str(),p.require("group").str(),p.require("glyph").str(),
            (p.require("tint") as Json.Num).asLong().toInt())
    }

    fun maintenanceDates(start: LocalDate, end: LocalDate): List<LocalDate> = buildList {
        for (node in graph.nodes()) {
            val profile = governedMaintenanceProfile(NodeKind.fromWire(node.kind) ?: continue,node.fieldsJson)
            for (schedule in profile.schedules) {
                var cursor = start
                while (cursor <= end) {
                    val occurrence = nextMaintenanceOccurrence(schedule,cursor.toString()) ?: break
                    val due = occurrence.dueDate?.let(LocalDate::parse) ?: break
                    // One-time and interval schedules do not roll forward without confirmation.
                    if (due < cursor || due > end) break
                    add(due)
                    cursor = due.plusDays(1)
                }
            }
        }
    }

    private fun decode(node: NodeRow): List<LabRow> {
        val root = JsonParser.parse(node.fieldsJson).obj()
        require(root.keys().none { it.startsWith("inventory_v") && it != "inventory_v1" })
        return root["inventory_v1"]?.array().orEmpty().map {
            val r = it.obj()
            require(r.keys().sorted() == listOf("id","rank","trash","type","values"))
            val row = LabRow(node.id,r.require("type").str(),
                r.require("values").obj().fields.associate { f -> f.first to f.second.str() },
                r.require("id").str(), (r.require("trash") as Json.Bool).value, (r.require("rank") as Json.Num).asLong())
            validate(row,node)
            row
        }
    }

    fun list(): List<LabRow> = graph.nodes().flatMap(::decode).sortedBy { it.rank }.also { rows ->
        require(rows.distinctBy { it.id }.size == rows.size)
    }

    private val unsafe = Regex("""(?:\d[ -]*){11,}|密码|验证码|密钥|激活码|token=|password|cvv|https?://|lpa:|smdp|iccid""",RegexOption.IGNORE_CASE)

    private fun validate(row: LabRow, node: NodeRow) {
        require(UUID.fromString(row.id).toString() == row.id)
        val form = forms.single { it.id == row.type }
        when(form.scope) {
            "phone" -> require(node.kind == "identity_anchor" &&
                JsonParser.parse(node.fieldsJson).obj().require("identity_anchor_profile").obj().require("subtype").str() == "phone_number")
            "card" -> require(node.kind == "payment_instrument")
            "alias" -> require(node.kind in listOf("payment_instrument","service"))
            else -> error("未知对象")
        }
        require(row.values.keys.all { it in form.fields || "$it?" in form.fields })
        require(form.fields.all { it.endsWith("?") || it in row.values })
        row.values.forEach { (key,value) ->
            require(value.isNotBlank() && value == value.trim() && value.length <= 64 && value.none(Char::isISOControl))
            options[key]?.let { require(value in it) }
            when (key) {
                "peer" -> require(value != row.owner)
                "amount","cost","balance" -> require(value.matches(Regex("""\d{1,9}(\.\d{1,2})?""")))
                "date","expires","trial","end","next" -> require(LocalDate.parse(value).year in 1900..2200)
                else -> require(!unsafe.containsMatchIn(value))
            }
        }
        if (row["auto"] == "是") require("expires" in row.values)
        if ("slot" in row.values) require("device" in row.values)
        if ("next" in row.values) require(row["next"] > row["date"])
        if ("end" in row.values) require(row["end"] >= row["date"])
        if ("trial" in row.values) require(row["trial"] <= row["date"])
    }

    private fun write(owner: String, rows: List<LabRow>) {
        val node = requireNotNull(graph.nodeById(owner))
        val root = JsonParser.parse(node.fieldsJson).obj()
        val merged = Json.Obj(root.fields.filterNot { it.first == "inventory_v1" } +
            ("inventory_v1" to Json.Arr(rows.filter { it.owner == owner }.map { it.json() })))
        db.prepare("UPDATE nodes SET fields_json = ?, updated_at = ? WHERE id = ?")
            .run(JsonWriter.write(merged),Instant.now().toString(),owner)
    }

    fun replace(before: LabRow?, row: LabRow) {
        db.transaction {
            val all = list()
            require(all.singleOrNull { it.id == row.id } == before)
            require(before == null || (row.type == before.type && row.owner == before.owner))
            val node = requireNotNull(graph.nodeById(row.owner))
            require(!node.archived)
            validate(row,node)
            if (!row.trash) {
                if (row.type == "use") require(graph.nodeById(row["peer"])?.archived == false)
                val other = all.filter { !it.trash && it.id != row.id && it.type == row.type }
                require(other.none { it.owner == row.owner && it.values == row.values })
                if (row.type == "alias") require(other.none { it["name"].equals(row["name"],true) &&
                    graph.nodeById(it.owner)?.kind == node.kind })
                if (row.type == "sim" && row["slot"].isNotEmpty() && !row.archived(LocalDate.now())) {
                    require(other.none { it["device"] == row["device"] && it["slot"] == row["slot"] &&
                        !it.archived(LocalDate.now()) })
                }
            }
            write(row.owner, all.filterNot { it.id == row.id } + row)
            graph.bumpRevision()
        }
    }

    fun reorder(ordered: List<LabRow>) {
        db.transaction {
            val all = list()
            require(ordered.size == all.size && ordered.toSet() == all.toSet())
            val sorted = ordered.mapIndexed { index, item -> item.copy(rank = index.toLong()) }
            sorted.map { it.owner }.distinct().forEach { write(it, sorted) }
            graph.bumpRevision()
        }
    }
}
