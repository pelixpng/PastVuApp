import { navigateTo } from '../../core/navigation/routes'
import { useIsWide } from '../shell/layout'
import type { Opener } from '../shell/useOpen'
import { SECTION_ROUTE, SettingsSection, settingsSection } from './settingsSection'

/** The settings menu offers its sections and nothing else: no profiles, no links. */
export type SettingsOpener = Required<Pick<Opener, 'settings'>>

const narrow: SettingsOpener = {
	// A screen of the root stack over the menu. Navigate rather than push: a second tap while the
	// section is on top does not stack another copy of it.
	settings: (section: SettingsSection) => navigateTo(SECTION_ROUTE[section])
}

// Beside the menu, in place of the section shown there; nothing goes into the stack.
const wide: SettingsOpener = { settings: settingsSection.select }

/**
 * How the settings menu opens a section in the window's width. Not built with useOpener, whose
 * Opener has to open profiles and links as well, which the menu never does. The same promise as
 * one's, though: the function stays the same until the width changes (both are fixed here).
 */
export const useSettingsOpen = (): SettingsOpener => (useIsWide() ? wide : narrow)
