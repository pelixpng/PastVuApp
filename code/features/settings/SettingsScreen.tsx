import { memo } from 'react'
import { useStore } from '../../core/store/Store'
import { useIsWide } from '../shell/layout'
import { useBackStep } from '../shell/paneBack'
import { SplitView } from '../shell/SplitView'
import { useSettingsOpen } from './open'
import { SettingsMenu } from './SettingsMenu'
import { SettingsSectionBody } from './SettingsSectionBody'
import { settingsSection } from './settingsSection'

/**
 * The settings tab. Narrow: the menu, each section opening over it as a screen of the root stack.
 * Wide: the menu in the left column, its cards over the floating tab bar, and the picked section
 * beside it, out to the right edge (under iPhone Duo's vertical bar), with no header of its own.
 * One screen for both, so the menu stays mounted as the width changes, and the section picked
 * beside it outlives a fold.
 */
export const SettingsScreen = memo(() => {
	const wide = useIsWide()
	const selected = useStore(settingsSection, store => store.selected)
	const { settings } = useSettingsOpen()
	// Android's back button in a wide window: from Feedback or About back to General, where the
	// settings start (a wide window has no empty section), as the narrow window's back returns from
	// a section to the menu; then the tabs' own back, to the map. General picked shows nothing new
	// when left, so that press goes on to the tabs' back, but the section is left all the same:
	// folding later shows the menu, as on a phone after back.
	useBackStep(() => {
		if (!settingsSection.open) return false
		const visible = settingsSection.selected !== 'appSettings'
		settingsSection.reset()
		return visible
	}, wide)
	// No room kept under the column for the tab bar: the menu is short and ends well above it.
	return (
		<SplitView
			listBottom={0}
			list={<SettingsMenu selected={wide ? selected : undefined} onOpen={settings} />}
			pane={<SettingsSectionBody section={selected} wide />}
		/>
	)
})
