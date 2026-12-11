package dev.storycharm.charmstudio.charm

import kotlinx.coroutines.flow.first
import kotlinx.coroutines.withTimeoutOrNull
import dev.storycharm.charmstudio.ble.BleProtocol
import dev.storycharm.charmstudio.ble.BleState
import dev.storycharm.charmstudio.ble.CharmBle
import dev.storycharm.charmstudio.ble.LinkInfo
import dev.storycharm.charmstudio.ble.Path

/** Opens the way to the charm for one transfer (contract 3a): home Wi-Fi when it is the faster path, else the direct link. */
class Transfer(private val ble: CharmBle, private val direct: DirectLink) {

    suspend fun open(dest: Dest): Route = when (dest) {
        is Dest.Manual -> Route(dest.host, dest.pin)
        Dest.Auto -> {
            if (ble.state.value != BleState.Connected) throw CharmException("Connect to your charm first: tap Find my charm.")
            val path = Path.choose(ble.status.value, direct.phoneOnWifi())
            (if (path == Path.Home) home() else null) ?: link()
        }
    }

    /** `update on` joins the charm to home Wi-Fi. Null (use the direct link) when it cannot, or the phone cannot reach it. */
    private suspend fun home(): Route? {
        val r = ble.call(BleProtocol.updateOn(true), 25_000)
        if (r is BleProtocol.Reply.Err) return null
        val st = withTimeoutOrNull(25_000) { ble.status.first { it?.updateOpen == true } } ?: return null
        val route = Route(st.ip!!, st.pin!!) { ble.send(BleProtocol.updateOn(false)) }
        return try { CharmHttp(route.host, route.pin).info(); route } catch (e: Exception) { route.close(); null }
    }

    private suspend fun link(): Route {
        val r = ble.call(BleProtocol.LINK_ON, 20_000)
        val info = (r as? BleProtocol.Reply.Ok)?.payload?.let(LinkInfo::parse)
            ?: throw CharmException("The charm would not open its link" + ((r as? BleProtocol.Reply.Err)?.let { ": ${it.reason}" } ?: "."))
        val (net, release) = direct.join(info)
        return direct.routeFor(info, net, release) { ble.send(BleProtocol.LINK_OFF) }
    }
}
