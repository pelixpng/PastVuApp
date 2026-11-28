import { FC } from 'react'
import { StyleProp, TouchableOpacity, ViewStyle } from 'react-native'
import { useTheme } from 'expo-router'
import { MaterialIcons } from '../../core/components/ui/icons'
import { t } from '../../core/i18n'

type MapProviderButtonProps = {
	style: StyleProp<ViewStyle>
	onPress: () => void
}

/** Opens the choice of the map's provider (MapProviderSheet). */
export const MapProviderButton: FC<MapProviderButtonProps> = ({ style, onPress }) => {
	const { colors } = useTheme()
	return (
		<TouchableOpacity
			style={style}
			onPress={onPress}
			accessibilityRole="button"
			accessibilityLabel={t('appSettings.mapProviderSection')}
		>
			<MaterialIcons name="layers" size={24} color={colors.textFirst} />
		</TouchableOpacity>
	)
}
