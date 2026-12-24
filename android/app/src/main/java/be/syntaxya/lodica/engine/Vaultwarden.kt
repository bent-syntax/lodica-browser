package be.syntaxya.lodica.engine

import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.util.Base64
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.UUID
import javax.crypto.Cipher
import javax.crypto.Mac
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.IvParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

/**
 * Vaultwarden (Bitwarden-compatible) password sync. The master password is only used to derive keys while logging in and is
 * never stored; what stays on the phone (encrypted by [Secret]) is the server address, the email, a refresh token and the vault key.
 * Logins sync two ways with the local [Vault]: the server's items are pulled in, local ones are pushed up. Autofill keeps
 * reading the local Vault. Argon2id accounts are not supported (switch the account's KDF to PBKDF2 in the web vault).
 */
object Vaultwarden {
    var server by mutableStateOf("")
    var email by mutableStateOf("")
    var connected by mutableStateOf(false)
    var status by mutableStateOf("")
    var busy by mutableStateOf(false)

    private val main = Handler(Looper.getMainLooper())
    private val rng = SecureRandom()
    /** Local logins changed since the last sync ("origin|username"): these win over the server's copy. */
    private val dirty = java.util.Collections.synchronizedSet(HashSet<String>())
    private var lastSync = 0L

    /** Kept on disk too: a change made just before the app closes must not lose to the server's older copy. */
    private fun saveDirty() { Secret.put("vwdirty", synchronized(dirty) { dirty.toList() }.takeIf { it.isNotEmpty() }?.let { JSONArray(it).toString() }) }

    fun init() {
        server = Secret.get("vwserver").orEmpty()
        email = Secret.get("vwemail").orEmpty()
        connected = server.isNotEmpty() && Secret.has("vwrefresh") && Secret.has("vwkey")
        runCatching { JSONArray(Secret.get("vwdirty") ?: "[]") }.getOrNull()?.let { a -> for (i in 0 until a.length()) dirty.add(a.getString(i)) }
    }

    // --- crypto (Bitwarden EncString type 2: AES-256-CBC + HMAC-SHA256) ---

    internal class Keys(val enc: ByteArray, val mac: ByteArray) {
        companion object { fun of(b: ByteArray) = Keys(b.copyOfRange(0, 32), b.copyOfRange(32, 64)) }
    }

    private fun hmac(key: ByteArray, vararg parts: ByteArray): ByteArray {
        val m = Mac.getInstance("HmacSHA256"); m.init(SecretKeySpec(key, "HmacSHA256")); parts.forEach { m.update(it) }; return m.doFinal()
    }

    /** PBKDF2-HMAC-SHA256 with a byte password (the JCE one only takes chars); used for the single-iteration login hash. */
    internal fun pbkdf2(pass: ByteArray, salt: ByteArray, iters: Int): ByteArray {
        var u = hmac(pass, salt, byteArrayOf(0, 0, 0, 1))
        val out = u.copyOf()
        for (i in 1 until iters) { u = hmac(pass, u); for (j in out.indices) out[j] = (out[j].toInt() xor u[j].toInt()).toByte() }
        return out
    }

    internal fun masterKey(password: String, email: String, iters: Int): ByteArray =
        SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
            .generateSecret(PBEKeySpec(password.toCharArray(), email.trim().lowercase().toByteArray(), iters, 256)).encoded

    /** HKDF-Expand (one block) turns the master key into the key that unwraps the vault key. */
    internal fun stretch(master: ByteArray): Keys = Keys(hmac(master, "enc".toByteArray(), byteArrayOf(1)), hmac(master, "mac".toByteArray(), byteArrayOf(1)))

    internal fun decrypt(s: String?, k: Keys): ByteArray? {
        if (s.isNullOrEmpty()) return null
        val dot = s.indexOf('.')
        if (dot < 0 || s.substring(0, dot) != "2") return null
        val p = s.substring(dot + 1).split("|")
        if (p.size != 3) return null
        val iv = Base64.decode(p[0], Base64.DEFAULT); val ct = Base64.decode(p[1], Base64.DEFAULT); val mac = Base64.decode(p[2], Base64.DEFAULT)
        if (!MessageDigest.isEqual(hmac(k.mac, iv, ct), mac)) return null
        val c = Cipher.getInstance("AES/CBC/PKCS5Padding")
        c.init(Cipher.DECRYPT_MODE, SecretKeySpec(k.enc, "AES"), IvParameterSpec(iv))
        return c.doFinal(ct)
    }

