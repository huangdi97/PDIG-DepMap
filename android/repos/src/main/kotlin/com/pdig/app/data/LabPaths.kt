package com.pdig.app.data

data class LabPaths(val paths: List<List<String>>,val incomplete: Boolean) {
    fun disjoint(devices: Map<String,Set<String>>): Boolean {
        if (incomplete) return false
        val sets = paths.map { path -> path.drop(1).flatMap { id ->
            listOf("node/"+id) + devices[id].orEmpty().map { "device/"+it }
        }.toSet() }
        return sets.indices.any { i -> (0 until i).any { j -> sets[i].intersect(sets[j]).isEmpty() } }
    }
}

fun labPaths(start: String, adjacent: Map<String,List<String>>): LabPaths {
    val queue = ArrayDeque<List<String>>()
    queue.add(listOf(start))
    val result = mutableListOf<List<String>>()
    var count = 0
    var incomplete = false
    while (queue.isNotEmpty()) {
        val path = queue.removeFirst()
        val next = adjacent[path.last()].orEmpty().distinct()
        if (next.isEmpty() && path.size > 1) result.add(path)
        for (id in next) {
            if (++count > 512) return LabPaths(result,true)
            if (id in path || path.size >= 32) incomplete = true else queue.add(path+id)
        }
    }
    return LabPaths(result,incomplete)
}
