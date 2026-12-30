package fr.autobadge.detection

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.util.AtomicFile
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.FileProvider
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.IOException
import kotlin.math.roundToInt

private const val CHOIX_SAUVEGARDE = 4217

class DetectionTrajetModule : Module() {
  /** Choix de l'emplacement en cours : la réponse attendue et ce qu'il faudra écrire. */
  private var choix: Pair<Promise, String>? = null

  private val contexte: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private fun fichierDonnees() = AtomicFile(File(contexte.filesDir, "heures.json"))

  override fun definition() = ModuleDefinition {
    Name("DetectionTrajet")

    Events("onEvenement")

    OnCreate {
      Journal.surEvenement = { sendEvent("onEvenement", emptyMap<String, Any>()) }
      appContext.reactContext?.let { if (Detecteur.active(it)) Detecteur.ecouter(it) }
    }

    OnDestroy {
      Journal.surEvenement = null
    }

    AsyncFunction("etat") {
      val c = contexte
      val fine = Detecteur.permis(c, Manifest.permission.ACCESS_FINE_LOCATION)
      val approx = Detecteur.permis(c, Manifest.permission.ACCESS_COARSE_LOCATION)
      mapOf(
        "active" to Detecteur.active(c),
        "position" to when {
          Detecteur.positionToujours(c) -> "toujours"
          fine || approx -> "pendant"
          else -> "a_demander"
        },
        "positionPrecise" to fine,
        "mouvement" to if (Detecteur.mouvementPermis(c)) "ok" else "a_demander",
        "notifications" to if (NotificationManagerCompat.from(c).areNotificationsEnabled()) "ok" else "a_demander",
        "travail" to Detecteur.lieuConnu(c, "travail"),
        "maison" to Detecteur.lieuConnu(c, "maison"),
        "batterie" to Journal.batterie(c)
      )
    }

    // Sur Android, les demandes sont faites côté écran avec PermissionsAndroid.
    AsyncFunction("demanderPosition") { }
    AsyncFunction("demanderMouvement") { }
    AsyncFunction("demanderNotifications") { }

    AsyncFunction("activer") { Detecteur.activer(contexte) }

    AsyncFunction("desactiver") { Detecteur.desactiver(contexte) }

    AsyncFunction("enregistrerLieu") { nom: String, promise: Promise ->
      Detecteur.enregistrerLieu(contexte, nom) { promise.resolve(it) }
    }

    AsyncFunction("position") { promise: Promise ->
      Detecteur.positionActuelle(contexte) { p ->
        promise.resolve(p?.let {
          mapOf(
            "lat" to it.latitude,
            "lon" to it.longitude,
            "precision" to it.accuracy.roundToInt(),
            "heure" to it.time.toDouble()
          )
        })
      }
    }

    AsyncFunction("lireDonnees") {
      val f = fichierDonnees()
      if (f.baseFile.exists()) String(f.readFully(), Charsets.UTF_8) else ""
    }

    AsyncFunction("ecrireDonnees") { json: String ->
      // Écriture atomique : jamais de fichier à moitié écrit si l'app est coupée.
      val f = fichierDonnees()
      val flux = f.startWrite()
      try {
        flux.write(json.toByteArray(Charsets.UTF_8))
        f.finishWrite(flux)
      } catch (e: IOException) {
        f.failWrite(flux)
        throw e
      }
    }

    AsyncFunction("ecrireWidget") { json: String -> Widget.ecrire(contexte, json) }

    AsyncFunction("lireActions") { Widget.lireActions(contexte) }

    AsyncFunction("retirerActions") { n: Int -> Widget.retirerActions(contexte, n) }

    // Vrai si un emplacement a été choisi, faux si la personne a annulé.
    AsyncFunction("choisirSauvegarde") { nom: String, contenu: String, promise: Promise ->
      val ecran = appContext.throwingActivity
      choix?.first?.resolve(false)
      choix = Pair(promise, contenu)
      try {
        ecran.startActivityForResult(Sauvegarde.demande(nom), CHOIX_SAUVEGARDE)
      } catch (e: Exception) {
        choix = null
        promise.reject("ERR_SAUVEGARDE", "Aucune application pour enregistrer un fichier", e)
      }
    }

    OnActivityResult { _, retour ->
      if (retour.requestCode == CHOIX_SAUVEGARDE) {
        val attente = choix
        choix = null
        val uri = retour.data?.data
        if (attente != null) {
          if (retour.resultCode != Activity.RESULT_OK || uri == null) {
            attente.first.resolve(false)
          } else {
            val c = contexte
            // Un cloud peut être lent : jamais sur le fil de l'écran.
            Thread {
              try {
                Sauvegarde.choisir(c, uri, attente.second)
                attente.first.resolve(true)
              } catch (e: Exception) {
                attente.first.reject("ERR_SAUVEGARDE", e.message ?: "Emplacement refusé", e)
              }
            }.start()
          }
        }
      }
    }

    AsyncFunction("sauvegardeActive") { Sauvegarde.active(contexte) }

    AsyncFunction("sauvegarder") { json: String -> Sauvegarde.ecrire(contexte, json) }

    AsyncFunction("arreterSauvegarde") { Sauvegarde.arreter(contexte) }

    AsyncFunction("temoin") { sens: String ->
      Journal.noter(contexte, if (sens == "arrivee") "temoin_arrivee" else "temoin_depart")
    }

    AsyncFunction("lireJournal") { Journal.lire(contexte) }

    AsyncFunction("effacerJournal") { Journal.effacer(contexte) }

    // Sur Android, les mouvements sont déjà dans le journal.
    AsyncFunction("mouvements") { _: Double -> emptyList<Map<String, Any>>() }

    AsyncFunction("lireReglages") {
      Detecteur.reglages(contexte).getString("reglages", "") ?: ""
    }

    AsyncFunction("ecrireReglages") { json: String ->
      Detecteur.reglages(contexte).edit().putString("reglages", json).apply()
    }

    AsyncFunction("partager") { nom: String, contenu: String ->
      val c = contexte
      val dossier = File(c.cacheDir, "exports").apply { mkdirs() }
      val fichier = File(dossier, nom).apply { writeText(contenu) }
      val adresse = FileProvider.getUriForFile(c, "${c.packageName}.autobadge.partage", fichier)
      val envoi = Intent(Intent.ACTION_SEND).apply {
        type = "text/csv"
        putExtra(Intent.EXTRA_STREAM, adresse)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
      c.startActivity(Intent.createChooser(envoi, nom).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
  }
}
