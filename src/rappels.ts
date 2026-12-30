import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { courante, Donnees, rappels } from './coeur';

// Sans ça, rien ne s'affiche quand l'appli est ouverte, par exemple juste après « Automatique ».
if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async (n) => ({ shouldShowBanner: true, shouldShowList: true, shouldSetBadge: false, shouldPlaySound: n.request.identifier !== 'auto' }),
  });
}

let file = Promise.resolve();

/** Reprogramme tout d'après l'état actuel : un rappel devenu inutile disparaît. */
export function programmer(d: Donnees, t: number) {
  if (Platform.OS === 'web') return;
  file = file.then(async () => {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('rappels', {
        name: 'Rappels d’oubli', importance: Notifications.AndroidImportance.DEFAULT,
      });
    }
    await Notifications.setNotificationCategoryAsync('start', [
      { identifier: 'start-prevu', buttonTitle: 'Oui, depuis l’heure prévue' },
      { identifier: 'off', buttonTitle: 'Jour off' },
      { identifier: 'plus-tard', buttonTitle: 'Pas encore', options: { opensAppToForeground: false } },
    ]);
    await Notifications.setNotificationCategoryAsync('stop', [
      { identifier: 'stop', buttonTitle: 'Arrêter maintenant' },
      { identifier: 'stop-prevu', buttonTitle: 'Fini à l’heure prévue' },
    ]);
    await Notifications.setNotificationCategoryAsync('sortie', [
      { identifier: 'partir', buttonTitle: 'Oui, arrêter à cette heure' },
      { identifier: 'encore', buttonTitle: 'Je travaille encore', options: { opensAppToForeground: false } },
    ]);
    await Notifications.setNotificationCategoryAsync('pause', [{ identifier: 'reprendre', buttonTitle: 'Reprendre' }]);
    await Notifications.setNotificationCategoryAsync('deja', [
      { identifier: 'start', buttonTitle: 'Démarrer maintenant' },
      { identifier: 'start-prevu', buttonTitle: 'Depuis l’heure prévue' },
    ]);
    // Une question déjà réglée ne reste pas affichée.
    const j = courante(d, t);
    if (j) await Notifications.dismissNotificationAsync(`start-${j.jour}`).catch(() => {});
    if (j?.fin) await Notifications.dismissNotificationAsync(`stop-${j.jour}`).catch(() => {});
    await Notifications.cancelAllScheduledNotificationsAsync();
    for (const x of rappels(d, t)) {
      await Notifications.scheduleNotificationAsync({
        identifier: x.id,
        content: { title: x.titre, body: x.texte, categoryIdentifier: x.type, data: { id: x.id } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: x.heure, channelId: 'rappels' },
      });
    }
  }).catch(() => {});
}

/** Confirmation de l'automatique : visible, mais sans son. */
export async function annoncer(id: string, titre: string, texte: string) {
  if (Platform.OS === 'web') return;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('badges', { name: 'Arrivées et départs', importance: Notifications.AndroidImportance.LOW });
  }
  await Notifications.scheduleNotificationAsync({
    identifier: id, content: { title: titre, body: texte, sound: false }, trigger: Platform.OS === 'android' ? { channelId: 'badges' } : null,
  }).catch(() => {});
}
/** L'automatique vient d'être activé alors que la personne est déjà au travail. */
export async function demanderStart(jour: string, lieu: string) {
  if (Platform.OS === 'web') return;
  await Notifications.scheduleNotificationAsync({
    identifier: `start-${jour}`,
    content: { title: 'Tu es déjà au travail ?', body: `${lieu} : ta journée n’a pas démarré. Depuis quand ?`, categoryIdentifier: 'deja' },
    trigger: Platform.OS === 'android' ? { channelId: 'rappels' } : null,
  }).catch(() => {});
}
export const retirer = (id: string) => (Platform.OS === 'web' ? Promise.resolve() : Notifications.dismissNotificationAsync(id).catch(() => {}));

export type Reponse = { action: string; id: string };
export function ecouter(f: (r: Reponse) => void) {
  if (Platform.OS === 'web') return () => {};
  const traiter = (r: Notifications.NotificationResponse) => {
    f({ action: r.actionIdentifier, id: r.notification.request.identifier });
    Notifications.dismissNotificationAsync(r.notification.request.identifier).catch(() => {});
    Notifications.clearLastNotificationResponse();
  };
  const derniere = Notifications.getLastNotificationResponse();
  if (derniere) traiter(derniere);
  const s = Notifications.addNotificationResponseReceivedListener(traiter);
  return () => s.remove();
}
export const demander = () => Notifications.requestPermissionsAsync();
export const permises = async () => Platform.OS === 'web' || (await Notifications.getPermissionsAsync()).granted;
