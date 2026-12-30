package fr.autobadge.detection

import android.Manifest
import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.Location
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.google.android.gms.location.ActivityRecognition
import com.google.android.gms.location.ActivityTransition
import com.google.android.gms.location.ActivityTransitionRequest
import com.google.android.gms.location.DetectedActivity
import com.google.android.gms.location.Geofence
import com.google.android.gms.location.GeofencingRequest
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Deux signaux peu gourmands qui réveillent l'app même fermée :
 * les changements d'activité (voiture, vélo, marche, immobile) et les zones
 * autour des lieux enregistrés.
 */
object Detecteur {
  private const val RAYON = 150f
  private const val CANAL = "detections"

  fun reglages(c: Context) = c.getSharedPreferences("autobadge", Context.MODE_PRIVATE)

  fun active(c: Context) = reglages(c).getBoolean("active", false)

  fun permis(c: Context, permission: String) =
    ContextCompat.checkSelfPermission(c, permission) == PackageManager.PERMISSION_GRANTED

  fun mouvementPermis(c: Context) =
    Build.VERSION.SDK_INT < 29 || permis(c, Manifest.permission.ACTIVITY_RECOGNITION)

  fun positionToujours(c: Context) =
    permis(c, Manifest.permission.ACCESS_FINE_LOCATION) &&
      (Build.VERSION.SDK_INT < 29 || permis(c, Manifest.permission.ACCESS_BACKGROUND_LOCATION))

  fun activer(c: Context) {
    reglages(c).edit().putBoolean("active", true).apply()
    Journal.noter(c, "reglage", detail = "détection activée")
    ecouter(c)
  }

  fun desactiver(c: Context) {
    reglages(c).edit().putBoolean("active", false).apply()
    if (mouvementPermis(c)) arreterMouvements(c)
    LocationServices.getGeofencingClient(c).removeGeofences(intention(c))
    Journal.noter(c, "reglage", detail = "détection arrêtée")
  }

  fun ecouter(c: Context) {
    if (mouvementPermis(c)) ecouterMouvements(c)
    if (positionToujours(c)) ecouterZones(c)
  }

  @SuppressLint("MissingPermission")
  private fun arreterMouvements(c: Context) {
    ActivityRecognition.getClient(c).removeActivityTransitionUpdates(intention(c))
  }

  @SuppressLint("MissingPermission")
  private fun ecouterMouvements(c: Context) {
    val transitions = listOf(
      DetectedActivity.IN_VEHICLE,
      DetectedActivity.ON_BICYCLE,
      DetectedActivity.WALKING,
      DetectedActivity.STILL
    ).map {
      ActivityTransition.Builder()
        .setActivityType(it)
        .setActivityTransition(ActivityTransition.ACTIVITY_TRANSITION_ENTER)
        .build()
    }
    ActivityRecognition.getClient(c)
      .requestActivityTransitionUpdates(ActivityTransitionRequest(transitions), intention(c))
      .addOnFailureListener { Journal.noter(c, "erreur", detail = "mouvements : ${it.message}") }
  }

  @SuppressLint("MissingPermission")
  private fun ecouterZones(c: Context) {
    val zones = listOf("travail", "maison").mapNotNull { nom ->
      lieu(c, nom)?.let { (lat, lon) ->
        Geofence.Builder()
          .setRequestId(nom)
          .setCircularRegion(lat, lon, RAYON)
          .setExpirationDuration(Geofence.NEVER_EXPIRE)
          .setTransitionTypes(Geofence.GEOFENCE_TRANSITION_ENTER or Geofence.GEOFENCE_TRANSITION_EXIT)
          .build()
      }
    }
    if (zones.isEmpty()) return
    val demande = GeofencingRequest.Builder().setInitialTrigger(0).addGeofences(zones).build()
    LocationServices.getGeofencingClient(c)
      .addGeofences(demande, intention(c))
      .addOnFailureListener { Journal.noter(c, "erreur", detail = "zones : ${it.message}") }
  }

  private fun intention(c: Context): PendingIntent {
    // MUTABLE : Google Play Services doit pouvoir y glisser l'événement.
    val drapeaux = PendingIntent.FLAG_UPDATE_CURRENT or
      (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0)
    return PendingIntent.getBroadcast(c, 0, Intent(c, ReveilReceiver::class.java), drapeaux)
  }

  // Les lieux restent sur le téléphone et ne sont jamais exportés.
  private fun lieu(c: Context, nom: String): Pair<Double, Double>? {
    val morceaux = reglages(c).getString("lieu.$nom", null)?.split(";") ?: return null
    return Pair(morceaux[0].toDouble(), morceaux[1].toDouble())
  }

  fun lieuConnu(c: Context, nom: String) = lieu(c, nom) != null

  @SuppressLint("MissingPermission")
  fun enregistrerLieu(c: Context, nom: String, fini: (Boolean) -> Unit) {
    if (!permis(c, Manifest.permission.ACCESS_FINE_LOCATION)) return fini(false)
    LocationServices.getFusedLocationProviderClient(c)
      .getCurrentLocation(Priority.PRIORITY_HIGH_ACCURACY, null)
      .addOnSuccessListener { p ->
        if (p == null) {
          fini(false)
        } else {
          reglages(c).edit().putString("lieu.$nom", "${p.latitude};${p.longitude}").apply()
          Journal.noter(c, "reglage", detail = "lieu $nom enregistré")
          if (active(c)) ecouter(c)
          fini(true)
        }
      }
      .addOnFailureListener { fini(false) }
  }

  /** La vraie position du téléphone, maintenant. `null` si elle est refusée ou introuvable. */
  @SuppressLint("MissingPermission")
  fun positionActuelle(c: Context, fini: (Location?) -> Unit) {
    if (!permis(c, Manifest.permission.ACCESS_FINE_LOCATION) && !permis(c, Manifest.permission.ACCESS_COARSE_LOCATION)) {
      return fini(null)
    }
    LocationServices.getFusedLocationProviderClient(c)
      .getCurrentLocation(Priority.PRIORITY_HIGH_ACCURACY, null)
      .addOnSuccessListener { fini(it) }
      .addOnFailureListener { fini(null) }
  }

  @SuppressLint("MissingPermission")
  fun prevenir(c: Context, titre: String, heure: Long) {
    if (Build.VERSION.SDK_INT >= 33 && !permis(c, Manifest.permission.POST_NOTIFICATIONS)) return
    if (Build.VERSION.SDK_INT >= 26) {
      c.getSystemService(NotificationManager::class.java).createNotificationChannel(
        NotificationChannel(CANAL, "Arrivées et départs", NotificationManager.IMPORTANCE_DEFAULT)
      )
    }
    val texte = SimpleDateFormat("H'h'mm", Locale.FRANCE).format(Date(heure))
    val notification = NotificationCompat.Builder(c, CANAL)
      .setSmallIcon(android.R.drawable.ic_menu_recent_history)
      .setContentTitle(titre)
      .setContentText("Heure retenue : $texte")
      .setAutoCancel(true)
      .build()
    NotificationManagerCompat.from(c).notify((heure % Int.MAX_VALUE).toInt(), notification)
  }
}
