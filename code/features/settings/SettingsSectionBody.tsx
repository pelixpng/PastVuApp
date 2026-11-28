import { FC } from 'react'
import { AboutContent } from '../../core/components/settings/AboutContent'
import { AppSettingsContent } from '../../core/components/settings/AppSettingsContent'
import { SupportContent } from '../../core/components/settings/SupportContent'
import { Container } from '../../core/components/ui/Container'
import { useLayout } from '../shell/layout'
import { detailsLayout } from './detailsLayout'
import type { SettingsSection } from './settingsSection'

type SettingsSectionBodyProps = {
	section: SettingsSection
	/**
	 * Beside the menu, in a wide window: side margins by the window's tier, and paired buttons side
	 * by side where the content has room for their labels. Otherwise a screen of its own over the
	 * menu (a link opens one in a wide window too), 16 pt in from each side, with the buttons one
	 * under the other.
	 */
	wide: boolean
}

const sectionContent = (section: SettingsSection, pairsSideBySide: boolean) => {
	switch (section) {
		case 'appSettings':
			return <AppSettingsContent />
		case 'aboutApp':
			return <AboutContent wide={pairsSideBySide} />
		case 'supportContacts':
			return <SupportContent wide={pairsSideBySide} />
	}
}

/** A settings section in its container: General and About scroll, the short Feedback does not. */
export const SettingsSectionBody: FC<SettingsSectionBodyProps> = ({ section, wide }) => {
	const layout = useLayout()
	const details = wide ? detailsLayout(layout) : null
	return (
		// Keyed by the section, so the next one picked beside the menu starts at its top rather than
		// at the scroll position of the one before.
		<Container
			key={section}
			isScroll={section !== 'supportContacts'}
			style={details?.padding}
			pdHorizontal={details ? undefined : 16}>
			{sectionContent(section, details?.wide ?? false)}
		</Container>
	)
}
