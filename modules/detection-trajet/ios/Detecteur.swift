import CoreLocation
import CoreMotion
import Foundation
import UIKit
import UserNotifications

/// Écoute trois signaux peu gourmands qui réveillent l'app même fermée :
/// les visites, les zones autour des lieux enregistrés, les gros déplacements.
/// À n'utiliser que depuis le fil principal.
final class Detecteur: NSObject, CLLocationManagerDelegate {
  static let partage = Detecteur()
  static let rayon: CLLocationDistance = 150
  static let prefixe = "test-"

  var surEvenement: (() -> Void)?

  private var gestionnaire: CLLocationManager?
  private let mouvement = CMMotionActivityManager()
  private let reglages = UserDefaults.standard
  private var relancee = false
  private var attentePosition: ((CLLocation?) -> Void)?

  var active: Bool { reglages.bool(forKey: "autobadge.active") }

  func demarrer(parPosition: Bool, enFond: Bool) {
    relancee = enFond
    UIDevice.current.isBatteryMonitoringEnabled = true
    _ = preparer()
    if active {
      noter("lancement", detail: parPosition ? "réveillée par iOS" : enFond ? "en arrière-plan" : "ouverte")
      ecouter()
    }
  }

  @discardableResult
  private func preparer() -> CLLocationManager {
    if let existant = gestionnaire { return existant }
    let nouveau = CLLocationManager()
    nouveau.delegate = self
    gestionnaire = nouveau
    return nouveau
  }

  // MARK: Marche / arrêt

  func activer() {
    reglages.set(true, forKey: "autobadge.active")
    noter("reglage", detail: "détection activée")
    ecouter()
  }

  func desactiver() {
    reglages.set(false, forKey: "autobadge.active")
    let g = preparer()
    g.stopMonitoringVisits()
    g.stopMonitoringSignificantLocationChanges()
    // iOS partage les zones entre toutes les parties de l'app : on ne touche qu'à celles du test.
    g.monitoredRegions.filter { $0.identifier.hasPrefix(Detecteur.prefixe) }.forEach { g.stopMonitoring(for: $0) }
    noter("reglage", detail: "détection arrêtée")
  }

  private func ecouter() {
    let g = preparer()
    g.startMonitoringVisits()
    if CLLocationManager.significantLocationChangeMonitoringAvailable() {
      g.startMonitoringSignificantLocationChanges()
    }
    surveillerZones()
  }

  private func surveillerZones() {
    guard CLLocationManager.isMonitoringAvailable(for: CLCircularRegion.self) else { return }
    let g = preparer()
    for nom in ["travail", "maison"] {
      guard let centre = lieu(nom) else { continue }
      let zone = CLCircularRegion(center: centre.coordinate, radius: Detecteur.rayon, identifier: Detecteur.prefixe + nom)
      zone.notifyOnEntry = true
      zone.notifyOnExit = true
      g.startMonitoring(for: zone)
    }
  }

  // MARK: Autorisations

  func demanderPosition() {
    let g = preparer()
    if g.authorizationStatus == .notDetermined {
      g.requestWhenInUseAuthorization()
    } else {
      g.requestAlwaysAuthorization()
    }
  }

  func demanderMouvement(_ fini: @escaping () -> Void) {
    guard CMMotionActivityManager.isActivityAvailable() else { return fini() }
    // Une première lecture suffit à faire apparaître la demande d'Apple.
    mouvement.queryActivityStarting(from: Date(timeIntervalSinceNow: -60), to: Date(), to: .main) { _, _ in
      fini()
    }
  }

  func demanderNotifications(_ fini: @escaping () -> Void) {
    UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { _, _ in fini() }
  }

