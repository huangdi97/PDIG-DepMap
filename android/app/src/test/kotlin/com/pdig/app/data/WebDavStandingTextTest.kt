package com.pdig.app.data

import com.pdig.core.sync.RemoteStanding
import java.time.Instant
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * 这些话不能含糊：说错一句，用户就会把「本机记录」当成「云端现状」。
 *
 * 尤其是弱校验与"从未上传"两种情形 —— 它们最容易被人顺手写成「一致」或「未同步」。
 */
class WebDavStandingTextTest {
    @Test
    fun `云端没有对象时不得说成同步成功`() {
        val text = WebDavStandingText.format(RemoteStanding.Absent)
        assertTrue(text.contains("没有这个对象"))
    }

    @Test
    fun `一致时明确是 ETag 一致`() {
        val text = WebDavStandingText.format(RemoteStanding.MatchesLastUpload("\"v7\""))
        assertTrue(text.contains("就是本机上次推送的那一版"))
    }

    @Test
    fun `本机推过且云端变了时带上远端修改时间`() {
        val text =
            WebDavStandingText.format(
                RemoteStanding.DiffersFromRecord(
                    remoteEtag = "\"v8\"",
                    lastModified = Instant.parse("2026-12-11T08:00:00Z"),
                    everUploadedFromThisDevice = true,
                ),
            )
        assertTrue(text.contains("另一版"))
        assertTrue(text.contains("云端修改于"))
        assertTrue(text.contains("不会直接覆盖"))
    }

    @Test
    fun `从未上传过时不得说成同步失败`() {
        val text =
            WebDavStandingText.format(
                RemoteStanding.DiffersFromRecord("\"x\"", null, everUploadedFromThisDevice = false),
            )
        assertTrue(text.contains("不是这台设备推的"))
    }

    @Test
    fun `弱校验不得被当作一致`() {
        val text = WebDavStandingText.format(RemoteStanding.CannotCompareWeakEtag)
        assertEquals(true, text.contains("判断不了"))
        assertEquals(false, text.contains("就是本机上次推送的那一版"))
    }
}
