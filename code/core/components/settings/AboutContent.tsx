import { FC, memo, useState } from 'react'
import { Image, View, StyleSheet, Text, Linking } from 'react-native'
import { useTheme } from 'expo-router'
import { MyButton } from '../ui/buttons/MyButton'
import { UICard } from '../ui/UICards'
import { Spacer } from '../ui/Spacer'
import { TranslationNotice } from '../translate/TranslationNotice'
import { LinkButtonPair } from './LinkButtonPair'
import { Links } from '../../constants/links'
import { formatLongDate, t } from '../../i18n'
import LocaleStore from '../../store/Locale.store'
import { useStore } from '../../store/Store'
import { googlePlacesLicenses, hasGooglePlacesLicenses } from '../../../modules/places-ui'

const APP_VERSION = '2.12.0'
// The day itself, whatever the time zone: a date string would be read as midnight UTC, the evening
// before in America.
const RELEASE_DATE = new Date(2026, 11, 5)

/**
 * The licences in pieces of a few thousand characters, cut between paragraphs: as one text, hundreds
 * of kilobytes (Android's SDK lists 100 libraries) take long to lay out.
 */
const licensePieces = (text: string): string[] => {
  const pieces: string[] = []
  let piece = ''
  for (const paragraph of text.split('\n\n')) {
    if (piece && piece.length + paragraph.length > 4000) {
      pieces.push(piece)
      piece = paragraph
    } else piece = piece ? `${piece}\n\n${paragraph}` : paragraph
  }
  if (piece) pieces.push(piece)
  return pieces
}

/**
 * The About section, the same in either width. The screen around it supplies the scrolling
 * container and its side margins; `wide` puts related buttons side by side.
 */
export const AboutContent: FC<{ wide?: boolean }> = memo(({ wide }) => {
  useStore(LocaleStore)
  const { colors } = useTheme()
  // The Places SDK's licences, read from it the first time they are asked for.
  const [licenses, setLicenses] = useState<string[] | null>(null)
  const toggleLicenses = () => {
    if (licenses === null) googlePlacesLicenses().then(text => setLicenses(licensePieces(text)))
    else setLicenses(null)
  }
  return (
    <>
      <Spacer height={18} />
      <View style={s.block}>
        <Image style={s.image} source={require('../../../assets/iconAbout.png')} />
        <Spacer height={16} />
        <Text selectable style={[s.descriptionText, { color: colors.textSecond }]}>
          {t('about.version', { version: APP_VERSION, date: formatLongDate(RELEASE_DATE) })}
        </Text>
      </View>
      <Spacer height={24} />
      <UICard>
        <Text style={[s.titleText, { color: colors.textFirst }]}>{t('about.whatIsTitle')}</Text>
        <Spacer height={4} />
        <Text style={[s.descriptionText, { color: colors.textSecond }]}>
          {t('about.whatIsText')}
        </Text>
        <Spacer height={16} />
        <MyButton title={t('about.telegramChannel')} func={() => Linking.openURL(Links.telegramChanel)} />
        <Spacer height={16} />
        <MyButton title={t('about.aboutPastVu')} func={() => Linking.openURL(Links.aboutPastVu)} />
        <Spacer height={16} />
        <LinkButtonPair
          wide={wide}
          first={{ title: t('about.webVersion'), url: Links.webPastVu }}
          second={{ title: t('about.github'), url: Links.sourceCode }}
        />
        <Spacer height={16} />
        {/* The policy in Russian and in English, each named in its own language so either reads
            whatever the app's language; one under the other, so the long Russian name stays whole. */}
        <MyButton title="Политика конфиденциальности" func={() => Linking.openURL(Links.privacyPolicy)} />
        <Spacer height={16} />
        <MyButton title="Privacy Policy" func={() => Linking.openURL(Links.privacyPolicyEn)} />
      </UICard>
      <Spacer height={16} />
      <UICard>
        <Text style={[s.titleText, { color: colors.textFirst }]}>{t('about.teamTitle')}</Text>
        <Spacer height={4} />
        <Text style={[s.descriptionText, { color: colors.textSecond }]}>
          {t('about.teamText')}
        </Text>
        <Spacer height={16} />
        <LinkButtonPair
          wide={wide}
          first={{ title: t('about.developer'), url: Links.telegramDeveloper }}
          second={{ title: t('about.designer'), url: Links.telegramDesigner }}
        />
      </UICard>
      <Spacer height={16} />
      <UICard>
        <Text style={[s.titleText, { color: colors.textFirst }]}>{t('about.creditsTitle')}</Text>
        <Spacer height={4} />
        <Text style={[s.descriptionText, { color: colors.textSecond }]}>
          {t('about.creditsText')}
        </Text>
        <Spacer height={16} />
        <MyButton title={'PastVu API'} func={() => Linking.openURL(Links.pastVuAPI)} />
        <Spacer height={16} />
        <LinkButtonPair
          wide={wide}
          first={{ title: 'Maps Platform', url: Links.mapsPlatformAPI }}
          second={{ title: 'LocationIQ', url: Links.locationIq }}
        />
        <Spacer height={16} />
        <LinkButtonPair
          wide={wide}
          first={{ title: 'Google Street View', url: Links.streetView }}
          second={{ title: 'Yandex Maps', url: Links.yandexMaps }}
        />
        <Spacer height={16} />
        {/* Google Maps Platform's terms (3.2.2(a)): users are told the app has Google Maps
            features and that Google's terms and privacy policy cover them. */}
        <Text style={[s.descriptionText, { color: colors.textSecond }]}>{t('about.googleNotice')}</Text>
        <Spacer height={12} />
        <LinkButtonPair
          wide={wide}
          first={{ title: 'Google Maps Terms', url: Links.googleMapsTerms }}
          second={{ title: 'Google Privacy Policy', url: Links.googlePrivacy }}
        />
        {/* The Places SDK's terms want its open-source licences available in the app. */}
        {hasGooglePlacesLicenses() && (
          <>
            <Spacer height={16} />
            <MyButton title={t('about.googleLicenses')} func={toggleLicenses} />
            {!!licenses && licenses.length > 0 && (
              <>
                <Spacer height={12} />
                {licenses.map((piece, index) => (
                  <Text
                    key={index}
                    selectable
                    // The blank line between the paragraphs the pieces were cut between.
                    style={[s.licenseText, index > 0 && s.licensePiece, { color: colors.textSecond }]}
                  >
                    {piece}
                  </Text>
                ))}
              </>
            )}
          </>
        )}
        <Spacer height={16} />
        <MyButton title={t('about.yandexTerms')} func={() => Linking.openURL(Links.yandexTerms)} />
        <Spacer height={16} />
        <MyButton title={t('about.osmCopyright')} func={() => Linking.openURL(Links.osmCopyright)} />
        <Spacer height={16} />
        <LinkButtonPair
          wide={wide}
          first={{ title: 'MapLibre', url: Links.maplibre }}
          second={{ title: 'DDColor', url: Links.ddcolor }}
        />
      </UICard>
      <Spacer height={16} />
      {/* Google's terms: the help says Google Translate translates, with its disclaimer. */}
      <TranslationNotice />
    </>
  )
})

const s = StyleSheet.create({
  licenseText: { fontSize: 11, lineHeight: 15 },
  licensePiece: { marginTop: 15 },
  block: { width: '100%', alignItems: 'center' },
  image: { width: 128, height: 128, borderRadius: 400 },
  descriptionText: {
    fontWeight: '400',
    fontSize: 13,
    lineHeight: 20,
  },
  titleText: {
    fontSize: 15,
    lineHeight: 24,
    fontWeight: '800',
  },
})