    internal fun decryptText(s: String?, k: Keys): String? = decrypt(s, k)?.toString(Charsets.UTF_8)

    internal fun encrypt(text: String, k: Keys): String {
        val iv = ByteArray(16).also { rng.nextBytes(it) }
        val c = Cipher.getInstance("AES/CBC/PKCS5Padding")
        c.init(Cipher.ENCRYPT_MODE, SecretKeySpec(k.enc, "AES"), IvParameterSpec(iv))
        val ct = c.doFinal(text.toByteArray())
        fun b64(b: ByteArray) = Base64.encodeToString(b, Base64.NO_WRAP)
        return "2." + b64(iv) + "|" + b64(ct) + "|" + b64(hmac(k.mac, iv, ct))
    }

    // --- http ---

    private class Http(val code: Int, val body: String) { fun json() = JSONObject(body) }

    private fun http(method: String, url: String, body: String? = null, form: Boolean = false, bearer: String? = null, extra: Map<String, String> = emptyMap()): Http {
        val c = URL(url).openConnection() as HttpURLConnection
        c.requestMethod = method; c.connectTimeout = 15000; c.readTimeout = 30000
        c.setRequestProperty("Accept", "application/json")
        if (bearer != null) c.setRequestProperty("Authorization", "Bearer $bearer")
        extra.forEach { (k, v) -> c.setRequestProperty(k, v) }
        if (body != null) {
            c.doOutput = true
            c.setRequestProperty("Content-Type", if (form) "application/x-www-form-urlencoded" else "application/json")
            c.outputStream.use { it.write(body.toByteArray()) }
        }
        val code = c.responseCode
        val text = (if (code in 200..299) c.inputStream else c.errorStream)?.use { it.readBytes().toString(Charsets.UTF_8) }.orEmpty()
        return Http(code, text)
    }

    private fun formOf(vararg kv: Pair<String, String>) = kv.joinToString("&") { URLEncoder.encode(it.first, "UTF-8") + "=" + URLEncoder.encode(it.second, "UTF-8") }

    private fun base(addr: String): String {
        var a = addr.trim().trimEnd('/')
        if (!a.contains("://")) a = "https://$a"
        return a
    }

    private fun deviceId(): String = Secret.get("vwdevice") ?: UUID.randomUUID().toString().also { Secret.put("vwdevice", it) }

    private fun post(cb: () -> Unit) { main.post(cb) }

    // --- login / logout ---

