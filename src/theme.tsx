import { ReactNode } from 'react';
import { Pressable, StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';

export const JAUNE = '#FFC92E', NOIR = '#14161F', BLANC = '#FFFFFF';
export const GRIS = '#232735', GRIS2 = '#3B4156', CLAIR = '#C9CDDB';

export const heure = (t: number) => {
  const d = new Date(t);
  return `${d.getHours()}h${String(d.getMinutes()).padStart(2, '0')}`;
};
export const duree = (m: number) => `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`;
export const signe = (m: number) => (m === 0 ? 'pile à l’heure' : `${m > 0 ? '+' : '−'}${duree(Math.abs(m))} ${m > 0 ? 'en plus' : 'en moins'}`);

const f = { moyen: 'Archivo-Moyen', gras: 'Archivo-Gras', chiffres: 'Archivo-Chiffres' };
export function T({ children, style, gras, chiffres, ...p }:
  { children: ReactNode; style?: StyleProp<TextStyle>; gras?: boolean; chiffres?: boolean; numberOfLines?: number; accessibilityRole?: 'header' }) {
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

const s = StyleSheet.create({
  bouton: { borderRadius: 28, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  rond: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  ligne: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 70, gap: 8, borderBottomWidth: 1, borderBottomColor: GRIS2 },
  pas: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  valeur: { color: BLANC, fontSize: 30, lineHeight: 34, minWidth: 74, textAlign: 'center' },
});
