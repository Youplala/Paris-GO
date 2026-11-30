import { Image } from 'expo-image';
import { SymbolView } from '@/components/symbol';
import { Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import { ScreenHeader } from '@/components/ui/screen-header';
import { PROJECT_URL } from '@/constants/legal';
import { Fonts, Palette, Radius, Spacing, Typography } from '@/constants/theme';

const links = [
  { label: 'L’Observatoire et la campagne', detail: 'Le projet participatif du CAUE de Paris', icon: 'safari' as const, url: 'https://observatoire-photo.paris/about' },
  { label: 'Règlement et mode d’emploi', detail: 'Sur le site officiel : menu Aide, puis Règlement ou Mode d’emploi', icon: 'doc.text' as const, url: 'https://observatoire-photo.paris/' },
  { label: 'Le site de Paris GO', detail: 'Découvrir le projet', icon: 'safari' as const, url: 'https://youplala.github.io/reprise/' },
  { label: 'Le code sur GitHub', detail: 'Open source · licence MIT', icon: 'chevron.left.forwardslash.chevron.right' as const, url: PROJECT_URL },
  { label: 'Confidentialité', detail: 'Comprendre l’usage de vos données', icon: 'hand.raised' as const, url: 'https://youplala.github.io/reprise/confidentialite/' },
];

const profiles = [
  { label: 'GitHub', url: 'https://github.com/Youplala', icon: require('../../../assets/images/social/github.svg') },
  { label: 'LinkedIn', url: 'https://www.linkedin.com/in/eliebrosset/', icon: require('../../../assets/images/social/linkedin.svg') },
];

async function openLink(url: string) {
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert('Lien indisponible', `Vous pouvez utiliser cette adresse : ${url.replace(/^mailto:/, '')}`);
  }
}

