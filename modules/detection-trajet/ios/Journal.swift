import Foundation

/// Une ligne JSON par événement, dans un fichier qui ne quitte pas le téléphone.
final class Journal {
  static let partage = Journal()

  private let file = DispatchQueue(label: "fr.autobadge.journal")
  private let adresse: URL

  private init() {
    let dossier = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    try? FileManager.default.createDirectory(at: dossier, withIntermediateDirectories: true)
    adresse = dossier.appendingPathComponent("journal.jsonl")
  }

  func ajouter(_ evenement: [String: Any]) {
    file.sync {
      guard var ligne = try? JSONSerialization.data(withJSONObject: evenement) else { return }
      ligne.append(0x0A)
      if let poignee = try? FileHandle(forWritingTo: adresse) {
        defer { try? poignee.close() }
        _ = try? poignee.seekToEnd()
        try? poignee.write(contentsOf: ligne)
      } else {
        // Lisible téléphone verrouillé (après un premier déverrouillage) : les réveils arrivent écran éteint.
        try? ligne.write(to: adresse, options: [.completeFileProtectionUntilFirstUserAuthentication])
      }
    }
  }

  func lire() -> String {
    file.sync { (try? String(contentsOf: adresse, encoding: .utf8)) ?? "" }
  }

  func effacer() {
    file.sync { try? FileManager.default.removeItem(at: adresse) }
  }
}
