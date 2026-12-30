import ExpoModulesCore
import UIKit

/// Appelé à chaque démarrage, y compris quand iOS relance l'app tout seul en
/// arrière-plan. Le détecteur doit exister tout de suite, sinon l'événement est perdu.
public class DetectionTrajetLancement: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    // Clé présente seulement quand c'est un événement de position qui relance l'app.
    Detecteur.partage.demarrer(
      parPosition: launchOptions?[.location] != nil,
      enFond: application.applicationState == .background
    )
    return true
  }
}
