import { ROUTES } from '../../core/navigation/routes'
import { Store } from '../../core/store/Store'

/** The settings' sections, in the menu's order: General, Feedback, About. */
export type SettingsSection = 'appSettings' | 'supportContacts' | 'aboutApp'

/** The sections' screens, which take no params. */
type SectionRoute = 'App Settings' | 'Support Contacts' | 'About App'

/** The root stack's screen a narrow window opens each section as, over the menu. */
export const SECTION_ROUTE: Record<SettingsSection, SectionRoute> = {
	appSettings: 'App Settings',
	supportContacts: 'Support Contacts',
	aboutApp: 'About App'
}

/**
 * The other way round, by the route's file name (`app-settings`, `about`, `support`): the section a
 * narrow window has open over the menu, for the wide one to show beside it after unfolding.
 */
export const ROUTE_SECTION: Record<string, SettingsSection> = Object.fromEntries(
	(Object.keys(SECTION_ROUTE) as SettingsSection[]).map(section => [
		ROUTES[SECTION_ROUTE[section]],
		section
	])
)

/**
 * The section a wide window shows beside the menu. There is no empty state: General until another
 * is picked. A width change carries the section over through the routes (LayoutProvider); at
 * module level, so the pick also outlives one made with another tab in front.
 */
class SettingsSectionStore extends Store {
	selected: SettingsSection = 'appSettings'
	/**
	 * Whether `selected` was opened (picked beside the menu, or open over it before an unfold) rather
	 * than shown for want of one: only an open section goes over the menu as the device folds
	 * (reconcile.toNarrow), so a menu nobody picked from folds to the menu, as on a phone.
	 */
	open = false

	select = (section: SettingsSection) => {
		if (section === this.selected && this.open) return
		this.selected = section
		this.open = true
		this.emit()
	}

	/**
	 * General again, as if nothing was picked: the narrow window had the menu alone, or Android's
	 * back button left the section (SettingsScreen).
	 */
	reset = () => {
		if (this.selected === 'appSettings' && !this.open) return
		this.selected = 'appSettings'
		this.open = false
		this.emit()
	}
}

export const settingsSection = new SettingsSectionStore()
