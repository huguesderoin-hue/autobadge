package fr.autobadge.detection

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.SystemClock
import androidx.core.content.FileProvider
import com.google.android.gms.location.ActivityTransitionResult
import com.google.android.gms.location.DetectedActivity
import com.google.android.gms.location.Geofence
import com.google.android.gms.location.GeofencingEvent
import kotlin.math.abs

class ReveilReceiver : BroadcastReceiver() {
  override fun onReceive(contexte: Context, intention: Intent) {
    if (ActivityTransitionResult.hasResult(intention)) {
      ActivityTransitionResult.extractResult(intention)?.transitionEvents?.forEach { e ->
        // L'heure du changement est donnée depuis l'allumage du téléphone.
        val ilYA = (SystemClock.elapsedRealtimeNanos() - e.elapsedRealTimeNanos) / 1_000_000
        val heure = System.currentTimeMillis() - ilYA
        val mode = when (e.activityType) {
          DetectedActivity.IN_VEHICLE -> "vehicule"
          DetectedActivity.ON_BICYCLE -> "velo"
          DetectedActivity.WALKING -> "marche"
          DetectedActivity.STILL -> "immobile"
          else -> "inconnu"
        }
        val reglages = Detecteur.reglages(contexte)
        val avant = reglages.getString("dernierMode", null)
        // À chaque ouverture de l'app, Google renvoie la dernière activité : on l'a déjà.
        if (avant == mode && abs(heure - reglages.getLong("derniereHeure", 0)) < 2_000) return@forEach
        Journal.noter(contexte, "mouvement", heure = heure, mode = mode)
        reglages.edit().putString("dernierMode", mode).putLong("derniereHeure", heure).apply()
        if ((avant == "vehicule" || avant == "velo") && (mode == "marche" || mode == "immobile")) {
          Detecteur.prevenir(contexte, "Fin de trajet détectée", heure)
        }
      }
      return
    }

    val zone = GeofencingEvent.fromIntent(intention) ?: return
    if (zone.hasError()) {
      Journal.noter(contexte, "erreur", detail = "zone : code ${zone.errorCode}")
      return
    }
    val entree = zone.geofenceTransition == Geofence.GEOFENCE_TRANSITION_ENTER
    val heure = zone.triggeringLocation?.time ?: System.currentTimeMillis()
    zone.triggeringGeofences?.forEach { g ->
      Journal.noter(contexte, if (entree) "zone_entree" else "zone_sortie", heure = heure, lieu = g.requestId)
      if (g.requestId == "travail") {
        Detecteur.prevenir(contexte, if (entree) "Arrivée détectée (zone)" else "Départ détecté (zone)", heure)
      }
    }
  }
}

class DemarrageReceiver : BroadcastReceiver() {
  override fun onReceive(contexte: Context, intention: Intent) {
    Widget.dessiner(contexte)
    if (!Detecteur.active(contexte)) return
    Journal.noter(contexte, "lancement", detail = "téléphone redémarré ou app mise à jour")
    Detecteur.ecouter(contexte)
  }
}

class PartageProvider : FileProvider()
