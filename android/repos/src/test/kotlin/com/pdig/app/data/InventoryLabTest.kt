package com.pdig.app.data

import com.pdig.conformance.JdbcSqliteDriver
import com.pdig.core.generated.*
import com.pdig.core.domain.MaintenanceCadenceWrite
import com.pdig.core.domain.MaintenanceScheduleWrite
import com.pdig.core.schema.migrate
import com.pdig.core.json.Json
import com.pdig.core.json.JsonParser
import java.io.File
import java.time.LocalDate
import java.time.YearMonth
import kotlin.test.*
import org.junit.jupiter.api.Test

class InventoryLabTest {
    private val first = LocalDate.parse("2028-01-31")
    private val base = LabRow("card", "sub", mapOf("name" to "音乐", "date" to first.toString(),
        "amount" to "9.99", "currency" to "CNY", "cycle" to "每月"))

    @Test fun frozenTrialVectorMatchesTheNativeProjection() {
        val fixture = JsonParser.parse(File("../../fixtures/inventory-lab-v1.json").readText()) as Json.Obj
        fun Json.rawText() = (this as Json.Str).value
        fun day(key: String) = LocalDate.parse(fixture.require(key).rawText())
        val anchor = day("first")
        val monthly = (fixture.require("month") as Json.Arr).items.map { it.rawText() }
        val subscription = base.copy(values = base.values + ("date" to anchor.toString()))
        assertEquals(monthly,subscription.dates(anchor.plusDays(1),anchor.plusMonths(2)).map { it.toString() })
        val weekly = subscription.copy(values = subscription.values + ("cycle" to "每周"))
        assertEquals(listOf(day("weekly")),weekly.dates(anchor.plusDays(1),anchor.plusWeeks(1)))
        val sim = LabRow("p","sim",mapOf("auto" to "是","expires" to day("dailyLimit").toString()))
        assertFalse(sim.archived(day("dailyLimit")))
        assertTrue(sim.archived(day("archiveFrom")))
        val rows = (fixture.require("amounts") as Json.Arr).items.map { item ->
            val (card,currency,amount) = (item as Json.Arr).items.map { it.rawText() }
            subscription.copy(owner = card,values = subscription.values + mapOf("currency" to currency,"amount" to amount))
        }
        val expected = (fixture.require("totals") as Json.Obj).fields.associate { it.first to it.second.rawText() }
        assertEquals(expected,labTotals(rows,YearMonth.from(anchor.plusMonths(1))))
    }

    @Test fun sharedBranchesAndLoopsNeverProveIndependence() {
        val tree = mapOf("s" to listOf("a","b"), "a" to listOf("c"), "b" to listOf("d"))
        assertTrue(labPaths("s",tree).disjoint(emptyMap()))
        assertFalse(labPaths("s",tree).disjoint(mapOf("c" to setOf("phone"),"d" to setOf("phone"))))
        assertFalse(labPaths("s",tree + ("b" to listOf("c"))).disjoint(emptyMap()))
        assertFalse(labPaths("s",tree + ("c" to listOf("s"))).disjoint(emptyMap()))
        assertTrue(labPaths("s",tree + ("c" to listOf("s"))).incomplete)
    }

    @Test fun forecastStaysAnchoredAndSeparatesCurrencies() {
        assertEquals(listOf("2028-02-29", "2028-03-31"),
            base.dates(first.plusDays(1), first.plusMonths(2)).map { it.toString() })
        fun other(amount: String, currency: String, owner: String = "card") =
            base.copy(owner = owner, values = base.values + mapOf("amount" to amount, "currency" to currency))
        val rows = listOf(base, other("0.01","CNY"), other("3.00","USD"), other("8.00","CNY","other"), base.copy(trash = true))
        assertEquals(mapOf("card/CNY" to "10.00", "card/USD" to "3.00", "other/CNY" to "8.00"),
            labTotals(rows,YearMonth.of(2028,2)))
        assertEquals(4, base.copy(values = base.values + ("cycle" to "每周"))
            .dates(first.plusDays(1), first.plusDays(28)).size)
        assertTrue(base.copy(values = base.values + ("end" to "2028-02-28"))
            .dates(first.plusDays(1),first.plusMonths(2)).isEmpty())
    }

