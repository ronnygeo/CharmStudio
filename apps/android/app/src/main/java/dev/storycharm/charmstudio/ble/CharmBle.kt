package dev.storycharm.charmstudio.ble

import dev.storycharm.charmstudio.CharmApp

import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattDescriptor
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.bluetooth.BluetoothStatusCodes
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanFilter
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.ParcelUuid
import android.util.Log
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.util.ArrayDeque

sealed interface BleState {
    data object Idle : BleState
    data object Scanning : BleState
    data object Connecting : BleState
    /** The phone's own dialog asks for the 6-digit passkey the charm shows. */
    data object Bonding : BleState
    data object Connected : BleState
    data class Failed(val why: String) : BleState
}

/** BLE central for the `StoryCharm` service (contract 3). */
@SuppressLint("MissingPermission")   // the UI asks for BLUETOOTH_SCAN / CONNECT before calling in
class CharmBle(context: Context) {
    private val app = context.applicationContext
    private val main = Handler(Looper.getMainLooper())
    private val _state = MutableStateFlow<BleState>(BleState.Idle)
    private val _status = MutableStateFlow<CharmStatus?>(null)
    private val _reply = MutableStateFlow<BleProtocol.Reply?>(null)
    private val _now = MutableStateFlow<NowPlaying?>(null)
    /** What the charm shows right now (null on firmware without the `now` characteristic). */
    val now: StateFlow<NowPlaying?> = _now.asStateFlow()
    val state: StateFlow<BleState> = _state.asStateFlow()
    val status: StateFlow<CharmStatus?> = _status.asStateFlow()
    val lastReply: StateFlow<BleProtocol.Reply?> = _reply.asStateFlow()

    private var gatt: BluetoothGatt? = null
    private var device: BluetoothDevice? = null
    private var cmd: BluetoothGattCharacteristic? = null
    private var stat: BluetoothGattCharacteristic? = null
    private val ops = ArrayDeque<() -> Boolean>()
    private var busy = false
    private var receiverOn = false

    private val adapter: BluetoothAdapter? get() = (app.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager).adapter

    /** A charm in range. [bonded] ones connect by themselves. */
    data class Nearby(val address: String, val name: String, val rssi: Int, val bonded: Boolean)

    private val _nearby = MutableStateFlow<List<Nearby>>(emptyList())
    val nearby: StateFlow<List<Nearby>> = _nearby.asStateFlow()
    private val seen = HashMap<String, Triple<BluetoothDevice, Int, Long>>()   // device, rssi, last seen ms
    private val _replies = MutableSharedFlow<BleProtocol.Reply>(extraBufferCapacity = 16)

    /** Connect straight to a charm this phone is already bonded with. False: nothing bonded, so scan and let the parent pick. */
    fun autoConnect(): Boolean {
        val a = adapter
        if (a == null || !a.isEnabled) { _state.value = BleState.Failed("Bluetooth is off."); return true }
        val known = a.bondedDevices.firstOrNull { it.name == BleProtocol.DEVICE_NAME } ?: return false
        disconnect(keepState = true); open(known); return true
    }

    /** Live list of charms by signal, nearest first, until [stopScan]. */
    fun startScan() {
        val a = adapter
        if (a == null || !a.isEnabled) { _state.value = BleState.Failed("Bluetooth is off."); return }
        val s = a.bluetoothLeScanner ?: run { _state.value = BleState.Failed("Bluetooth scanning is not available."); return }
        synchronized(seen) { seen.clear() }; _nearby.value = emptyList(); _state.value = BleState.Scanning
        s.startScan(listOf(ScanFilter.Builder().setServiceUuid(ParcelUuid(BleProtocol.SERVICE)).build()),
            ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build(), scan)
        scanning = true
    }

    private var scanning = false

    fun connectTo(address: String) {
        val d = synchronized(seen) { seen[address]?.first } ?: adapter?.getRemoteDevice(address) ?: return
        stopScan(); disconnect(keepState = true); open(d)
    }

    private val scan = object : ScanCallback() {
        override fun onScanResult(type: Int, r: ScanResult) {
            synchronized(seen) { seen[r.device.address] = Triple(r.device, r.rssi, System.currentTimeMillis()) }
            publish()
        }
        override fun onScanFailed(code: Int) { _state.value = BleState.Failed("Scan failed ($code).") }
    }

