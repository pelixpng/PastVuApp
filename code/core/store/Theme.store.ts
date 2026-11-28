import { MMKVStorage } from '../storage/mmkv'
import { Store } from './Store'

class ThemeStore extends Store {
  selectedTheme = MMKVStorage.get('themeApp') ?? 'system'

  setTheme = (value: string) => {
    this.selectedTheme = value
    MMKVStorage.set('themeApp', value)
    this.emit()
  }
}

export default new ThemeStore()
