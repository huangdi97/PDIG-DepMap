package com.pdig.uivnext.ui

/** Android UI vNext 工作区本地偏好；只影响表现与交互，不进入 Canonical / .depmap。 */
data class WorkspacePreferences(
    // 默认遮蔽：卡号尾号 / 有效期 / 年费一打开就是隐藏的，要看需要自己关掉。
    val privacyMask: Boolean = true,
    val reduceMotion: Boolean = false,
    val railExpanded: Boolean = true,
    val showUpcoming: Boolean = true,
)
