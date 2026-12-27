import { MMKV } from 'react-native-mmkv'

type MMKVStorageType =
  | 'qualityPhoto'
  | 'themeApp'
  | 'countPhoto'
  | 'MaxDistance'
  | 'MaxPhoto'
  | 'mapType'
  | 'mapProvider'
  | 'placeSearch'
  | 'markerType'
  | 'RangeYears'
  | 'RegionString'
  | 'googlePlaceMark'
  | 'History'
  | 'Favorites'
  | 'PhotoLists'
  | 'isShowCluster'
  | 'isFirstLaunch'
  | 'locale'
  | 'yandexConsent'
  | 'aiWatermark'
  | 'translation'
  | 'News'

type TValue = string | number | object

export const mmkv = new MMKV()

const setToMMKVStorage = (key: MMKVStorageType, data: TValue) => {
  const value = typeof data === 'object' ? JSON.stringify(data) : data
  mmkv.set(key, value)
}

const getFromMMKVStorage = (key: MMKVStorageType) => {
  const numberKeys = ['MaxDistance', 'MaxPhoto', 'countPhoto']
  if (numberKeys.includes(key)) return mmkv.getNumber(key)
  const storeValue = mmkv.getString(key)
  return storeValue && (storeValue?.startsWith('{') || storeValue?.startsWith('['))
    ? JSON.parse(storeValue)
    : storeValue
}

export const MMKVStorage = {
  get: getFromMMKVStorage,
  set: setToMMKVStorage,
  delete: (key: MMKVStorageType) => mmkv.delete(key),
}