  func etat(_ fini: @escaping ([String: Any]) -> Void) {
    let g = preparer()
    let position: String
    switch g.authorizationStatus {
    case .authorizedAlways: position = "toujours"
    case .authorizedWhenInUse: position = "pendant"
    case .notDetermined: position = "a_demander"
    default: position = "refusee"
    }
    let mouvements: String
    if !CMMotionActivityManager.isActivityAvailable() {
      mouvements = "absent"
    } else {
      switch CMMotionActivityManager.authorizationStatus() {
      case .authorized: mouvements = "ok"
      case .notDetermined: mouvements = "a_demander"
      default: mouvements = "refusee"
      }
    }
    let base: [String: Any] = [
      "active": active,
      "position": position,
      "positionPrecise": g.accuracyAuthorization == .fullAccuracy,
      "mouvement": mouvements,
      "travail": lieu("travail") != nil,
      "maison": lieu("maison") != nil,
      "batterie": batterie()
    ]
    UNUserNotificationCenter.current().getNotificationSettings { r in
      var resultat = base
      switch r.authorizationStatus {
      case .notDetermined: resultat["notifications"] = "a_demander"
      case .denied: resultat["notifications"] = "refusee"
      default: resultat["notifications"] = "ok"
      }
      fini(resultat)
    }
  }

  // MARK: Lieux (gardés sur le téléphone, jamais exportés)

  private func lieu(_ nom: String) -> CLLocation? {
    guard let p = reglages.array(forKey: "autobadge.lieu.\(nom)") as? [Double], p.count == 2 else { return nil }
    return CLLocation(latitude: p[0], longitude: p[1])
  }

  func enregistrerLieu(_ nom: String, _ fini: @escaping (Bool) -> Void) {
    attentePosition?(nil)
    attentePosition = { [weak self] position in
      guard let self = self, let p = position else { return fini(false) }
      self.reglages.set([p.coordinate.latitude, p.coordinate.longitude], forKey: "autobadge.lieu.\(nom)")
      self.noter("reglage", detail: "lieu \(nom) enregistré")
      if self.active { self.surveillerZones() }
      fini(true)
    }
    chercherPosition()
  }

  /// La vraie position du téléphone, maintenant. `nil` si elle est refusée ou introuvable.
  func positionActuelle(_ fini: @escaping (CLLocation?) -> Void) {
    attentePosition?(nil)
    attentePosition = fini
    chercherPosition()
  }

  private func chercherPosition() {
    let g = preparer()
    switch g.authorizationStatus {
    case .notDetermined:
      // La réponse arrive dans locationManagerDidChangeAuthorization, qui relance la recherche.
      g.requestWhenInUseAuthorization()
    case .authorizedAlways, .authorizedWhenInUse:
      g.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
      g.requestLocation()
    default:
      let attente = attentePosition
      attentePosition = nil
      attente?(nil)
    }
  }

  private func nommer(_ position: CLLocation) -> (nom: String, distance: Int?) {
    let travail = lieu("travail").map { $0.distance(from: position) }
    let distance = travail.map { Int(($0 / 50).rounded()) * 50 }
    if let d = travail, d <= Detecteur.rayon + 50 { return ("travail", distance) }
    if let m = lieu("maison"), m.distance(from: position) <= Detecteur.rayon + 50 { return ("maison", distance) }
    return ("autre", distance)
  }

  // MARK: Journal

  func noter(_ type: String, heure: Date = Date(), lieu: String? = nil, distance: Int? = nil, detail: String? = nil) {
    let etatApp: String
    if UIApplication.shared.applicationState != .background {
      relancee = false
      etatApp = "ouverte"
    } else {
      etatApp = relancee ? "relancee" : "arriere_plan"
    }
    var e: [String: Any] = [
      "type": type,
      "heure": Int(heure.timeIntervalSince1970 * 1000),
      "recu": Int(Date().timeIntervalSince1970 * 1000),
      "batterie": batterie(),
      "etat": etatApp
    ]
    if let lieu = lieu { e["lieu"] = lieu }
    if let distance = distance { e["distance"] = distance }
    if let detail = detail { e["detail"] = detail }
    Journal.partage.ajouter(e)
    surEvenement?()
  }

