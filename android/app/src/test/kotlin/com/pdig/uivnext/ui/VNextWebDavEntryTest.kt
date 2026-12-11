package com.pdig.uivnext.ui

import com.pdig.uivnext.model.VSection
import com.pdig.uivnext.model.VScreen
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * 「我的 WebDAV」必须真的能从 vNext 壳里进去。
 *
 * 背景：这一页原本只挂在 legacy `NavHost`（`Route.WEBDAV_SYNC`）上，而 vNext 壳把
 * `VScreen.SETTINGS` 换成了自己的设置页 —— 功能、凭据、契约测试全都在，入口却消失了。
 * 三条断言各自对应一个当时缺失的环节，任何一条退化，用户就再也点不到这一页。
 */
class VNextWebDavEntryTest {
    @Test
    fun `WebDAV 页属于设置分区`() {
        assertEquals(VSection.SETTINGS, VScreen.WEBDAV_SYNC.section)
    }

    @Test
    fun `设置入口在 WebDAV 页上保持选中`() {
        assertTrue(isEntrySelected(VScreen.SETTINGS, VScreen.WEBDAV_SYNC))
    }

    @Test
    fun `WebDAV 页属于需要安全窗口的页面`() {
        assertTrue(productionVNextRequiresSecureWindow(VScreen.WEBDAV_SYNC))
    }
}
