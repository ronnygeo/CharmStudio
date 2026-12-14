package dev.storycharm.charmstudio.charm

import android.annotation.SuppressLint
import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.net.wifi.WifiNetworkSpecifier
import android.os.Build
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull
import dev.storycharm.charmstudio.ble.LinkInfo
import javax.net.SocketFactory
import kotlin.coroutines.resume

/** Where charm HTTP goes: an address, its PIN, and the sockets to use (bound to one network). [close] undoes whatever opened it. */
class Route(val host: String, val pin: String, val sockets: SocketFactory = SocketFactory.getDefault(), val port: Int = 80, val close: () -> Unit = {})

class JoinRefused(val info: LinkInfo, why: String) : Exception(why)

/** Joins the charm's own access point for one transfer, without taking the phone off its normal internet. */
class DirectLink(private val ctx: Context) {
    private val cm = ctx.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager

    /** True when the phone is on Wi-Fi now (so the charm's home Wi-Fi is worth trying). */
    fun phoneOnWifi(): Boolean {
        val n = cm.activeNetwork ?: return false
        return cm.getNetworkCapabilities(n)?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true
    }

    /** Join [info]'s network. Throws [JoinRefused] when Android declines or the join times out; the UI then offers the manual way. */
    // WHY a minute: it includes reading Android's "Connect to device?" question. 25 s ran out while it was still open.
    @SuppressLint("NewApi")
    suspend fun join(info: LinkInfo, timeoutMs: Long = 60_000): Pair<Network, () -> Unit> {
        if (Build.VERSION.SDK_INT < 29) throw JoinRefused(info, "This Android version cannot join it automatically.")
        val spec = WifiNetworkSpecifier.Builder().setSsid(info.ssid).setWpa2Passphrase(info.pass).build()
        val req = NetworkRequest.Builder().addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
            .removeCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET).setNetworkSpecifier(spec).build()
        var cb: ConnectivityManager.NetworkCallback? = null
        val net = withTimeoutOrNull(timeoutMs) {
            suspendCancellableCoroutine<Network?> { c ->
                cb = object : ConnectivityManager.NetworkCallback() {
                    override fun onAvailable(n: Network) { if (c.isActive) c.resume(n) }
                    override fun onUnavailable() { if (c.isActive) c.resume(null) }
                }
                cm.requestNetwork(req, cb!!)
                c.invokeOnCancellation { try { cm.unregisterNetworkCallback(cb!!) } catch (_: Exception) {} }
            }
        }
        if (net == null) { cb?.let { try { cm.unregisterNetworkCallback(it) } catch (_: Exception) {} }; throw JoinRefused(info, "The phone did not join ${info.ssid}.") }
        return net to { try { cm.unregisterNetworkCallback(cb!!) } catch (_: Exception) {} }
    }

    fun routeFor(info: LinkInfo, net: Network, release: () -> Unit, linkOff: () -> Unit) =
        Route(info.ip, info.pin, net.socketFactory) { linkOff(); release() }
}
