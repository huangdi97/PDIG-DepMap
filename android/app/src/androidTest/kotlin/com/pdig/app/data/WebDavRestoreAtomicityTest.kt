package com.pdig.app.data

import android.content.Context
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.pdig.app.platform.AndroidSqliteDriver
import com.pdig.core.crypto.DepmapContainer
import com.pdig.core.schema.LATEST_SCHEMA_VERSION
import com.pdig.core.schema.migrate
import java.io.File
import java.time.Instant
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

/**
 * 契约 §8/§9 的设备侧证明：**一次失败的恢复不得破坏现有库**。
 *
 * 用真实的加密 SQLite 驱动（临时文件），先跑迁移装好 schema、导出一份合法容器，
 * 再用一份非法容器触发失败，然后断言库仍可导出、且解出的**明文载荷**与失败前逐字节相同。
 *
 * 注意比的是明文而不是容器字节：容器每次导出都带随机 nonce / salt，
 * 拿容器字符串做相等判断会与内容无关地失败（第一版就是这么写错的）。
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
                val before = payload(repository.exportBackup("container-pw"))

                val failure = runCatching { repository.restoreBackup("not-a-container", "container-pw") }
                assertTrue("非法容器必须失败，而不是静默成功", failure.isFailure)

                val after = payload(repository.exportBackup("container-pw"))
                assertArrayEquals("失败之后库内容必须与失败前一致", before, after)
            } finally {
                driver.close()
                file.delete()
            }
        }

    private fun payload(containerJson: String): ByteArray =
        DepmapContainer.openContainer(containerJson, "container-pw")
}
