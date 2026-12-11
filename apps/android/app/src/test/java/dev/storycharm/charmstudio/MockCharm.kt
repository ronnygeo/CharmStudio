package dev.storycharm.charmstudio

import java.io.File
import java.net.Socket
import java.nio.file.Files

/** Starts firmware/tools/mock_charm.py on port 8082 (this app's port) with a temp store. */
class MockCharm(val pin: String = "123456", val port: Int = 8082) : AutoCloseable {
    val store: File = Files.createTempDirectory("mock-charm").toFile()
    private val proc: Process

    init {
        val script = File("../../../firmware/tools/mock_charm.py").canonicalFile
        require(script.isFile) { "mock_charm.py not found at $script" }
        proc = ProcessBuilder("python3", "-W", "ignore", script.path, "--port", "$port", "--pin", pin, "--store", store.path)
            .redirectErrorStream(true).redirectOutput(File("/dev/null")).start()
        val end = System.currentTimeMillis() + 10_000
        while (true) {
            try { Socket("127.0.0.1", port).close(); break } catch (e: Exception) {
                check(proc.isAlive) { "mock charm exited" }
                check(System.currentTimeMillis() < end) { "mock charm did not start" }
                Thread.sleep(100)
            }
        }
    }

    override fun close() { proc.destroy(); proc.waitFor(); store.deleteRecursively() }
}
