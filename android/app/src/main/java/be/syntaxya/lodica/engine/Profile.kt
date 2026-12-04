package be.syntaxya.lodica.engine

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import org.json.JSONObject

/** The user's own details for sign-up forms (Settings > Identity & authenticator > Saved data), kept encrypted in [Secret]. */
object Profile {
    /** Field key to label, in the order the form shows them. */
    val FIELDS = listOf(
        "first" to "First name", "last" to "Last name", "email" to "Email", "phone" to "Phone number", "username" to "Username",
        "street" to "Street", "number" to "House number", "postcode" to "Postcode", "city" to "City", "state" to "Region", "country" to "Country",
        "birthday" to "Birthday (yyyy-mm-dd)",
    )

    var values by mutableStateOf<Map<String, String>>(emptyMap()); private set

    fun load() {
        values = runCatching {
            val o = JSONObject(Secret.get("profile") ?: return@runCatching emptyMap())
            FIELDS.mapNotNull { (k, _) -> o.optString(k).takeIf { it.isNotBlank() }?.let { k to it } }.toMap()
        }.getOrDefault(emptyMap())
    }

    fun save(v: Map<String, String>) {
        val clean = FIELDS.mapNotNull { (k, _) -> v[k]?.trim()?.takeIf { it.isNotEmpty() }?.take(120)?.let { k to it } }.toMap()
        values = clean
        Secret.put("profile", if (clean.isEmpty()) null else JSONObject(clean).toString())
    }

    /** True once there is enough to sign up with: an email address. */
    fun usable() = !values["email"].isNullOrBlank()

    /** The saved address and birthday in the shape the page helper's sign-up fill takes. */
    fun addr(): JSONObject? {
        val o = JSONObject()
        for (k in listOf("street", "number", "postcode", "city", "state", "country")) values[k]?.let { o.put(k, it) }
        return if (o.length() == 0) null else o
    }

    fun bday(): JSONObject? {
        val m = Regex("^(\\d{4})-(\\d{1,2})-(\\d{1,2})$").find(values["birthday"].orEmpty()) ?: return null
        return JSONObject().put("year", m.groupValues[1].toInt()).put("month", m.groupValues[2].toInt()).put("day", m.groupValues[3].toInt())
    }
}
