import { FC, memo, useState } from 'react'
import { OptionsRadioButton, RadioButtons } from '../ui/buttons/radioButton/RadioButtons'
import { ConfirmationSheet } from '../ui/confirmationSheet/ConfirmationSheet'
import MapStore from '../../store/Map.store'
import LocaleStore from '../../store/Locale.store'
import { useStore } from '../../store/Store'
import { Links } from '../../constants/links'
import { t } from '../../i18n'

/** What the user is told and asked before Yandex's map. */
export const yandexQuestion = () => ({
  title: t('appSettings.yandexConsent'),
  confirmText: t('appSettings.yandexConsentConfirm'),
  link: { title: t('about.yandexTerms'), url: Links.yandexTerms },
})

/**
 * The map provider setting. Yandex collects the user's IP address, device ID and location (its
 * terms, 8.1, which also make the app vouch for the user's consent), so the first time Yandex Maps
 * is picked the user is told and asked; the choice only changes once they agree.
 */
export const MapProviderRadio: FC<{
  options: OptionsRadioButton[]
  /** Called once a map is picked, the one already chosen too; for Yandex, once agreed to. */
  onSelect?: () => void
  /** Asks in place of the sheet here, which must not open over another modal (see MapProviderSheet). */
  onAsk?: () => void
}> = memo(({ options, onSelect, onAsk }) => {
  useStore(MapStore)
  useStore(LocaleStore)
  const [asking, setAsking] = useState(false)
  const select = (value: string) => {
    if (value === 'yandex' && !MapStore.yandexConsent) {
      if (onAsk) onAsk()
      else setAsking(true)
      return
    }
    MapStore.setMapProvider(value)
    onSelect?.()
  }
  return (
    <>
      <RadioButtons options={options} selectedValue={MapStore.mapProvider} setValue={select} />
      <ConfirmationSheet
        visible={asking}
        {...yandexQuestion()}
        onConfirm={() => {
          setAsking(false)
          MapStore.acceptYandex()
          onSelect?.()
        }}
        onCancel={() => setAsking(false)}
      />
    </>
  )
})