/** Une feuille ouverte depuis l'accueil (bouton ⓘ), et non plus un onglet. */
export function AboutScreen() {
  const router = useRouter();
  return (
    <View style={styles.screen}>
      {/* Feuille sous iOS (elle commence sous l'encoche) ; plein écran sous Android, sous la barre d'état. */}
      <ScreenHeader title="À propos" variant="sheet" safeTop={Platform.OS !== 'ios'} onClose={() => router.back()} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.story}>
          <View style={styles.author}>
            <View accessibilityElementsHidden style={styles.avatar}>
              <Text style={styles.initials}>ÉB</Text>
            </View>
            <View style={styles.identityCopy}>
              <Text style={styles.caption}>Derrière l’app</Text>
              <Text accessibilityRole="header" style={styles.developer}>Élie Brosset</Text>
            </View>
          </View>
          <Text style={styles.body}>
            Je développe Paris GO seul, sur mon temps libre, pour vous aider à retrouver les points de vue d’autrefois et les photographier à nouveau.
          </Text>
          <View style={styles.profiles}>
            {profiles.map((profile) => (
              <Pressable key={profile.url} accessibilityRole="link"
                accessibilityLabel={`${profile.label} d’Élie Brosset`}
                accessibilityHint="Ouvre le profil dans votre navigateur"
                onPress={() => openLink(profile.url)}
                style={({ pressed }) => [styles.profile, pressed && styles.pressed]}>
                <Image source={profile.icon} style={styles.profileIcon} accessibilityElementsHidden />
                <Text style={styles.linkTitle}>{profile.label}</Text>
                <SymbolView name="arrow.up.right" size={12} tintColor={Palette.inkSoft} />
              </Pressable>
            ))}
          </View>
          <Text style={styles.body}>
            Une idée de fonctionnalité, un bug à signaler ou un autre retour ? Écrivez-moi !
          </Text>
          <Pressable accessibilityRole="link" accessibilityLabel="Contacter Élie"
            accessibilityHint="Ouvre votre application de messagerie"
            onPress={() => openLink('mailto:parisgo@eliebrosset.com')}
            style={({ pressed }) => [styles.contact, pressed && styles.contactPressed]}>
            <SymbolView name="envelope.fill" size={22} tintColor={Palette.go} />
            <View style={styles.linkCopy}>
              <Text style={[styles.linkTitle, styles.contactTitle]}>On en parle ?</Text>
              <Text selectable style={styles.contactAddress}>parisgo@eliebrosset.com</Text>
            </View>
            <SymbolView name="arrow.up.right" size={14} tintColor={Palette.go} />
          </Pressable>
        </View>

        <View style={styles.links}>
          {links.map((link, index) => (
            <Pressable key={link.url} accessibilityRole="link" accessibilityLabel={link.label}
              accessibilityHint={link.url.startsWith('mailto:') ? 'Ouvre votre application de messagerie' : 'Ouvre le lien dans votre navigateur'}
              onPress={() => openLink(link.url)}
              style={({ pressed }) => [styles.link, index > 0 && styles.linkBorder, pressed && styles.pressed]}>
              <SymbolView name={link.icon} size={21} tintColor={Palette.parisBlue} />
              <View style={styles.linkCopy}>
                <Text style={styles.linkTitle}>{link.label}</Text>
                <Text style={styles.linkDetail}>{link.detail}</Text>
              </View>
              <SymbolView name="arrow.up.right" size={13} tintColor={Palette.inkSoft} />
            </Pressable>
          ))}
        </View>

        <Text style={styles.body}>
          L’Observatoire photo participatif des paysages parisiens invite chacun à photographier
          un même lieu au fil du temps pour documenter les transformations de Paris. Le CAUE de
          Paris porte cette démarche avec la Ville de Paris et la BHVP. Paris GO vous aide à
          retrouver les points de vue et à préparer votre contribution ; l’Observatoire reçoit
          les dépôts et décide de leur publication après modération.
        </Text>

        <Text style={styles.promise}>Gratuite, sans compte et sans publicité.</Text>
        <Text style={styles.credits}>
          Les archives sont conservées par la Bibliothèque historique de la Ville de Paris.
          Les photos actuelles et la campagne participative sont publiées par l’Observatoire, animé par le CAUE de Paris.
        </Text>
        <Text style={styles.credits}>
          Paris GO n’est ni éditée ni approuvée par ces institutions. Le code est libre ; les photographies conservent leurs droits.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Palette.fog },
  content: { padding: Spacing.three, paddingTop: Spacing.one, paddingBottom: Spacing.six },
  identityCopy: { flex: 1 },
  story: { marginBottom: Spacing.four },
  author: { flexDirection: 'row', alignItems: 'center', gap: Spacing.twoHalf },
  avatar: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: Palette.blueMist },
  initials: { ...Typography.title, fontFamily: Fonts.display, fontWeight: '900', color: Palette.parisBlue },
  caption: { ...Typography.caption, fontFamily: Fonts.sans, color: Palette.copper, fontWeight: '600' },
  developer: { ...Typography.title, fontFamily: Fonts.display, fontWeight: '900', color: Palette.ink, marginTop: Spacing.half },
  body: { ...Typography.body, fontFamily: Fonts.sans, color: Palette.inkSoft, marginTop: Spacing.twoHalf },
  profiles: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, marginTop: Spacing.three, marginBottom: Spacing.two },
  profile: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 44, paddingHorizontal: Spacing.twoHalf, paddingVertical: Spacing.two, borderRadius: Radius.pill, backgroundColor: Palette.white },
  profileIcon: { width: 20, height: 20 },
  contact: { marginTop: Spacing.three, backgroundColor: Palette.goSoft, borderRadius: Radius.medium, padding: Spacing.three, flexDirection: 'row', alignItems: 'center', gap: Spacing.twoHalf },
  contactTitle: { color: Palette.go },
  contactAddress: { ...Typography.caption, fontFamily: Fonts.sans, color: Palette.ink, marginTop: Spacing.half },
  contactPressed: { opacity: 0.8 },
  links: { backgroundColor: Palette.white, borderRadius: Radius.medium, overflow: 'hidden', marginBottom: Spacing.three },
  link: { minHeight: 72, padding: Spacing.three, flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  linkBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Palette.line },
  linkCopy: { flex: 1 },
  linkTitle: { ...Typography.body, fontFamily: Fonts.sans, color: Palette.parisBlue, fontWeight: '700' },
  linkDetail: { ...Typography.caption, fontFamily: Fonts.sans, color: Palette.inkSoft, marginTop: Spacing.half },
  credits: { ...Typography.caption, fontFamily: Fonts.sans, color: Palette.inkSoft, marginTop: Spacing.twoHalf },
  promise: { ...Typography.caption, fontFamily: Fonts.sans, fontWeight: '600', color: Palette.parisBlue, marginTop: Spacing.two },
  pressed: { backgroundColor: Palette.blueMist },
});
