import { MMKVStorage } from '../storage/mmkv'
import { Store } from './Store'

class ApiStore extends Store {
  photoQualitySettings = MMKVStorage.get('qualityPhoto') ?? 'a'
  requestCountPhoto = MMKVStorage.get('countPhoto') ?? 30
  maxDistance = MMKVStorage.get('MaxDistance') ?? 7000
  showCluster = MMKVStorage.get('isShowCluster') ?? 'yes'

  setPhotoQuality = (value: string) => {
    this.photoQualitySettings = value
    MMKVStorage.set('qualityPhoto', value)
    this.emit()
  }

  setRequestCountPhoto = (value: number[]) => {
    this.requestCountPhoto = value[0]
    MMKVStorage.set('countPhoto', value[0])
    this.emit()
  }

  setMaxDistancePhoto = (value: number[]) => {
    this.maxDistance = value[0]
    MMKVStorage.set('MaxDistance', value[0])
    this.emit()
  }

  setShowCluster = (value: string) => {
    this.showCluster = value
    MMKVStorage.set('isShowCluster', value)
    this.emit()
  }
}

export default new ApiStore()
