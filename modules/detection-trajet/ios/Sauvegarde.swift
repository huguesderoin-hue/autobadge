import UIKit

/// Copie des heures dans un fichier choisi par la personne : iCloud Drive, Google Drive…
/// L'app ne connaît que ce fichier-là, jamais le compte ni le reste du cloud.
final class Sauvegarde: NSObject, UIDocumentPickerDelegate {
  static let partage = Sauvegarde()
  private static let cle = "autobadge.sauvegarde"
  private var reponse: ((Result<Bool, Error>) -> Void)?

  var active: Bool { UserDefaults.standard.data(forKey: Self.cle) != nil }

  func choisir(nom: String, contenu: String, depuis ecran: UIViewController, _ fin: @escaping (Result<Bool, Error>) -> Void) {
    let temporaire = FileManager.default.temporaryDirectory.appendingPathComponent(nom)
    do {
      try Data(contenu.utf8).write(to: temporaire, options: .atomic)
    } catch {
      return fin(.failure(error))
    }
    reponse?(.success(false))
    reponse = fin
    let choix = UIDocumentPickerViewController(forExporting: [temporaire], asCopy: true)
    choix.delegate = self
    ecran.present(choix, animated: true)
  }

  func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
    guard let adresse = urls.first else { return finir(.success(false)) }
    let ouvert = adresse.startAccessingSecurityScopedResource()
    defer { if ouvert { adresse.stopAccessingSecurityScopedResource() } }
    do {
      let marque = try adresse.bookmarkData()
      UserDefaults.standard.set(marque, forKey: Self.cle)
      finir(.success(true))
    } catch {
      finir(.failure(error))
    }
  }

  func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
    finir(.success(false))
  }

  private func finir(_ resultat: Result<Bool, Error>) {
    reponse?(resultat)
    reponse = nil
  }

  func ecrire(_ contenu: String) throws {
    guard let marque = UserDefaults.standard.data(forKey: Self.cle) else { return }
    var perimee = false
    let adresse = try URL(resolvingBookmarkData: marque, bookmarkDataIsStale: &perimee)
    let ouvert = adresse.startAccessingSecurityScopedResource()
    defer { if ouvert { adresse.stopAccessingSecurityScopedResource() } }
    var erreurCoordination: NSError?
    var erreurEcriture: Error?
    NSFileCoordinator().coordinate(writingItemAt: adresse, options: .forReplacing, error: &erreurCoordination) { cible in
      do {
        try Data(contenu.utf8).write(to: cible)
      } catch {
        erreurEcriture = error
      }
    }
    if let erreur = erreurCoordination ?? erreurEcriture { throw erreur }
    if perimee, let neuve = try? adresse.bookmarkData() {
      UserDefaults.standard.set(neuve, forKey: Self.cle)
    }
  }

  func arreter() {
    UserDefaults.standard.removeObject(forKey: Self.cle)
  }
}
