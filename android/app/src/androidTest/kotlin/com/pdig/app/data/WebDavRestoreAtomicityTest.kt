package com.pdig.app.data

import android.content.Context
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.pdig.app.platform.AndroidSqliteDriver
import com.pdig.core.schema.LATEST_SCHEMA_VERSION
import com.pdig.core.schema.migrate
import java.io.File
import java.time.Instant
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

/**
 * 契约 §8/§9 的设备侧证明：**一次失败的恢复不得破坏现有库**。
 *
 * 用真实的加密 SQLite 驱动（临时文件），先跑一次迁移把 schema 装好、导出一份合法容器，
 * 再用一份非法容器触发失败，然后断言库仍可导出且内容与失败前逐字节相同 ——
 * 这是"原子性"能在这个层面给出的最强证据。
 */
@RunWith(AndroidJUnit4::class)
class WebDavRestoreAtomicityTest {
    private val context: Context = InstrumentationRegistry.getInstrumentation().targetContext

    @Test
    fun `失败的恢复不得破坏现有库`() =
        runBlocking {
            val file = File(context.cacheDir, "webdav-atomic-${System.nanoTime()}.db")
            val driver = AndroidSqliteDriver.open(file, "db-passphrase")
            try {
                migrate(driver, Instant.now().toString(), targetVersion = LATEST_SCHEMA_VERSION)

                val repository = BackupRepository(driver)
                val before = repository.exportBackup("container-pw")

                val failure = runCatching { repository.restoreBackup("not-a-container", "container-pw") }
                assertTrue("非法容器必须失败，而不是静默成功", failure.isFailure)

                val after = repository.exportBackup("container-pw")
                assertEquals("失败之后库必须仍可导出，且内容与失败前一致", before, after)
            } finally {
                driver.close()
                file.delete()
            }
        }
}
