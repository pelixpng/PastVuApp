import { FC } from 'react'
import { StyleSheet, View } from 'react-native'
import { MenuButton } from '../../core/components/ui/buttons/menuButton/MenuButton'
import { Spacer } from '../../core/components/ui/Spacer'
import { t } from '../../core/i18n'
import LocaleStore from '../../core/store/Locale.store'
import { useStore } from '../../core/store/Store'
import type { SettingsSection } from './settingsSection'

type SettingsMenuProps = {
	/**
	 * The section shown beside the menu, in a wide window: screen readers announce its card as
	 * selected. None in a narrow one, where a section opens over the menu instead.
	 */
	selected?: SettingsSection
	onOpen: (section: SettingsSection) => void
}

/** The settings' sections as cards, in the menu's order: General, Feedback, About. */
export const SettingsMenu: FC<SettingsMenuProps> = ({ selected, onOpen }) => {
	// The titles and hints are in the app's language.
	useStore(LocaleStore)
	return (
		<View style={s.menu}>
			<Spacer height={18} />
			<MenuButton
				onPress={() => onOpen('appSettings')}
				selected={selected === 'appSettings'}
				title={t('settingsMenu.general')}
				description={t('settingsMenu.generalHint')}
				icon={'settings'}
			/>
			<Spacer height={16} />
			<MenuButton
				onPress={() => onOpen('supportContacts')}
				selected={selected === 'supportContacts'}
				title={t('settingsMenu.feedback')}
				description={t('settingsMenu.feedbackHint')}
				icon={'mail'}
			/>
			<Spacer height={16} />
			<MenuButton
				onPress={() => onOpen('aboutApp')}
				selected={selected === 'aboutApp'}
				title={t('settingsMenu.about')}
				description={t('settingsMenu.aboutHint')}
				icon={'info'}
			/>
		</View>
	)
}

const s = StyleSheet.create({
	// 16 pt in from each side in either width; in a wide window that lines the cards up with the
	// floating tab bar under the column.
	menu: { flex: 1, paddingHorizontal: 16 }
})
