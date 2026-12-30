package fr.autobadge.detection

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.SizeF
import android.view.View
import android.widget.RemoteViews
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Ce que le widget sait de la journée. L'app l'écrit à chaque changement ; entre-temps,
 * un appui le fait avancer ici, et l'app rejoue ensuite les mêmes actions.
 */
data class Etat(
  val etat: String = "arret",
  /** Temps déjà travaillé quand `depuis` commence, en ms. */
  val base: Long = 0,
  val depuis: Long = 0,
  val debut: Long = 0,
  val pauseDepuis: Long = 0,
  /** Pause du midi à venir ou en cours. */
  val midi: Pair<Long, Long>? = null,
  val reprise: Long = 0,
  /** Après cette heure, une journée finie laisse place à la suivante. */
  val finJour: Long = 0,
  val prevu: String = "",
  val finPrevue: String = "",
  val lieu: String = ""
) {
  /** Tient compte du midi et du changement de jour, sans que l'app ait à se réveiller. */
  fun maintenant(t: Long): Etat {
    if ((etat == "arret" || etat == "fini") && finJour > 0 && t >= finJour) return Etat()
    val m = midi
    if (etat != "marche" || m == null || t < m.first) return this
    val matin = base + m.first - depuis
    return if (t < m.second) {
      copy(etat = "pause", base = matin, pauseDepuis = m.first, reprise = m.second)
    } else {
      copy(base = matin, depuis = m.second, midi = null)
    }
  }

  fun apres(action: String, t: Long): Etat {
    val e = maintenant(t)
    return when (action) {
      "start" -> when (e.etat) {
        "arret" -> e.copy(etat = "marche", base = 0, depuis = t, debut = t)
        "fini" -> e.copy(etat = "marche", depuis = t)
        else -> e
      }
      "pause" -> if (e.etat == "marche") e.copy(etat = "pause", base = e.base + t - e.depuis, pauseDepuis = t, reprise = 0) else e
      "reprendre" -> if (e.etat == "pause") e.copy(etat = "marche", depuis = t, midi = if (t < (e.midi?.first ?: 0)) e.midi else null, reprise = 0) else e
      "stop" -> when (e.etat) {
        "marche" -> e.copy(etat = "fini", base = e.base + t - e.depuis, midi = null)
        "pause" -> e.copy(etat = "fini", midi = null)
        else -> e
      }
      else -> e
    }
  }

  fun json(): String = JSONObject()
    .put("etat", etat).put("base", base).put("depuis", depuis).put("debut", debut)
    .put("pauseDepuis", pauseDepuis).put("reprise", reprise).put("finJour", finJour)
    .put("prevu", prevu).put("finPrevue", finPrevue).put("lieu", lieu)
    .put("midi", midi?.let { JSONArray().put(it.first).put(it.second) } ?: JSONObject.NULL)
    .toString()

  companion object {
    fun lire(texte: String?): Etat {
      if (texte.isNullOrEmpty()) return Etat()
      return try {
        val o = JSONObject(texte)
        val m = o.optJSONArray("midi")
        Etat(
          o.optString("etat", "arret"), o.optLong("base"), o.optLong("depuis"), o.optLong("debut"),
          o.optLong("pauseDepuis"), if (m != null && m.length() == 2) Pair(m.getLong(0), m.getLong(1)) else null,
          o.optLong("reprise"), o.optLong("finJour"), o.optString("prevu"), o.optString("finPrevue"), o.optString("lieu")
        )
      } catch (e: org.json.JSONException) {
        Etat()
      }
    }
  }
}

object Widget {
  const val RAFRAICHIR = "fr.autobadge.RAFRAICHIR"
  private const val ACTION = "action"

  // --- Actions faites sans l'app : une ligne chacune, que l'app rejoue puis efface ---

  private fun fichier(c: Context) = File(c.filesDir, "actions.jsonl")

  @Synchronized
  private fun noter(c: Context, ligne: JSONObject) = fichier(c).appendText(ligne.toString() + "\n")

  @Synchronized
  fun lireActions(c: Context): String = fichier(c).let { if (it.exists()) it.readText() else "" }

