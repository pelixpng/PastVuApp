import 'react-native'
import type { CustomTheme } from '../components/theme/Theme'

declare module 'expo-router' {
  export function useTheme(): CustomTheme
}