    @Test fun datesOnlyExportIsPrivateAndStable() {
        val output = labCalendar(listOf(first, first), "20271230T120000Z")
        assertEquals(1, output.split("BEGIN:VEVENT").size - 1)
        assertContains(output,"DTEND;VALUE=DATE:20280201\r\n")
        assertFalse(output.contains("音乐"))
        assertTrue(output.endsWith("END:VCALENDAR\r\n"))
    }

    @Test fun nextYearUsesConfirmedScheduleAndLeavesMaintenanceIntact() {
        val db = JdbcSqliteDriver(":memory:")
        try {
            migrate(db, "2026-01-01T00:00:00.000Z")
            val graph = GraphRepository(db) { emptyList() }
            val lab = InventoryLabRepository(db, graph,
                File("../app/src/inventory/assets/inventory.json").readText())
            val card = graph.createManualNode(ManualNodeCreateRequest(NodeKind.PAYMENT_INSTRUMENT,"月末卡")).node.id
            val schedule = MaintenanceScheduleWrite("lab-bill",MaintenanceScheduleKind.CARD_BILLING_CHECKPOINT,
                MaintenanceCadenceWrite(MaintenanceCadenceKind.MONTHLY_DAY,dayOfMonth = 31,
                    overflowPolicy = MaintenanceOverflowPolicy.CLAMP_TO_LAST_DAY))
            graph.confirmMaintenanceSchedule(card,schedule)
            val firstRow = base.copy(owner = card)
            val secondRow = LabRow(card,"alias",mapOf("name" to "本地别名"))
            lab.replace(null,firstRow)
            lab.replace(null,secondRow)
            lab.reorder(listOf(secondRow, firstRow))
            val ordered = lab.list()
            assertEquals(listOf(secondRow.id,firstRow.id),ordered.map { it.id })
            assertFails { lab.reorder(listOf(firstRow,secondRow)) }
            assertEquals(listOf(first,LocalDate.parse("2028-02-29"),LocalDate.parse("2028-03-31")),
                lab.maintenanceDates(first,first.plusMonths(2)))
            graph.confirmMaintenanceSchedule(card,schedule.copy(state = MaintenanceScheduleState.PAUSED))
            assertTrue(lab.maintenanceDates(first,first.plusMonths(2)).isEmpty())
            assertEquals(ordered,lab.list())
        } finally { db.close() }
    }

    @Test fun concurrentEditsRestoreAndAliasConflicts() {
        val db = JdbcSqliteDriver(":memory:")
        try {
            migrate(db, "2026-01-01T00:00:00.000Z")
            val graph = GraphRepository(db) { emptyList() }
            val lab = InventoryLabRepository(db, graph,
                File("../app/src/inventory/assets/inventory.json").readText())
            val id = graph.createManualNode(ManualNodeCreateRequest(NodeKind.PAYMENT_INSTRUMENT, "测试卡")).node.id
            val row = base.copy(owner = id)
            lab.replace(null,row)
            assertFails { lab.replace(null,row.copy(id = "x",values = row.values + ("amount" to "-1"))) }
            assertFails { lab.replace(null,row.copy(values = row.values + ("key" to "no"))) }
            val deleted = row.copy(trash = true)
            lab.replace(row,deleted)
            assertFails { lab.replace(row,deleted) }
            lab.replace(deleted,row)
            assertEquals(row, lab.list().single())
            val phone = graph.createManualIdentityAnchor(ManualIdentityAnchorCreateRequest(
                IdentityAnchorSubtype.PHONE_NUMBER, "测试号码","5550100")).node.id
            val sim = LabRow(phone,"sim",mapOf("format" to "eSIM","carrier" to "测试","name" to "旅行",
                "auto" to "是","expires" to "2028-02-29","device" to "手机","slot" to "2"))
            lab.replace(null,sim)
            assertFails { lab.replace(null,sim.copy(id = java.util.UUID.randomUUID().toString())) }
            assertFalse(sim.archived(first.plusMonths(1)))
            assertTrue(sim.archived(first.plusMonths(1).plusDays(1)))
            assertContains(graph.nodeById(phone)!!.fieldsJson,"identity_anchor_profile")
            val alias = LabRow(id,"alias",mapOf("name" to "账单甲"))
            lab.replace(null,alias)
            assertFails { lab.replace(null, LabRow(id,"alias",alias.values)) }
            assertTrue(graph.dependencies().isEmpty())
        } finally { db.close() }
    }
}
