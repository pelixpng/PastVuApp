import { FC, memo } from 'react'
import { View, Text, StyleSheet } from 'react-native'
import { useTheme } from 'expo-router'
import { HtmlText } from '../ui/HtmlText'
import { Spacer } from '../ui/Spacer'
import { formatDate } from '../../utils/getTime'
import { t } from '../../i18n'
import { NearbyPhotos } from '../photo/NearbyPhotos'
import TranslationStore, { photoTranslationId } from '../../store/Translation.store'
import LocaleStore from '../../store/Locale.store'
import { useStore } from '../../store/Store'
import { GoogleAttribution } from '../translate/GoogleAttribution'

type PostTextProps = {
  postInfo: Photo
  onLinkPress?: (href: string) => void
  /** Opens another photo from the nearby ones; without it they are left out. */
  onOpenPhoto?: (cid: string) => void
}

/**
 * A photo's post under the photo, in either width alike: the title and place, the description,
 * author and source, the last edit, the nearby photos and the comments' heading.
 * Subscribed by itself: the translation comes and goes without the list re-rendering.
 */
export const PostText: FC<PostTextProps> = memo(({ postInfo, onLinkPress, onOpenPhoto }) => {
  useStore(LocaleStore)
  const { colors } = useTheme()
  // The title and description as translated from the header, in the order they were sent. Selected:
  // the store also emits for every comment's translation and every language detected.
  const translationId = photoTranslationId(postInfo?.cid)
  const translation = useStore(TranslationStore, store => store.translation(translationId))
  const translationState = useStore(TranslationStore, store => store.state(translationId))
  // Each in the original when it was in the app's language already: it was sent empty, and an
  // empty text comes back empty.
  const title = translation?.[0] || postInfo?.title
  const desc = translation?.[1] || postInfo?.desc
  // Dimmed while the translation is on its way: the header button is greyed out, nothing spins.
  const fade = translationState === 'loading' && s.loading
  const commentTotal = postInfo?.ccount || 0
  const titlesRegion = postInfo?.regions?.map(region => region.title_local).join(', ')
  const locationText = postInfo?.y + ', ' + titlesRegion
  const descriptionHTML = `<p>${desc}</p>`
  const sourceHTML = `<p><strong>${t('photo.source')}:</strong> <span>${postInfo?.source || t('photo.sourceMissing')}</span></p>`
  const authorHTML = `<p><strong>${t('photo.author')}:</strong> <span>${postInfo?.author || t('photo.authorUnknown')}</span></p>`
  const fieldTagsStyles = {
    strong: { color: colors.textSecond, fontSize: 13, lineHeight: 20, fontWeight: '900' },
    span: { color: colors.textSecond, fontSize: 13, lineHeight: 20, fontWeight: '500' },
    a: { color: colors.basePrimary, textDecorationLine: 'underline' },
  } as const
  const lastEditFormat = formatDate(postInfo?.cdate)
  return (
    <View>
      <Text selectable style={[s.postTitleText, { color: colors.textFirst }, fade]}>
        {title}
      </Text>
      <Spacer height={4} />
      <Text selectable style={[s.postLocationText, { color: colors.textSecond }]}>
        {locationText}
      </Text>
      <Spacer height={8} />
      {!!desc && (
        <View style={fade}>
          <HtmlText
            html={descriptionHTML}
            baseStyle={{
              color: colors.textFirst,
              fontSize: 13,
              lineHeight: 20,
              fontWeight: '500',
            }}
            tagsStyles={{
              a: {
                color: colors.basePrimary,
                textDecorationLine: 'underline',
              },
            }}
            onLinkPress={onLinkPress}
          />
        </View>
      )}
      {/* Google's terms want its badge beside every translation it makes. */}
      {translation && <GoogleAttribution />}
      <Spacer height={8} />
      {/* No base style: each line's margins are 1em of the default 14 pt, not of its 13 pt text. */}
      <HtmlText html={authorHTML} tagsStyles={fieldTagsStyles} onLinkPress={onLinkPress} />
      <HtmlText html={sourceHTML} tagsStyles={fieldTagsStyles} onLinkPress={onLinkPress} />
      <Spacer height={8} />
      {lastEditFormat && (
        <Text selectable style={[s.postLocationText, { color: colors.textThird }]}>
          {t('photo.lastModified')} {lastEditFormat}
        </Text>
      )}
      <Spacer height={12} />
      {onOpenPhoto && (
        <NearbyPhotos
          cid={String(postInfo.cid)}
          geo={postInfo.geo}
          onOpen={onOpenPhoto}
          // The list's side padding, the narrow photo screen's or the wide pane's: the row runs out
          // to the edges, its first photo under the text.
          inset={16}
        />
      )}
      <View style={s.row}>
        <Text style={[s.commentHeaderText, { color: colors.textFirst }]}>{t('photo.comments')} </Text>
        <Text style={[s.commentHeaderText, { color: colors.textThird }]}>{commentTotal}</Text>
      </View>
      <Spacer height={12} />
    </View>
  )
})

const s = StyleSheet.create({
  commentHeaderText: {
    fontSize: 17,
    fontWeight: '800',
    lineHeight: 28,
  },
  postTitleText: {
    fontSize: 20,
    fontWeight: '800',
    lineHeight: 24,
  },
  postLocationText: {
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 20,
  },
  row: {
    flexDirection: 'row',
  },
  loading: { opacity: 0.5 },
})
