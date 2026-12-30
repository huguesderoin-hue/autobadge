package fr.autobadge.detection

import android.app.ActivityManager
import android.content.Context
import android.os.BatteryManager
import org.json.JSONObject
import java.io.File

/** Une ligne JSON par événement, dans un fichier qui ne quitte pas le téléphone. */
object Journal {
  var surEvenement: (() -> Unit)? = null

  private fun fichier(contexte: Context) = File(contexte.filesDir, "journal.jsonl")

  @Synchronized
  fun noter(
    contexte: Context,
    type: String,
    heure: Long = System.currentTimeMillis(),
    lieu: String? = null,
    mode: String? = null,
    detail: String? = null
  ) {
    val e = JSONObject()
      .put("type", type)
      .put("heure", heure)
      .put("recu", System.currentTimeMillis())
      .put("batterie", batterie(contexte))
      .put("etat", if (ouverte()) "ouverte" else "arriere_plan")
    lieu?.let { e.put("lieu", it) }
    mode?.let { e.put("mode", it) }
    detail?.let { e.put("detail", it) }
    fichier(contexte).appendText(e.toString() + "\n")
    surEvenement?.invoke()
  }

  @Synchronized
  fun lire(contexte: Context): String {
    val f = fichier(contexte)
    return if (f.exists()) f.readText() else ""
  }

  @Synchronized
  fun effacer(contexte: Context) {
    fichier(contexte).delete()
  }

  fun batterie(contexte: Context): Int =
    (contexte.getSystemService(Context.BATTERY_SERVICE) as BatteryManager)
      .getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)

  private fun ouverte(): Boolean {
    val info = ActivityManager.RunningAppProcessInfo()
    ActivityManager.getMyMemoryState(info)
    return info.importance <= ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND
  }
}
