import { ReactNode } from 'react';
import { Pressable, StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

export const JAUNE = '#FFC92E', NOIR = '#14161F', BLANC = '#FFFFFF';
export const GRIS = '#232735', GRIS2 = '#3B4156', CLAIR = '#C9CDDB';

export const heure = (t: number) => {
  const d = new Date(t);
  return `${d.getHours()}h${String(d.getMinutes()).padStart(2, '0')}`;
};
export const duree = (m: number) => `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`;
/** « 7 h 45 » */
export const dur = (m: number) => (m < 60 ? `${m}\u00A0min` : `${Math.floor(m / 60)}\u00A0h${m % 60 ? `\u00A0${String(m % 60).padStart(2, '0')}` : ''}`);
export const h = (t: number) => { const d = new Date(t); return `${d.getHours()}\u00A0h\u00A0${String(d.getMinutes()).padStart(2, '0')}`; };
/** Heures supplémentaires : « +13 min », « +1h05 ». */
export const plus = (m: number) => (m < 1 ? '0\u00A0min' : m < 60 ? `+${m}\u00A0min` : `+${duree(m)}`);
export const solde = (m: number) => `${m > 0 ? '+' : m < 0 ? '−' : ''}${duree(Math.abs(m))}`;
export const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
export const MC = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
export const JL = ['', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.', 'Dim.'];
export const JN = ['', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
export const POSTES = { M: 'Matin', A: 'Après-midi', N: 'Nuit', R: 'Repos' } as const;
export const CHAMP = '#2A2F40', ROUGE = '#E8553C';

const TRACES = {
  badge: 'M12 9v4l2 2M10 2h4M12 5a8 8 0 100 16 8 8 0 000-16z',
  semaine: 'M5 5h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2zM3 10h18M8 3v4M16 3v4',
  export: 'M12 3v12M7 10l5 5 5-5M4 20h16',
  reglages: 'M3 8h9M18 8h3M3 16h3M12 16h9M15 5a3 3 0 100 6 3 3 0 000-6zM9 13a3 3 0 100 6 3 3 0 000-6z',
  fleche: 'M4 12h15M13 6l6 6-6 6', suite: 'M9 5l7 7-7 7', bas: 'M6 9l6 6 6-6', haut: 'M6 15l6-6 6 6', coche: 'M5 12.5l4.5 4.5L19 7.5',
  repas: 'M6 2v7a3 3 0 006 0V2M9 2v20M18 22V2c-3 1-4 5-4 11h4',
  nuage: 'M7 19a4.5 4.5 0 01-.6-8.96A6 6 0 0118 9.5a4.8 4.8 0 01-.8 9.5zM12 16v-5M9.8 13l2.2-2.2 2.2 2.2',
  lieu: 'M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11z',
};
export function Icone({ nom, taille = 24, couleur = JAUNE }: { nom: keyof typeof TRACES; taille?: number; couleur?: string }) {
  return (
    <Svg width={taille} height={taille} viewBox="0 0 24 24" fill="none">
      <Path d={TRACES[nom]} stroke={couleur} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
      {nom === 'lieu' && <Circle cx={12} cy={10} r={2.5} stroke={couleur} strokeWidth={2.2} />}
    </Svg>
  );
}

export const ligne = { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 } as const;
export function Lien({ texte, action, encre = BLANC, taille = 16 }: { texte: string; action: () => void; encre?: string; taille?: number }) {
  return (
    <Pressable accessibilityRole="button" onPress={action} style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
      <T gras style={{ color: encre, fontSize: taille, lineHeight: 22, textDecorationLine: 'underline' }}>{texte}</T>
    </Pressable>
  );
}
/** Le cadre des heures supplémentaires. */
export function CadreSupp({ total }: { total: number }) {
  return (
    <View style={{ ...ligne, borderWidth: 2, borderColor: JAUNE, borderRadius: 22, paddingHorizontal: 18, paddingVertical: 10 }}>
      <T gras style={{ color: BLANC, fontSize: 16, flexShrink: 1 }}>Heures supplémentaires</T>
      <T chiffres style={{ color: JAUNE, fontSize: 32, lineHeight: 36 }}>{plus(total)}</T>
    </View>
  );
}

const f = { moyen: 'Archivo-Moyen', gras: 'Archivo-Gras', chiffres: 'Archivo-Chiffres' };
export function T({ children, style, gras, chiffres, ...p }:
  { children: ReactNode; style?: StyleProp<TextStyle>; gras?: boolean; chiffres?: boolean; numberOfLines?: number; accessibilityRole?: 'header' | 'alert' }) {
  return (
    <Text maxFontSizeMultiplier={chiffres ? 1 : 1.3} {...p}
      style={[{ fontFamily: chiffres ? f.chiffres : gras ? f.gras : f.moyen, fontSize: 17, lineHeight: 24 }, style]}>{children}</Text>
  );
}

export function Bouton({ texte, action, fond, encre, haut = 64, taille = 20, contour, inactif, style }:
  { texte: string; action: () => void; fond?: string; encre: string; haut?: number; taille?: number; contour?: string; inactif?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable accessibilityRole="button" disabled={inactif} onPress={action} style={({ pressed }) => [
      s.bouton, { minHeight: haut, backgroundColor: fond ?? 'transparent', borderWidth: contour ? 2 : 0, borderColor: contour, opacity: inactif ? 0.35 : pressed ? 0.7 : 1 }, style,
    ]}>
      <T gras style={{ color: encre, fontSize: taille, lineHeight: taille * 1.25 }}>{texte}</T>
    </Pressable>
  );
}

export function Rond({ texte, nom, action, inactif, fond = GRIS2, encre = BLANC }:
  { texte: string; nom: string; action: () => void; inactif?: boolean; fond?: string; encre?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={nom} disabled={inactif} onPress={action}
      style={({ pressed }) => [s.rond, { backgroundColor: fond, opacity: inactif ? 0.35 : pressed ? 0.6 : 1 }]}>
      <T gras style={{ color: encre, fontSize: 22, lineHeight: 26 }}>{texte}</T>
    </Pressable>
  );
}

export function Pas({ nom, valeur, moins, plus, dernier }:
  { nom: string; valeur: string; moins: () => void; plus: () => void; dernier?: boolean }) {
  return (
    <View style={[s.ligne, dernier && { borderBottomWidth: 0 }]}>
      <T gras style={{ color: BLANC, fontSize: 16, flexShrink: 1 }}>{nom}</T>
      <View style={s.pas}>
        <Rond texte="−" nom={`${nom}, moins`} action={moins} />
        <T chiffres style={s.valeur}>{valeur}</T>
        <Rond texte="+" nom={`${nom}, plus`} action={plus} />
      </View>
    </View>
  );
}

export function Choix<V extends string>({ options, valeur, action }: { options: [V, string][]; valeur?: V; action: (v: V) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map(([v, nom]) => (
        <Pressable key={v} accessibilityRole="button" accessibilityState={{ selected: v === valeur }} onPress={() => action(v)}
          style={{ flexGrow: 1, minHeight: 48, borderRadius: 16, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: v === valeur ? JAUNE : CHAMP }}>
          <T gras style={{ color: v === valeur ? NOIR : BLANC, fontSize: 16, lineHeight: 21 }}>{nom}</T>
        </Pressable>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  bouton: { borderRadius: 28, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  rond: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  ligne: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 70, gap: 8, borderBottomWidth: 1, borderBottomColor: GRIS2 },
  pas: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  valeur: { color: BLANC, fontSize: 30, lineHeight: 34, minWidth: 74, textAlign: 'center' },
});
