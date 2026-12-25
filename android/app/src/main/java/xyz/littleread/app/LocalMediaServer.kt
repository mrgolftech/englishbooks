package xyz.littleread.app

import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.File
import java.io.OutputStream
import java.io.RandomAccessFile
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.security.SecureRandom
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

class LocalMediaServer(
    private val resolveFile: (kind: String, key: String) -> ResolvedMedia?,
) {
    data class ResolvedMedia(val file: File, val mimeType: String)

    companion object {
        private val PATH_REGEX = Regex("^/([0-9a-f]+)/([a-z0-9_-]+)/([a-zA-Z0-9._-]+)$")
    }

    private val token: String = ByteArray(16).apply { SecureRandom().nextBytes(this) }
        .joinToString("") { "%02x".format(it) }
    private val running = AtomicBoolean(false)
    private val lock = Any()
    private val clientPool = Executors.newCachedThreadPool { r ->
        Thread(r, "lr-media-conn").apply { isDaemon = true }
    }

    @Volatile
    private var serverSocket: ServerSocket? = null

    init {
        ensureStarted()
    }

    fun ensureStarted(): Int {
        val current = serverSocket
        if (running.get() && current != null && !current.isClosed) return current.localPort
        synchronized(lock) {
            val cur = serverSocket
            if (running.get() && cur != null && !cur.isClosed) return cur.localPort
            val ss = ServerSocket(0, 16, InetAddress.getByName("127.0.0.1"))
            serverSocket = ss
            running.set(true)
            Thread({ acceptLoop(ss) }, "lr-media-accept").apply {
                isDaemon = true
                start()
            }
            return ss.localPort
        }
    }

    fun urlFor(kind: String, key: String): String {
        val port = ensureStarted()
        return "http://127.0.0.1:$port/$token/$kind/$key"
    }

    private fun acceptLoop(ss: ServerSocket) {
        while (running.get() && !ss.isClosed) {
            try {
                val client = ss.accept()
                clientPool.execute { handleClient(client) }
            } catch (_: Throwable) {
                if (!running.get() || ss.isClosed) break
            }
        }
    }

    private fun handleClient(socket: Socket) {
        try {
            socket.soTimeout = 15_000
            socket.tcpNoDelay = true
            val input = BufferedInputStream(socket.getInputStream())
            val out = BufferedOutputStream(socket.getOutputStream(), 65536)
            val requestLine = readLine(input) ?: return
            val parts = requestLine.split(' ')
            if (parts.size < 2) {
                sendSimple(out, 400, "Bad Request")
                return
            }
            val method = parts[0].uppercase()
            val rawPath = parts[1].substringBefore('?')
            val headers = HashMap<String, String>()
            var lineCount = 0
            while (lineCount < 64) {
                val line = readLine(input) ?: break
                if (line.isEmpty()) break
                val colon = line.indexOf(':')
                if (colon > 0) headers[line.substring(0, colon).trim().lowercase()] = line.substring(colon + 1).trim()
                lineCount++
            }
            val m = PATH_REGEX.matchEntire(rawPath)
            if (m == null || m.groupValues[1] != token) {
                sendSimple(out, 404, "Not Found")
                return
            }

            if (method == "OPTIONS") {
                val resp = "HTTP/1.1 204 No Content\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, HEAD, OPTIONS\r\nAccess-Control-Allow-Headers: Range\r\nConnection: close\r\n\r\n"
                out.write(resp.toByteArray(Charsets.US_ASCII))
                out.flush()
                return
            }
            if (method != "GET" && method != "HEAD") {
                sendSimple(out, 405, "Method Not Allowed")
                return
            }

            val resolved = resolveFile(m.groupValues[2], m.groupValues[3])
            val file = resolved?.file
            if (resolved == null || file == null || !file.exists() || file.length() <= 0L) {
                sendSimple(out, 404, "Not Found")
                return
            }

            val fileLen = file.length()
            val rangeHeader = headers["range"]
            var start = 0L
            var end = fileLen - 1L
            var isPartial = false

            if (!rangeHeader.isNullOrBlank() && rangeHeader.startsWith("bytes=", ignoreCase = true)) {
                val spec = rangeHeader.substring(6).substringBefore(',').trim()
                val dash = spec.indexOf('-')
                if (dash < 0) {
                    sendRangeNotSatisfiable(out, fileLen)
                    return
                }
                val startStr = spec.substring(0, dash).trim()
                val endStr = spec.substring(dash + 1).trim()
                if (startStr.isEmpty()) {
                    val suffix = endStr.toLongOrNull()
                    if (suffix == null || suffix <= 0L) {
                        sendRangeNotSatisfiable(out, fileLen)
                        return
                    }
                    start = (fileLen - suffix).coerceAtLeast(0L)
                } else {
                    val s = startStr.toLongOrNull()
                    if (s == null) {
                        sendRangeNotSatisfiable(out, fileLen)
                        return
                    }
                    start = s
                    end = (endStr.toLongOrNull() ?: (fileLen - 1L)).coerceAtMost(fileLen - 1L)
                }
                if (start < 0L || start >= fileLen || start > end) {
                    sendRangeNotSatisfiable(out, fileLen)
                    return
                }
                isPartial = true
            }

            val contentLen = end - start + 1L
            val headerBlock = buildString {
                append(if (isPartial) "HTTP/1.1 206 Partial Content\r\n" else "HTTP/1.1 200 OK\r\n")
                append("Content-Type: ${resolved.mimeType}\r\n")
                append("Accept-Ranges: bytes\r\n")
                if (isPartial) append("Content-Range: bytes $start-$end/$fileLen\r\n")
                append("Content-Length: $contentLen\r\n")
                append("Cache-Control: no-store\r\n")
                append("Access-Control-Allow-Origin: *\r\n")
                append("Access-Control-Expose-Headers: Content-Range, Content-Length, Accept-Ranges\r\n")
                append("Cross-Origin-Resource-Policy: cross-origin\r\n")
                append("Connection: close\r\n\r\n")
            }
            out.write(headerBlock.toByteArray(Charsets.US_ASCII))
            if (method == "HEAD") {
                out.flush()
                return
            }

            RandomAccessFile(file, "r").use { raf ->
                raf.seek(start)
                val buf = ByteArray(65536)
                var remaining = contentLen
                while (remaining > 0L) {
                    val n = raf.read(buf, 0, minOf(buf.size.toLong(), remaining).toInt())
                    if (n <= 0) break
                    out.write(buf, 0, n)
                    remaining -= n
                }
                out.flush()
            }
        } catch (_: Throwable) {
        } finally {
            runCatching { socket.close() }
        }
    }

    private fun readLine(input: BufferedInputStream): String? {
        val sb = StringBuilder(64)
        var prev = -1
        while (true) {
            val b = input.read()
            if (b == -1) return if (sb.isEmpty()) null else sb.toString()
            if (b == '\n'.code) {
                if (prev == '\r'.code && sb.isNotEmpty()) sb.setLength(sb.length - 1)
                return sb.toString()
            }
            if (sb.length < 4096) sb.append(b.toChar())
            prev = b
        }
    }

    private fun sendSimple(out: OutputStream, status: Int, reason: String) {
        out.write("HTTP/1.1 $status $reason\r\nContent-Length: 0\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n".toByteArray(Charsets.US_ASCII))
        out.flush()
    }

    private fun sendRangeNotSatisfiable(out: OutputStream, fileLen: Long) {
        out.write("HTTP/1.1 416 Range Not Satisfiable\r\nContent-Range: bytes */$fileLen\r\nContent-Length: 0\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n".toByteArray(Charsets.US_ASCII))
        out.flush()
    }

    fun stop() {
        running.set(false)
        synchronized(lock) {
            runCatching { serverSocket?.close() }
            serverSocket = null
        }
        clientPool.shutdownNow()
    }
}
