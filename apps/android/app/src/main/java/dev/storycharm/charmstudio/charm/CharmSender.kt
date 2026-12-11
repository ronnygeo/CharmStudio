package dev.storycharm.charmstudio.charm

import java.io.File
import java.util.TimeZone

data class SendPlan(
    val local: Map<String, String>, val there: Map<String, String>,
    val send: List<String>, val gone: List<String>, val sendBytes: Long,
    val info: CharmInfo, val full: Boolean, val problem: String?,
) { val same get() = local.size - send.size }

data class SendProgress(val step: String, val fileIndex: Int, val fileCount: Int, val bytesDone: Long, val bytesTotal: Long)

/** push.py, on the phone: manifest diff, deletions (full pack only), changed files, `/manifest.txt` last, then the clock. */
class CharmSender(private val api: CharmHttp, private val root: File, private val full: Boolean) {

    private fun cluster(bytes: Long) = (bytes + 4095) / 4096 * 4096

    fun plan(): SendPlan {
        val info = api.info()
        val local = Manifest.local(root)
        val there = api.manifest()
        val send = local.filter { (p, h) -> there[p] != h }.keys.toList()
        val gone = if (full) there.keys.filter { it !in local } else emptyList()
        val sizeOf = { p: String -> File(root, p.substring(1)).length() }
        val sendBytes = send.sumOf(sizeOf)
        val bad = local.keys.firstOrNull { it.length >= 40 || it.contains("..") }
        // Files that replace ones already there give their space back first; their old size is taken as the new one.
        val reclaim = send.filter { it in there }.sumOf { cluster(sizeOf(it)) }
        val need = send.sumOf { cluster(sizeOf(it)) }
        val problem = when {
            local.isEmpty() -> "The build has no files."
            bad != null -> "The charm cannot store $bad (paths must be under 40 characters)."
            info.total > 0 && need - reclaim > info.free -> "Not enough room on the charm: needs ${need - reclaim} bytes more, ${info.free} free."
            else -> null
        }
        return SendPlan(local, there, send, gone, sendBytes, info, full, problem)
    }

    /** Runs [plan]. Safe to run again after any failure: the manifest goes last, so a broken send is redone in full. */
    fun run(plan: SendPlan, onProgress: (SendProgress) -> Unit) {
        require(plan.problem == null) { plan.problem!! }
        val count = plan.send.size
        var done = 0L
        onProgress(SendProgress("Tidying", 0, count, 0, plan.sendBytes))
        plan.gone.forEach { api.delete(it) }
        plan.send.forEachIndexed { i, p ->
            val f = File(root, p.substring(1))
            val base = done
            onProgress(SendProgress(p, i + 1, count, done, plan.sendBytes))
            api.upload(p, f) { sent -> onProgress(SendProgress(p, i + 1, count, base + sent, plan.sendBytes)) }
            done += f.length()
        }
        // A partial pack leaves the charm's other files as they are.
        val merged = if (plan.full) plan.local else LinkedHashMap(plan.there).apply { putAll(plan.local) }
        onProgress(SendProgress("Finishing", count, count, done, plan.sendBytes))
        api.upload("/manifest.txt", Manifest.render(merged).toByteArray())
        val now = System.currentTimeMillis()
        api.clock(now / 1000, TimeZone.getDefault().getOffset(now) / 1000)
    }
}
