package fr.autobadge.detection

import android.content.Context
import android.content.Intent
import android.net.Uri
import java.io.IOException

/**
 * Copie des heures dans un fichier choisi par la personne : Google Drive, OneDrive…
 * L'app ne connaît que ce fichier-là, jamais le compte ni le reste du cloud.
 */
object Sauvegarde {
  private const val DROITS = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION

  private fun memoire(c: Context) = c.getSharedPreferences("autobadge_sauvegarde", Context.MODE_PRIVATE)

  fun demande(nom: String): Intent = Intent(Intent.ACTION_CREATE_DOCUMENT)
    .addCategory(Intent.CATEGORY_OPENABLE)
    .setType("application/json")
    .putExtra(Intent.EXTRA_TITLE, nom)
    .addFlags(DROITS or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)

  fun choisir(c: Context, uri: Uri, contenu: String) {
    // Sans droit durable, la sauvegarde s'arrêterait au prochain redémarrage : autant le dire tout de suite.
    c.contentResolver.takePersistableUriPermission(uri, DROITS)
    ecrireDans(c, uri, contenu)
    val ancien = memoire(c).getString("uri", null)
    if (ancien != null && ancien != uri.toString()) lacher(c, ancien)
    memoire(c).edit().putString("uri", uri.toString()).commit()
  }

  fun active(c: Context) = memoire(c).getString("uri", null) != null

  fun ecrire(c: Context, contenu: String) {
    val uri = memoire(c).getString("uri", null) ?: return
    ecrireDans(c, Uri.parse(uri), contenu)
  }

  fun arreter(c: Context) {
    memoire(c).getString("uri", null)?.let { lacher(c, it) }
    memoire(c).edit().clear().commit()
  }

  private fun ecrireDans(c: Context, uri: Uri, contenu: String) {
    val flux = c.contentResolver.openOutputStream(uri, "wt") ?: throw IOException("Fichier de sauvegarde inaccessible")
    flux.use { it.write(contenu.toByteArray(Charsets.UTF_8)) }
  }

  private fun lacher(c: Context, uri: String) {
    try {
      c.contentResolver.releasePersistableUriPermission(Uri.parse(uri), DROITS)
    } catch (_: SecurityException) {
      // Le droit avait déjà disparu.
    }
  }
}