  /** Efface les `n` premières lignes : un appui arrivé pendant la lecture est gardé. */
  @Synchronized
  fun retirerActions(c: Context, n: Int) {
    val f = fichier(c)
    if (!f.exists()) return
    val reste = f.readLines().filter { it.isNotBlank() }.drop(n)
    if (reste.isEmpty()) f.delete() else f.writeText(reste.joinToString("\n", postfix = "\n"))
  }

  private fun etat(c: Context) = Etat.lire(Detecteur.reglages(c).getString("widget", null))

  fun ecrire(c: Context, json: String) {
    Detecteur.reglages(c).edit().putString("widget", json).commit()
    dessiner(c)
  }

  /** Un appui sur un bouton du widget. `fini` est appelé quand la position est rangée. */
  fun agir(c: Context, action: String, fini: () -> Unit) {
    val t = System.currentTimeMillis()
    val avant = etat(c).maintenant(t)
    val apres = avant.apres(action, t)
    if (apres.etat == avant.etat) {
      dessiner(c)
      return fini()
    }
    noter(c, JSONObject().put("a", action).put("t", t))
    ecrire(c, apres.json())
    Journal.surEvenement?.invoke()
    val sens = when {
      action == "start" && avant.etat == "arret" -> "debut"
      action == "stop" -> "fin"
      else -> return fini()
    }
    var rendu = false
    val rendre = {
      if (!rendu) {
        rendu = true
        fini()
      }
    }
    // Android ne laisse que quelques secondes : l'heure est déjà notée, la position vient en plus.
    Handler(Looper.getMainLooper()).postDelayed({ rendre() }, 8_000)
    Detecteur.positionActuelle(c) { p ->
      val position = p?.let {
        JSONObject().put("lat", it.latitude).put("lon", it.longitude).put("precision", Math.round(it.accuracy)).put("heure", it.time)
      }
      noter(c, JSONObject().put("sens", sens).put("t", t).put("p", position ?: JSONObject.NULL))
      Journal.surEvenement?.invoke()
      rendre()
    }
  }

  // --- Dessin ---

  private fun appui(c: Context, code: Int, action: String): PendingIntent = PendingIntent.getBroadcast(
    c, code, Intent(c, WidgetAppui::class.java).putExtra(ACTION, action),
    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
  )

  fun action(i: Intent): String? = i.getStringExtra(ACTION)

  private fun duree(ms: Long): String {
    val m = ms / 60_000
    return "${m / 60}h${(m % 60).toString().padStart(2, '0')}"
  }

  private fun heure(t: Long) = SimpleDateFormat("H'h'mm", Locale.FRANCE).format(Date(t))

