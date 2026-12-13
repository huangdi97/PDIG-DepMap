package com.pdig.uivnext.ui

import com.pdig.uivnext.model.VScreen
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * 默认遮蔽 + 遮蔽不伪装成记录缺失。
 *
 * 这两条一起才有意义：只默认开启，却把「未记录」显示成「已遮蔽」，等于凭空制造了一个
 * "我们知道但不告诉你"的事实；只做遮蔽不默认开启，则等于默认把敏感信息摊在屏幕上。
 */
class SensitiveTextTest {
    @Test
    fun theSwitchGatesMasking() {
        val app = VAppState(initialScreen = VScreen.NOW)
        app.privacyMask = true
        assertEquals("••••", sensitiveTail("8823", app.privacyMask))
        app.privacyMask = false
        assertEquals("8823", sensitiveTail("8823", app.privacyMask))
    }

    @Test
    fun last4IsMaskedWhenEnabled() {
        assertEquals("••••", sensitiveTail("8823", masked = true))
        assertEquals("8823", sensitiveTail("8823", masked = false))
    }

    @Test
    fun missingDataStaysMissingEvenWhenMasked() {
        assertEquals("未记录", sensitiveTail(null, masked = true))
        assertEquals("未记录", sensitiveTail("", masked = true))
        assertEquals("未记录", sensitiveExpiry(null, masked = true))
        assertEquals("未记录", sensitiveMoney(null, masked = true))
    }

    @Test
    fun expiryAndMoneyAreMaskedWithoutLeakingTheValue() {
        assertEquals("有效期已遮蔽", sensitiveExpiry("2028-04", masked = true))
        assertEquals("金额已遮蔽", sensitiveMoney("HK$1,800 / 年", masked = true))

        assertEquals("2028-04", sensitiveExpiry("2028-04", masked = false))
        assertEquals("HK$1,800 / 年", sensitiveMoney("HK$1,800 / 年", masked = false))
    }
}