  private func batterie() -> Int {
    let niveau = UIDevice.current.batteryLevel
    return niveau < 0 ? -1 : Int((niveau * 100).rounded())
  }

  private func prevenir(_ titre: String, _ heure: Date) {
    let format = DateFormatter()
    format.locale = Locale(identifier: "fr_FR")
    format.dateFormat = "H'h'mm"
    let contenu = UNMutableNotificationContent()
    contenu.title = titre
    contenu.body = "Heure retenue : \(format.string(from: heure))"
    contenu.sound = .default
    UNUserNotificationCenter.current().add(
      UNNotificationRequest(identifier: UUID().uuidString, content: contenu, trigger: nil)
    )
  }

  func mouvements(depuis: Date, _ fini: @escaping ([[String: Any]]) -> Void) {
    guard CMMotionActivityManager.isActivityAvailable(),
          CMMotionActivityManager.authorizationStatus() == .authorized else { return fini([]) }
    mouvement.queryActivityStarting(from: depuis, to: Date(), to: .main) { liste, _ in
      fini((liste ?? []).compactMap { a in
        // Une activité peu sûrement reconnue fait plus de mal que de bien.
        guard a.confidence != .low else { return nil }
        let mode: String
        if a.automotive { mode = "vehicule" }
        else if a.cycling { mode = "velo" }
        else if a.walking || a.running { mode = "marche" }
        else if a.stationary { mode = "immobile" }
        else { return nil }
        return ["debut": Int(a.startDate.timeIntervalSince1970 * 1000), "mode": mode]
      })
    }
  }

  // MARK: Réveils envoyés par iOS

  func locationManager(_ manager: CLLocationManager, didVisit visit: CLVisit) {
    let position = CLLocation(latitude: visit.coordinate.latitude, longitude: visit.coordinate.longitude)
    let (nom, distance) = nommer(position)
    if visit.departureDate == .distantFuture {
      let heure = visit.arrivalDate == .distantPast ? Date() : visit.arrivalDate
      noter("visite_arrivee", heure: heure, lieu: nom, distance: distance)
      if nom != "maison" { prevenir("Arrivée détectée (visite)", heure) }
    } else {
      noter("visite_depart", heure: visit.departureDate, lieu: nom, distance: distance)
      if nom != "maison" { prevenir("Départ détecté (visite)", visit.departureDate) }
    }
  }

  private func nomDuTest(_ zone: CLRegion) -> String? {
    zone.identifier.hasPrefix(Detecteur.prefixe) ? String(zone.identifier.dropFirst(Detecteur.prefixe.count)) : nil
  }

  func locationManager(_ manager: CLLocationManager, didEnterRegion region: CLRegion) {
    guard let nom = nomDuTest(region) else { return }
    noter("zone_entree", lieu: nom)
    if nom == "travail" { prevenir("Arrivée détectée (zone)", Date()) }
  }

  func locationManager(_ manager: CLLocationManager, didExitRegion region: CLRegion) {
    guard let nom = nomDuTest(region) else { return }
    noter("zone_sortie", lieu: nom)
    if nom == "travail" { prevenir("Départ détecté (zone)", Date()) }
  }

  func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
    guard let derniere = locations.last else { return }
    if let attente = attentePosition {
      attentePosition = nil
      attente(derniere)
      return
    }
    let (nom, distance) = nommer(derniere)
    noter("deplacement", heure: derniere.timestamp, lieu: nom, distance: distance)
  }

  func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
    if let attente = attentePosition {
      attentePosition = nil
      attente(nil)
    }
    if active { noter("erreur", detail: error.localizedDescription) }
  }

  func locationManager(_ manager: CLLocationManager, monitoringDidFailFor region: CLRegion?, withError error: Error) {
    noter("erreur", detail: "zone \(region?.identifier ?? "?") : \(error.localizedDescription)")
  }

  func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
    if attentePosition != nil && manager.authorizationStatus != .notDetermined { chercherPosition() }
    if active { ecouter() }
    surEvenement?()
  }
}