  private fun vue(c: Context, petit: Boolean, e: Etat, t: Long): RemoteViews {
    val v = RemoteViews(c.packageName, if (petit) R.layout.autobadge_widget_petit else R.layout.autobadge_widget_moyen)
    val noir = 0xFF14161F.toInt()
    val blanc = 0xFFFFFFFF.toInt()
    val encre = if (e.etat == "marche" || e.etat == "pause") noir else blanc
    v.setInt(
      R.id.autobadge_fond, "setBackgroundResource",
      when (e.etat) {
        "marche" -> R.drawable.autobadge_fond_jaune
        "pause" -> R.drawable.autobadge_fond_blanc
        else -> R.drawable.autobadge_fond_noir
      }
    )
    for (id in intArrayOf(R.id.autobadge_titre, R.id.autobadge_note, R.id.autobadge_fixe, R.id.autobadge_chrono)) v.setTextColor(id, encre)

    v.setTextViewText(
      R.id.autobadge_titre,
      when (e.etat) {
        "marche" -> e.lieu.ifEmpty { "En cours" }
        "pause" -> "En pause"
        "fini" -> "Journée terminée"
        else -> "Pas commencé"
      }
    )
    v.setTextViewText(
      R.id.autobadge_note,
      when (e.etat) {
        "marche" -> "Depuis ${heure(e.debut)}"
        "pause" -> if (e.reprise > 0) "Reprise à ${heure(e.reprise)}" else "Depuis ${heure(e.pauseDepuis)}"
        "fini" -> ""
        else -> if (e.prevu.isEmpty()) "" else "Début prévu ${e.prevu}"
      }
    )
    if (e.etat == "marche") {
      // Le compteur avance tout seul, sans réveiller l'app.
      v.setChronometer(R.id.autobadge_chrono, SystemClock.elapsedRealtime() - (e.base + t - e.depuis), null, true)
      v.setViewVisibility(R.id.autobadge_chrono, View.VISIBLE)
      v.setViewVisibility(R.id.autobadge_fixe, View.GONE)
    } else {
      v.setChronometer(R.id.autobadge_chrono, SystemClock.elapsedRealtime(), null, false)
      v.setTextViewText(R.id.autobadge_fixe, duree(e.base))
      v.setViewVisibility(R.id.autobadge_chrono, View.GONE)
      v.setViewVisibility(R.id.autobadge_fixe, View.VISIBLE)
    }

    val deux = e.etat == "marche" || e.etat == "pause"
    val (texte, action, fond) = when (e.etat) {
      "marche" -> Triple("Pause", "pause", R.drawable.autobadge_bouton_blanc)
      "pause" -> Triple(if (petit) "Go" else "Reprendre", "reprendre", R.drawable.autobadge_bouton_jaune)
      "fini" -> Triple("Reprendre", "start", R.drawable.autobadge_bouton_jaune)
      else -> Triple("Start", "start", R.drawable.autobadge_bouton_jaune)
    }
    v.setTextViewText(R.id.autobadge_b1, texte)
    v.setInt(R.id.autobadge_b1, "setBackgroundResource", fond)
    v.setOnClickPendingIntent(R.id.autobadge_b1, appui(c, if (action == "start") 1 else if (action == "pause") 2 else 3, action))
    v.setViewVisibility(R.id.autobadge_b2, if (deux) View.VISIBLE else View.GONE)
    v.setViewVisibility(R.id.autobadge_ecart, if (deux) View.VISIBLE else View.GONE)
    v.setOnClickPendingIntent(R.id.autobadge_b2, appui(c, 4, "stop"))
    c.packageManager.getLaunchIntentForPackage(c.packageName)?.let {
      v.setOnClickPendingIntent(R.id.autobadge_fond, PendingIntent.getActivity(c, 5, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
    }
    return v
  }

  fun dessiner(c: Context) {
    val g = AppWidgetManager.getInstance(c) ?: return
    val ids = g.getAppWidgetIds(ComponentName(c, WidgetReceiver::class.java))
    if (ids.isEmpty()) return
    val t = System.currentTimeMillis()
    val e = etat(c).maintenant(t)
    for (id in ids) {
      val largeur = g.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 250)
      val v = if (Build.VERSION.SDK_INT >= 31) {
        RemoteViews(mapOf(SizeF(110f, 100f) to vue(c, true, e, t), SizeF(240f, 100f) to vue(c, false, e, t)))
      } else {
        vue(c, largeur < 240, e, t)
      }
      g.updateAppWidget(id, v)
    }
    prochain(c, e, t)
  }

  /** Midi, reprise, minuit : le widget change de lui-même à ces heures-là. */
  private fun prochain(c: Context, e: Etat, t: Long) {
    val heures = listOfNotNull(e.midi?.first, e.midi?.second, e.reprise, e.finJour).filter { it > t }
    val rappel = PendingIntent.getBroadcast(
      c, 6, Intent(c, WidgetReceiver::class.java).setAction(RAFRAICHIR),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    val alarme = c.getSystemService(AlarmManager::class.java)
    alarme.cancel(rappel)
    heures.minOrNull()?.let { alarme.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, it + 500, rappel) }
  }
}

class WidgetReceiver : AppWidgetProvider() {
  override fun onReceive(c: Context, i: Intent) {
    super.onReceive(c, i)
    if (i.action == Widget.RAFRAICHIR) Widget.dessiner(c)
  }

  override fun onUpdate(c: Context, g: AppWidgetManager, ids: IntArray) = Widget.dessiner(c)

  override fun onAppWidgetOptionsChanged(c: Context, g: AppWidgetManager, id: Int, o: Bundle) = Widget.dessiner(c)
}

/** Reçoit les appuis sur les boutons, même app fermée. */
class WidgetAppui : BroadcastReceiver() {
  override fun onReceive(c: Context, i: Intent) {
    val action = Widget.action(i) ?: return
    val attente = goAsync()
    Widget.agir(c.applicationContext, action) { attente.finish() }
  }
}
