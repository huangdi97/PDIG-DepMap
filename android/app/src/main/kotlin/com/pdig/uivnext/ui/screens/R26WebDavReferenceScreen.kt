package com.pdig.uivnext.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.pdig.uivnext.model.MediaBreakpoint
import com.pdig.uivnext.theme.PdigV2Colors
import com.pdig.uivnext.theme.VRadius

/**
 * R26 自备 WebDAV（预览构建说明页）。
 *
 * 预览构建不连网、也没有端点与凭据，所以这里**不伪造**一个能用但其实是假的同步页：
 * 只说清楚产品构建里这一页是什么、规则是什么。真正的实现在
 * `com.pdig.app.ui.screens.WebDavSyncContent`，只在 production 构建里可达。
 */
@Composable
internal fun R26WebDavReferenceScreen(breakpoint: MediaBreakpoint) {
    val maxWidth = when (breakpoint) {
        MediaBreakpoint.COMPACT -> 640.dp
        MediaBreakpoint.MEDIUM -> 820.dp
        MediaBreakpoint.EXPANDED -> 940.dp
    }

    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
        Column(
            Modifier
                .fillMaxWidth()
                .widthIn(max = maxWidth)
                .verticalScroll(rememberScrollState())
                .padding(PaddingValues(horizontal = 16.dp, vertical = 18.dp))
                .testTag("pdig.uivnext.webdav.reference"),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(
                "我的 WebDAV",
                color = PdigV2Colors.TextPrimary,
                fontSize = 23.sp,
                fontWeight = FontWeight.Bold,
            )
            Text(
                "把加密备份放到你自己的网盘。这个预览构建不连网，也没有端点与凭据；" +
                    "产品构建里同一个入口打开可用的同步页。",
                color = PdigV2Colors.TextSecondary,
                fontSize = 12.sp,
            )

            WebDavRule("只上传已加密的 .depmap 容器", "与手工导出逐字节相同，云端看不到明文。")
            WebDavRule("只在你点击时发生", "没有后台任务、没有自动重试、没有开机自启。")
            WebDavRule("冲突与旧版本一律先问你", "本地与云端都变了时不合并，旧副本默认拒绝。")

            Surface(
                modifier = Modifier.fillMaxWidth(),
                color = PdigV2Colors.PrimarySoft.copy(alpha = 0.62f),
                shape = RoundedCornerShape(VRadius.Lg),
            ) {
                Text(
                    "端点只由你填写：不预置网盘、不内置域名、不推荐服务商。",
                    Modifier.padding(13.dp),
                    color = PdigV2Colors.TextSecondary,
                    fontSize = 10.sp,
                )
            }
        }
    }
}

@Composable
private fun WebDavRule(
    title: String,
    body: String,
) {
    Surface(
        modifier = Modifier.fillMaxWidth(),
        color = PdigV2Colors.Surface,
        shape = RoundedCornerShape(VRadius.Lg),
        border = BorderStroke(1.dp, PdigV2Colors.BorderSubtle),
    ) {
        Column(
            Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(5.dp),
        ) {
            Text(title, color = PdigV2Colors.TextPrimary, fontSize = 13.sp, fontWeight = FontWeight.Bold)
            Text(body, color = PdigV2Colors.TextSecondary, fontSize = 10.sp)
        }
    }
}
