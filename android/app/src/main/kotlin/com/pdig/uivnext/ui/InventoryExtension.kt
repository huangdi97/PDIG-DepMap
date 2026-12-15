package com.pdig.uivnext.ui

import androidx.compose.runtime.Composable
import com.pdig.app.data.AppContainer
import com.pdig.uivnext.production.*

internal interface InventoryExtension {
    fun clear(context: android.content.Context)
    @Composable fun sync(container: AppContainer, snapshot: VNextProductionSnapshot, version: Int)
    @Composable fun entry(session: ProductionVNextSession, snapshot: VNextProductionSnapshot, container: AppContainer)
    @Composable fun aliases(container: AppContainer): Map<String,List<String>>
}