    /** Logs in with the master password. [done] gets null on success, else a message. */
    fun login(addr: String, mail: String, password: String, code: String, done: (String?) -> Unit) {
        Thread {
            val err = runCatching {
                val srv = base(addr); val em = mail.trim().lowercase()
                if (em.isEmpty() || password.isEmpty()) return@runCatching "Enter the email and master password"
                val pre = http("POST", "$srv/identity/accounts/prelogin", JSONObject().put("email", em).toString())
                if (pre.code != 200) return@runCatching "Could not reach $srv (${pre.code})"
                val pj = pre.json()
                if (pj.optInt("kdf", pj.optInt("Kdf", 0)) != 0) return@runCatching "This account uses Argon2. In the web vault, Settings > Security > Keys, switch the KDF to PBKDF2 first."
                val iters = pj.optInt("kdfIterations", pj.optInt("KdfIterations", 600000))
                val master = masterKey(password, em, iters)
                val hash = Base64.encodeToString(pbkdf2(master, password.toByteArray(), 1), Base64.NO_WRAP)
                val fields = mutableListOf(
                    "grant_type" to "password", "username" to em, "password" to hash, "scope" to "api offline_access", "client_id" to "web",
                    "deviceType" to "9", "deviceName" to "Lodica", "deviceIdentifier" to deviceId(),
                )
                if (code.isNotBlank()) fields += listOf("twoFactorToken" to code.trim(), "twoFactorProvider" to "0", "twoFactorRemember" to "0")
                val auth = Base64.encodeToString(em.toByteArray(), Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
                val tok = http("POST", "$srv/identity/connect/token", formOf(*fields.toTypedArray()), form = true, extra = mapOf("Auth-Email" to auth))
                if (tok.code != 200) {
                    val j = runCatching { tok.json() }.getOrNull()
                    return@runCatching when {
                        j?.has("TwoFactorProviders") == true || j?.has("TwoFactorProviders2") == true -> "Enter your two-step login code and try again"
                        else -> j?.optString("error_description")?.takeIf { it.isNotBlank() && it != "invalid_username_or_password" }
                            ?: "Wrong email or master password"
                    }
                }
                val tj = tok.json()
                val userKey = decrypt(tj.optString("Key", tj.optString("key")), stretch(master)) ?: return@runCatching "Could not unlock the vault key"
                if (userKey.size != 64) return@runCatching "Unsupported vault key"
                Secret.put("vwserver", srv); Secret.put("vwemail", em)
                Secret.put("vwrefresh", tj.getString("refresh_token"))
                Secret.put("vwkey", Base64.encodeToString(userKey, Base64.NO_WRAP))
                null
            }.getOrElse { it.message ?: "Could not log in" }
            post {
                if (err == null) { init(); status = "Logged in"; syncNow {} }
                done(err)
            }
        }.start()
    }

    fun logout() {
        for (k in listOf("vwserver", "vwemail", "vwrefresh", "vwkey", "vwdirty")) Secret.put(k, null)
        server = ""; email = ""; connected = false; status = ""; dirty.clear()
    }

    // --- sync ---

    private class Remote(val id: String, val origin: String, val username: String, val password: String, val json: JSONObject, val keys: Keys, val at: Long, val name: String = "", val totp: String? = null)

    private fun originOf(uri: String): String? {
        val u = Uri.parse(if (uri.contains("://")) uri else "https://$uri")
        val h = u.host ?: return null
        return (u.scheme ?: "https") + "://" + h + Vault.portOf(u)
    }

    private fun token(srv: String): String {
        val r = http("POST", "$srv/identity/connect/token", formOf("grant_type" to "refresh_token", "client_id" to "web", "refresh_token" to (Secret.get("vwrefresh") ?: error("Not logged in"))), form = true)
        if (r.code != 200) error("Session expired. Log in to Vaultwarden again")
        val j = r.json()
        j.optString("refresh_token").takeIf { it.isNotEmpty() }?.let { Secret.put("vwrefresh", it) }
        return j.getString("access_token")
    }

    private fun fetch(srv: String, tok: String, userKey: Keys): List<Remote> {
        val r = http("GET", "$srv/api/sync?excludeDomains=true", bearer = tok)
        if (r.code != 200) error("Sync failed (${r.code})")
        val arr: JSONArray = r.json().optJSONArray("ciphers") ?: r.json().optJSONArray("Ciphers") ?: JSONArray()
        val out = ArrayList<Remote>()
        for (i in 0 until arr.length()) {
            val c = arr.getJSONObject(i)
            if (c.optInt("type", c.optInt("Type")) != 1 || !c.isNull("deletedDate")) continue
            // Newer items carry their own key, wrapped by the vault key.
            val k = c.optString("key").takeIf { it.isNotEmpty() }?.let { decrypt(it, userKey) }?.takeIf { it.size == 64 }?.let { Keys.of(it) } ?: userKey
            val login = c.optJSONObject("login") ?: continue
            val uris = login.optJSONArray("uris")
            val uri = if (uris != null && uris.length() > 0) decryptText(uris.getJSONObject(0).optString("uri"), k) else null
            val origin = uri?.let { originOf(it) }.orEmpty()
            val totp = decryptText(login.optString("totp"), k)?.takeIf { it.isNotBlank() }
            if (origin.isEmpty() && totp == null) continue // nothing Lodica can use
            val user = decryptText(login.optString("username"), k).orEmpty()
            val pass = decryptText(login.optString("password"), k).orEmpty()
            out += Remote(c.getString("id"), origin, user, pass, c, k, runCatching { java.time.Instant.parse(c.optString("revisionDate")).toEpochMilli() }.getOrDefault(0L),
                decryptText(c.optString("name"), k).orEmpty(), totp)
        }
        return out
    }

    private fun create(srv: String, tok: String, userKey: Keys, l: SavedLogin) {
        val host = Uri.parse(l.origin).host ?: l.origin
        val body = JSONObject()
            .put("type", 1).put("folderId", JSONObject.NULL).put("organizationId", JSONObject.NULL).put("name", encrypt(host, userKey)).put("notes", JSONObject.NULL)
            .put("favorite", false).put("reprompt", 0).put("fields", JSONArray()).put("passwordHistory", JSONArray())
            .put("login", JSONObject().put("username", encrypt(l.username, userKey)).put("password", encrypt(l.password, userKey)).put("totp", JSONObject.NULL)
                .put("uris", JSONArray().put(JSONObject().put("uri", encrypt(l.origin, userKey)).put("match", JSONObject.NULL))))
        val r = http("POST", "$srv/api/ciphers", body.toString(), bearer = tok)
        if (r.code !in 200..299) {
            val ver = runCatching { http("GET", "$srv/api/config").json().optString("version") }.getOrDefault("")
            error("Could not save $host (${r.code}): ${r.body.replace(Regex("\\s+"), " ").take(400)}. Server version ${ver.ifEmpty { "unknown" }}. Your server rejected the item. Use Export as Bitwarden file instead.")
        }
    }

    private fun update(srv: String, tok: String, r: Remote, l: SavedLogin) {
        val c = JSONObject(r.json.toString())
        val login = c.getJSONObject("login")
        login.put("username", encrypt(l.username, r.keys)).put("password", encrypt(l.password, r.keys))
        val res = http("PUT", "$srv/api/ciphers/${r.id}", c.toString(), bearer = tok)
        if (res.code !in 200..299) error("Could not update ${l.origin} (${res.code})")
    }

    /**
     * The whole vault as an unencrypted Bitwarden JSON export (Settings > Export vault > .json in Bitwarden): import it in the
     * Vaultwarden or Bitwarden web vault. Authenticator keys go into the matching login, or become items of their own.
     */
    fun exportJson(logins: List<SavedLogin>, totps: List<TotpEntry>): String {
        val nul = JSONObject.NULL
        val items = ArrayList<JSONObject>()
        fun make(name: String, user: String, pass: String, uri: String, totp: String?) = JSONObject()
            .put("id", UUID.randomUUID().toString()).put("organizationId", nul).put("folderId", nul).put("type", 1).put("reprompt", 0)
            .put("name", name).put("notes", nul).put("favorite", false)
            .put("login", JSONObject()
                .put("uris", if (uri.isEmpty()) JSONArray() else JSONArray().put(JSONObject().put("match", nul).put("uri", uri)))
                .put("username", if (user.isEmpty()) nul else user).put("password", if (pass.isEmpty()) nul else pass).put("totp", totp ?: nul))
            .put("collectionIds", nul)
        val byLogin = HashMap<SavedLogin, JSONObject>()
        for (l in logins) { val o = make(Uri.parse(l.origin).host ?: l.origin, l.username, l.password, l.origin, null); items += o; byLogin[l] = o }
        for (e in totps) {
            val base = Relay.baseDomain(e.host)
            val target = if (base.isEmpty()) null else logins.firstOrNull { Relay.baseDomain(Uri.parse(it.origin).host.orEmpty()) == base && byLogin[it]!!.getJSONObject("login").isNull("totp") }
            if (target != null) byLogin[target]!!.getJSONObject("login").put("totp", totpUri(e))
            else items += make(e.label.ifBlank { e.host.ifBlank { "Authenticator" } }, "", "", if (e.host.isBlank()) "" else "https://" + e.host, totpUri(e))
        }
        return JSONObject().put("encrypted", false).put("folders", JSONArray()).put("items", JSONArray(items)).toString(2)
    }

    // --- authenticator keys (the login item's totp field: an otpauth:// link or a bare base32 secret) ---

    private class ParsedTotp(val secret: String, val digits: Int, val period: Int, val algo: String)

    private fun normSecret(s: String) = s.replace(Regex("[\\s=-]"), "").uppercase()

    private fun parseTotp(s: String): ParsedTotp? {
        val t = s.trim()
        if (t.startsWith("steam://", true)) return null
        if (!t.startsWith("otpauth://", true)) return normSecret(t).takeIf { it.length >= 8 && it.matches(Regex("[A-Z2-7]+")) }?.let { ParsedTotp(it, 6, 30, "SHA1") }
        val u = Uri.parse(t)
        val secret = normSecret(u.getQueryParameter("secret").orEmpty())
        if (secret.length < 8) return null
        val algo = u.getQueryParameter("algorithm")?.uppercase()?.takeIf { it in listOf("SHA1", "SHA256", "SHA512") } ?: "SHA1"
        return ParsedTotp(secret, u.getQueryParameter("digits")?.toIntOrNull()?.takeIf { it in 6..8 } ?: 6, u.getQueryParameter("period")?.toIntOrNull()?.takeIf { it > 0 } ?: 30, algo)
    }

    private fun totpUri(e: TotpEntry) = "otpauth://totp/" + Uri.encode(e.label.ifBlank { e.host }) + "?secret=" + normSecret(e.secret) +
        "&algorithm=" + e.algo + "&digits=" + e.digits + "&period=" + e.period

    private fun putTotp(srv: String, tok: String, r: Remote, e: TotpEntry) {
        val c = JSONObject(r.json.toString())
        c.getJSONObject("login").put("totp", encrypt(totpUri(e), r.keys))
        val res = http("PUT", "$srv/api/ciphers/${r.id}", c.toString(), bearer = tok)
        if (res.code !in 200..299) error("Could not save the authenticator key for ${e.host} (${res.code})")
    }

    private fun createTotp(srv: String, tok: String, userKey: Keys, e: TotpEntry) {
        val login = JSONObject().put("username", JSONObject.NULL).put("password", JSONObject.NULL).put("totp", encrypt(totpUri(e), userKey))
        if (e.host.isNotBlank()) login.put("uris", JSONArray().put(JSONObject().put("uri", encrypt("https://" + e.host, userKey)).put("match", JSONObject.NULL)))
        val body = JSONObject().put("type", 1).put("name", encrypt(e.label.ifBlank { e.host.ifBlank { "Authenticator" } }, userKey)).put("favorite", false).put("login", login)
        val res = http("POST", "$srv/api/ciphers", body.toString(), bearer = tok)
        if (res.code !in 200..299) error("Could not save the authenticator key (${res.code})")
    }

    /** Pulls the server's logins in, pushes local-only and changed ones up. [done] gets a summary or an error message.
     *  With [pushOnly] (the Export button) nothing is pulled: everything on this phone is sent and wins over the server's copy. */
    fun syncNow(pushOnly: Boolean = false, done: (String) -> Unit) {
        if (!connected || busy) { done(if (busy) "Already syncing" else "Not logged in"); return }
        busy = true; status = "Syncing…"
        Thread {
            val srv = server
            var remote: List<Remote> = emptyList(); var tok = ""; var userKey: Keys? = null
            val err = runCatching {
                tok = token(srv)
                userKey = Keys.of(Base64.decode(Secret.get("vwkey") ?: error("Not logged in"), Base64.DEFAULT))
                remote = fetch(srv, tok, userKey!!)
                // The same account twice on the server (same site with its port, and username): keep the newest, move the older ones to the trash.
                val accountOf = { r: Remote -> r.origin.substringAfter("://").lowercase().removePrefix("www.") + "\n" + r.username.lowercase() }
                val dups = remote.filter { it.origin.isNotEmpty() && it.password.isNotEmpty() }.groupBy(accountOf).values.flatMap { g -> g.sortedByDescending { it.at }.drop(1) }
                dups.forEach { runCatching { http("PUT", "$srv/api/ciphers/${it.id}/delete", "{}", bearer = tok) } }
                remote = remote.filter { it !in dups }
            }.exceptionOrNull()?.message
            post {
                if (err != null) { busy = false; status = err; done(err); return@post }
                val sent = synchronized(dirty) { dirty.toSet() }
                Vault.dedupe() // runs before the read below: the vault works through its jobs in order
                Vault.all().accept({ local ->
                    // Older versions stored https://x.com:443 as written; the server list has it without the port.
                    val mine = local.orEmpty().map { it.copy(origin = originOf(it.origin) ?: it.origin) }
                    val sites = remote.filter { it.origin.isNotEmpty() && it.password.isNotEmpty() }
                    val byKey = sites.associateBy { it.origin + "|" + it.username }
                    var pulled = 0; var pushed = 0
                    val toCreate = ArrayList<SavedLogin>(); val toUpdate = ArrayList<Pair<Remote, SavedLogin>>()
                    for (r in sites) {
                        val l = mine.firstOrNull { it.origin == r.origin && it.username == r.username }
                        if (l == null) { if (!pushOnly) { Vault.save(null, r.origin, null, null, r.username, r.password); pulled++ } }
                        else if (l.password != r.password) {
                            if (pushOnly || dirty.contains(r.origin + "|" + r.username)) toUpdate += r to l
                            else { Vault.save(l.guid, r.origin, null, null, r.username, r.password); pulled++ }
                        }
                    }
                    for (l in mine) if (!byKey.containsKey(l.origin + "|" + l.username) && l.password.isNotEmpty()) toCreate += l
                    // Authenticator keys ride along in the login item's one-time-code field.
                    Vault.totpAll().accept({ tl ->
                        val mineTotp = tl.orEmpty()
                        val known = remote.mapNotNull { r -> r.totp?.let { parseTotp(it)?.secret } }.toSet()
                        for (r in remote) {
                            val t = r.totp?.let { parseTotp(it) } ?: continue
                            if (!pushOnly && mineTotp.none { normSecret(it.secret) == t.secret }) {
                                Vault.totpAdd(TotpEntry("vw:" + r.id, Uri.parse(r.origin.ifEmpty { "https://x" }).host.takeIf { r.origin.isNotEmpty() }.orEmpty(),
                                    r.name.ifBlank { r.username }.ifBlank { "Authenticator" }, t.secret, t.digits, t.period, t.algo))
                                pulled++
                            }
                        }
                        val totpUpdate = ArrayList<Pair<Remote, TotpEntry>>(); val totpCreate = ArrayList<TotpEntry>()
                        for (e in mineTotp) {
                            if (normSecret(e.secret) in known) continue
                            val base = Relay.baseDomain(e.host)
                            val r = if (base.isEmpty()) null else remote.firstOrNull { it.totp == null && it.origin.isNotEmpty() && Relay.baseDomain(Uri.parse(it.origin).host.orEmpty()) == base }
                            if (r != null) totpUpdate += r to e else totpCreate += e
                        }
                        Thread {
                            val msg = runCatching {
                                toCreate.forEach { create(srv, tok, userKey!!, it); pushed++ }
                                toUpdate.forEach { (r, l) -> update(srv, tok, r, l); pushed++ }
                                totpUpdate.forEach { (r, e) -> putTotp(srv, tok, r, e); pushed++ }
                                totpCreate.forEach { createTotp(srv, tok, userKey!!, it); pushed++ }
                                dirty.removeAll(sent); saveDirty(); lastSync = System.currentTimeMillis()
                                "Synced: $pulled from the server, $pushed sent"
                            }.getOrElse { it.message ?: "Sync failed" }
                            post { busy = false; status = msg; done(msg) }
                        }.start()
                    }, { _ -> busy = false; status = "Could not read the authenticator keys"; done(status) })
                }, { _ -> busy = false; status = "Could not read the local vault"; done(status) })
            }
        }.start()
    }

    /** A login was saved or changed on this phone: send it up (debounced, only when logged in). */
    fun changed(origin: String, username: String) {
        if (!connected) return
        dirty.add("$origin|$username")
        saveDirty()
        main.removeCallbacks(auto)
        main.postDelayed(auto, 3000)
    }
    private val auto = Runnable { syncNow {} }

    /** A login was deleted on this phone: remove it from the server too, so the next sync does not bring it back. */
    fun forget(origin: String, username: String) {
        if (!connected) return
        Thread {
            runCatching {
                val srv = server; val tok = token(srv)
                val uk = Keys.of(Base64.decode(Secret.get("vwkey") ?: return@runCatching, Base64.DEFAULT))
                fetch(srv, tok, uk).filter { it.origin == (originOf(origin) ?: origin) && it.username == username }.forEach {
                    http("PUT", "$srv/api/ciphers/${it.id}/delete", "{}", bearer = tok)
                }
            }
        }.start()
    }
}