    private fun publish() {
        val now = System.currentTimeMillis()
        val l = synchronized(seen) {
            seen.values.removeAll { now - it.third > 10_000 }
            seen.values.map { (d, rssi, _) -> Nearby(d.address, "${BleProtocol.DEVICE_NAME} ${d.address.takeLast(5).replace(":", "")}", rssi, d.bondState == BluetoothDevice.BOND_BONDED) }
        }
        _nearby.value = l.sortedByDescending { it.rssi }
    }

    fun stopScan() { if (scanning) { try { adapter?.bluetoothLeScanner?.stopScan(scan) } catch (_: Exception) {}; scanning = false } }

    /** Send [command] and wait for the charm's reply to it (matched by command word). */
    suspend fun call(command: String, timeoutMs: Long = 15_000): BleProtocol.Reply = kotlinx.coroutines.withTimeout(timeoutMs) {
        kotlinx.coroutines.coroutineScope {
            val word = command.substringBefore(' ')
            val d = async(start = kotlinx.coroutines.CoroutineStart.UNDISPATCHED) { _replies.first { it.cmd == word } }
            if (!send(command)) throw IllegalStateException("Not connected to the charm.")
            d.await()
        }
    }

    private fun open(d: BluetoothDevice) {
        device = d
        _state.value = BleState.Connecting
        if (!receiverOn) {
            val f = IntentFilter(BluetoothDevice.ACTION_BOND_STATE_CHANGED)
            // GOT (2026-12-14): NOT_EXPORTED drops this broadcast (the Bluetooth service is not the system's own user), so the
            // first pairing never ended in the app. EXPORTED is safe: only the system may send this action.
            if (Build.VERSION.SDK_INT >= 33) app.registerReceiver(bond, f, Context.RECEIVER_EXPORTED) else app.registerReceiver(bond, f)
            receiverOn = true
        }
        gatt = d.connectGatt(app, false, cb, BluetoothDevice.TRANSPORT_LE)
    }

