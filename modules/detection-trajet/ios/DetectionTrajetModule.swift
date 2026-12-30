import ExpoModulesCore
import UIKit

public class DetectionTrajetModule: Module {
  private static func fichierDonnees() throws -> URL {
    try FileManager.default
      .url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
      .appendingPathComponent("heures.json")
  }

  public func definition() -> ModuleDefinition {
    Name("DetectionTrajet")

    Events("onEvenement")

    OnCreate {
      DispatchQueue.main.async { [weak self] in
        Detecteur.partage.surEvenement = { self?.sendEvent("onEvenement", [:]) }
      }
    }

    AsyncFunction("etat") { (promise: Promise) in
      Detecteur.partage.etat { promise.resolve($0) }
    }.runOnQueue(.main)

    AsyncFunction("demanderPosition") {
      Detecteur.partage.demanderPosition()
    }.runOnQueue(.main)

    AsyncFunction("demanderMouvement") { (promise: Promise) in
      Detecteur.partage.demanderMouvement { promise.resolve(nil) }
    }.runOnQueue(.main)

    AsyncFunction("demanderNotifications") { (promise: Promise) in
      Detecteur.partage.demanderNotifications { promise.resolve(nil) }
    }.runOnQueue(.main)

    AsyncFunction("activer") {
      Detecteur.partage.activer()
    }.runOnQueue(.main)

    AsyncFunction("desactiver") {
      Detecteur.partage.desactiver()
    }.runOnQueue(.main)

    AsyncFunction("enregistrerLieu") { (nom: String, promise: Promise) in
      Detecteur.partage.enregistrerLieu(nom) { promise.resolve($0) }
    }.runOnQueue(.main)

    AsyncFunction("position") { (promise: Promise) in
      Detecteur.partage.positionActuelle { p in
        guard let p = p else { return promise.resolve(nil) }
        let valeur: [String: Any] = [
          "lat": p.coordinate.latitude,
          "lon": p.coordinate.longitude,
          "precision": Int(p.horizontalAccuracy.rounded()),
          "heure": Int(p.timestamp.timeIntervalSince1970 * 1000)
        ]
        promise.resolve(valeur)
      }
    }.runOnQueue(.main)

    AsyncFunction("lireDonnees") { () -> String in
      let adresse = try Self.fichierDonnees()
      guard FileManager.default.fileExists(atPath: adresse.path) else { return "" }
      return try String(contentsOf: adresse, encoding: .utf8)
    }

    AsyncFunction("ecrireDonnees") { (json: String) in
      // Écriture atomique : jamais de fichier à moitié écrit si l'app est coupée.
      try Data(json.utf8).write(
        to: try Self.fichierDonnees(),
        options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication]
      )
    }

    // Widget iPhone : à venir. Ces fonctions existent pour que l'app soit la même des deux côtés.
    AsyncFunction("ecrireWidget") { (_: String) in }

    AsyncFunction("lireActions") { () -> String in "" }

    AsyncFunction("retirerActions") { (_: Int) in }

    // Vrai si un emplacement a été choisi, faux si la personne a annulé.
    AsyncFunction("choisirSauvegarde") { (nom: String, contenu: String, promise: Promise) in
      guard let ecran = self.appContext?.utilities?.currentViewController() else { return promise.resolve(false) }
      Sauvegarde.partage.choisir(nom: nom, contenu: contenu, depuis: ecran) { resultat in
        switch resultat {
        case .success(let choisi): promise.resolve(choisi)
        case .failure(let erreur): promise.reject("ERR_SAUVEGARDE", erreur.localizedDescription)
        }
      }
    }.runOnQueue(.main)

    AsyncFunction("sauvegardeActive") { () -> Bool in Sauvegarde.partage.active }

    AsyncFunction("sauvegarder") { (json: String) in try Sauvegarde.partage.ecrire(json) }

    AsyncFunction("arreterSauvegarde") { Sauvegarde.partage.arreter() }

    AsyncFunction("temoin") { (sens: String) in
      Detecteur.partage.noter(sens == "arrivee" ? "temoin_arrivee" : "temoin_depart")
    }.runOnQueue(.main)

    AsyncFunction("lireJournal") { () -> String in
      Journal.partage.lire()
    }

    AsyncFunction("effacerJournal") {
      Journal.partage.effacer()
    }

    AsyncFunction("mouvements") { (depuis: Double, promise: Promise) in
      Detecteur.partage.mouvements(depuis: Date(timeIntervalSince1970: depuis / 1000)) { promise.resolve($0) }
    }.runOnQueue(.main)

    AsyncFunction("lireReglages") { () -> String in
      UserDefaults.standard.string(forKey: "autobadge.reglages") ?? ""
    }

    AsyncFunction("ecrireReglages") { (json: String) in
      UserDefaults.standard.set(json, forKey: "autobadge.reglages")
    }

    AsyncFunction("partager") { (nom: String, contenu: String) in
      let adresse = FileManager.default.temporaryDirectory.appendingPathComponent(nom)
      try contenu.write(to: adresse, atomically: true, encoding: .utf8)
      let feuille = UIActivityViewController(activityItems: [adresse], applicationActivities: nil)
      let ecran = self.appContext?.utilities?.currentViewController()
      feuille.popoverPresentationController?.sourceView = ecran?.view
      ecran?.present(feuille, animated: true)
    }.runOnQueue(.main)
  }
}
