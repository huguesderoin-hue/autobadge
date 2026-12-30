import ExpoModulesCore
import UIKit

public class DetectionTrajetModule: Module {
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
