import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { Donnees, rappels } from './coeur';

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
