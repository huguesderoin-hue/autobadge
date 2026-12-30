// Android : confie les heures, et rien d'autre, à la sauvegarde Google du téléphone.
// Sur iPhone, le fichier est déjà compris dans la sauvegarde iCloud.
const { withAndroidManifest, withDangerousMod, AndroidConfig } = require('expo/config-plugins');
const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const SEUL = '<include domain="file" path="heures.json"/>';
const FICHIERS = {
  // Android 11 et avant.
  autobadge_sauvegarde_11: `<full-backup-content>${SEUL}</full-backup-content>`,
  autobadge_sauvegarde: `<data-extraction-rules><cloud-backup>${SEUL}</cloud-backup><device-transfer>${SEUL}</device-transfer></data-extraction-rules>`,
};

module.exports = (config) => {
  config = withAndroidManifest(config, (c) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults).$;
    app['android:allowBackup'] = 'true';
    app['android:fullBackupContent'] = '@xml/autobadge_sauvegarde_11';
    app['android:dataExtractionRules'] = '@xml/autobadge_sauvegarde';
    return c;
  });
  return withDangerousMod(config, ['android', (c) => {
    const dossier = join(c.modRequest.platformProjectRoot, 'app/src/main/res/xml');
    mkdirSync(dossier, { recursive: true });
    for (const [nom, x] of Object.entries(FICHIERS)) writeFileSync(join(dossier, `${nom}.xml`), `<?xml version="1.0" encoding="utf-8"?>\n${x}\n`);
    return c;
  }]);
};
