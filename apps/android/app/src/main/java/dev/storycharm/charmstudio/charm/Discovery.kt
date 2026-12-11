package dev.storycharm.charmstudio.charm

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull
import kotlin.coroutines.resume

/** Finds `storypin` (mDNS `_http._tcp`) on the home network. Returns its IPv4 address, or null: the parent can type the IP the charm shows. */
object Discovery {
    @Suppress("DEPRECATION")
    suspend fun find(ctx: Context, timeoutMs: Long = 8000): String? {
        val nsd = ctx.applicationContext.getSystemService(Context.NSD_SERVICE) as NsdManager
        return withTimeoutOrNull(timeoutMs) {
            suspendCancellableCoroutine { cont ->
                var listener: NsdManager.DiscoveryListener? = null
                fun stop() { try { listener?.let { nsd.stopServiceDiscovery(it) } } catch (_: Exception) {} }
                listener = object : NsdManager.DiscoveryListener {
                    override fun onServiceFound(s: NsdServiceInfo) {
                        if (!s.serviceName.startsWith("storypin", ignoreCase = true)) return
                        nsd.resolveService(s, object : NsdManager.ResolveListener {
                            override fun onResolveFailed(i: NsdServiceInfo, e: Int) {}
                            override fun onServiceResolved(i: NsdServiceInfo) {
                                val ip = i.host?.hostAddress ?: return
                                if (cont.isActive) { stop(); cont.resume(ip) }
                            }
                        })
                    }
                    override fun onServiceLost(s: NsdServiceInfo) {}
                    override fun onDiscoveryStarted(t: String) {}
                    override fun onDiscoveryStopped(t: String) {}
                    override fun onStartDiscoveryFailed(t: String, e: Int) { if (cont.isActive) cont.resume(null) }
                    override fun onStopDiscoveryFailed(t: String, e: Int) {}
                }
                nsd.discoverServices("_http._tcp.", NsdManager.PROTOCOL_DNS_SD, listener)
                cont.invokeOnCancellation { stop() }
            }
        }
    }
}