    private val bond = object : BroadcastReceiver() {
        override fun onReceive(c: Context, i: Intent) {
            val d: BluetoothDevice? = if (Build.VERSION.SDK_INT >= 33) i.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE, BluetoothDevice::class.java)
                else @Suppress("DEPRECATION") i.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE)
            if (d?.address != device?.address) return
            when (i.getIntExtra(BluetoothDevice.EXTRA_BOND_STATE, -1)) {
                BluetoothDevice.BOND_BONDED -> main.postDelayed({ gatt?.discoverServices() }, 600)
                BluetoothDevice.BOND_NONE -> if (_state.value == BleState.Bonding) fail("Pairing was cancelled or the passkey was wrong.")
            }
        }
    }

    private fun fail(why: String) { Log.w(TAG, why); _state.value = BleState.Failed(why); closeGatt() }

    fun disconnect() = disconnect(keepState = false)

    private fun disconnect(keepState: Boolean) {
        stopScan(); closeGatt()
        if (receiverOn) { try { app.unregisterReceiver(bond) } catch (_: Exception) {}; receiverOn = false }
        if (!keepState) { _state.value = BleState.Idle; _status.value = null }
    }

    private var timeSent = false

    private fun closeGatt() {
        timeSent = false
        main.removeCallbacksAndMessages(null)
        gatt?.let { try { it.disconnect(); it.close() } catch (_: Exception) {} }
        gatt = null; cmd = null; stat = null
        synchronized(ops) { ops.clear(); busy = false }
    }

    /** Send one command line; the charm answers on the reply characteristic. */
    fun send(command: String): Boolean {
        val bytes = BleProtocol.encode(command)
        val c = cmd ?: return false
        enqueue {
            val g = gatt ?: return@enqueue false
            if (Build.VERSION.SDK_INT >= 33) g.writeCharacteristic(c, bytes, BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT) == BluetoothStatusCodes.SUCCESS
            else @Suppress("DEPRECATION") run { c.writeType = BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT; c.value = bytes; g.writeCharacteristic(c) }
        }
        return true
    }

    private fun enqueue(op: () -> Boolean) { synchronized(ops) { ops.add(op) }; pump() }

    private fun pump() {
        val op = synchronized(ops) { if (busy) return; ops.poll()?.also { busy = true } } ?: return
        if (!op()) { synchronized(ops) { busy = false }; pump() }
    }

    private fun opDone() { synchronized(ops) { busy = false }; pump() }

    private val cb = object : BluetoothGattCallback() {
        override fun onConnectionStateChange(g: BluetoothGatt, st: Int, newState: Int) {
            if (newState == BluetoothProfile.STATE_CONNECTED) {
                val d = g.device
                if (d.bondState == BluetoothDevice.BOND_BONDED) main.postDelayed({ g.discoverServices() }, 300)
                else { _state.value = BleState.Bonding; if (!d.createBond()) fail("Could not start pairing.") }
            } else if (newState == BluetoothProfile.STATE_DISCONNECTED && gatt != null) {
                if (_state.value == BleState.Connected || _state.value == BleState.Connecting) fail("The charm went away.")
                else if (st != 0 && _state.value != BleState.Bonding) fail("Could not connect ($st).")
            }
        }

        override fun onServicesDiscovered(g: BluetoothGatt, st: Int) {
            val s = g.getService(BleProtocol.SERVICE)
            if (st != BluetoothGatt.GATT_SUCCESS || s == null) { fail("That device is not a story charm."); return }
            cmd = s.getCharacteristic(BleProtocol.COMMAND); stat = s.getCharacteristic(BleProtocol.STATUS)
            if (cmd == null || stat == null) { fail("The charm's Bluetooth service is incomplete."); return }
            g.requestMtu(185)
        }

        override fun onMtuChanged(g: BluetoothGatt, mtu: Int, st: Int) {
            val s = g.getService(BleProtocol.SERVICE)
            for (u in listOf(BleProtocol.STATUS, BleProtocol.REPLY, BleProtocol.NOW)) s.getCharacteristic(u)?.let { c -> enqueue { subscribe(g, c) } }
            enqueue { g.readCharacteristic(stat) }
            _state.value = BleState.Connected
        }

        private fun subscribe(g: BluetoothGatt, c: BluetoothGattCharacteristic): Boolean {
            g.setCharacteristicNotification(c, true)
            val d = c.getDescriptor(BleProtocol.CCCD) ?: return false
            val v = BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE
            return if (Build.VERSION.SDK_INT >= 33) g.writeDescriptor(d, v) == BluetoothStatusCodes.SUCCESS
            else @Suppress("DEPRECATION") run { d.value = v; g.writeDescriptor(d) }
        }

        override fun onDescriptorWrite(g: BluetoothGatt, d: BluetoothGattDescriptor, st: Int) = opDone()
        override fun onCharacteristicWrite(g: BluetoothGatt, c: BluetoothGattCharacteristic, st: Int) {
            if (st != BluetoothGatt.GATT_SUCCESS) _reply.value = BleProtocol.Reply.Err("write", "status $st")
            opDone()
        }

        override fun onCharacteristicRead(g: BluetoothGatt, c: BluetoothGattCharacteristic, value: ByteArray, st: Int) {
            if (st == BluetoothGatt.GATT_SUCCESS) got(c, value)
            opDone()
        }
        @Suppress("OVERRIDE_DEPRECATION", "DEPRECATION")
        override fun onCharacteristicRead(g: BluetoothGatt, c: BluetoothGattCharacteristic, st: Int) {
            if (Build.VERSION.SDK_INT < 33) { if (st == BluetoothGatt.GATT_SUCCESS) got(c, c.value ?: ByteArray(0)); opDone() }
        }

        override fun onCharacteristicChanged(g: BluetoothGatt, c: BluetoothGattCharacteristic, value: ByteArray) = got(c, value)
        @Suppress("OVERRIDE_DEPRECATION", "DEPRECATION")
        override fun onCharacteristicChanged(g: BluetoothGatt, c: BluetoothGattCharacteristic) {
            if (Build.VERSION.SDK_INT < 33) got(c, c.value ?: ByteArray(0))
        }
    }

    private fun got(c: BluetoothGattCharacteristic, v: ByteArray) {
        when (c.uuid) {
            BleProtocol.STATUS -> CharmStatus.parse(v)?.let {
                _status.value = it
                CharmApp.graph.batteryLog.record(it)
                CharmApp.graph.lowBattery.seen(it)
                // Set the charm's clock once per connection, on the first status the encrypted link delivers:
                // a charm that restarted or lost its date is right again the moment a phone connects.
                if (!timeSent) {
                    val now = System.currentTimeMillis()
                    timeSent = send(BleProtocol.time(now / 1000, java.util.TimeZone.getDefault().getOffset(now) / 1000))
                }
            }
            BleProtocol.REPLY -> BleProtocol.parseReply(v)?.let { _reply.value = it; _replies.tryEmit(it) }
            BleProtocol.NOW -> NowPlaying.parse(v, android.os.SystemClock.elapsedRealtime())?.let { _now.value = it }
        }
    }

    companion object { private const val TAG = "CharmBle" }
}
