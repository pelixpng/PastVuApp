import { SettingsSectionBody } from '../features/settings/SettingsSectionBody'

// A narrow window's screen over the settings menu; a wide one shows the section beside the menu.
export default function SupportRoute() {
	return <SettingsSectionBody section="supportContacts" wide={false} />
}
