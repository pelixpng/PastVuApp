import { FC, useState, memo } from 'react'
import { StyleSheet, View, Text } from 'react-native'
import { useTheme } from 'expo-router'
import { YearsRangeType } from '../../types/components'
import { RangeSlider } from '../ui/RangeSlider'

type YearsSliderProps = {
  value: YearsRangeType
  setValue: (value: YearsRangeType) => void
}

/** How far the slider reaches up from its bottom edge, in points: padding, two lines and the track. */
export const YEARS_SLIDER_HEIGHT = 12 + 20 + 25 + 20 + 8

/**
 * The years slider across the bottom of the map on iPhone Duo's cover display; elsewhere it is in the
 * map's panel (features/map/MapPanel).
 */
const YearsSliderComponent: FC<YearsSliderProps> = ({ value, setValue }) => {
  const { colors } = useTheme()
  const [tmpRange, setTmpRange] = useState<YearsRangeType>(value)
  return (
    <View style={[s.container, { backgroundColor: colors.backgroundApp }]}>
      <Text style={[s.currentYearsText, { color: colors.textFirst }]}>
        {tmpRange[0]}-{tmpRange[1]}
      </Text>
      <RangeSlider
        min={1826}
        max={2000}
        step={1}
        thumbSize={16}
        thumbTouchWidth={20}
        touchOverflow={10}
        style={s.containerSlider}
        value={tmpRange}
        onChange={setTmpRange}
        onChangeEnd={setValue}
      />
      <View style={s.row}>
        <Text style={[s.currentYearsText, { color: colors.textSecond }]}>1826</Text>
        <Text style={[s.currentYearsText, { color: colors.textSecond }]}>2000</Text>
      </View>
    </View>
  )
}

const s = StyleSheet.create({
  currentYearsText: {
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 20,
    textAlign: 'center',
  },
  containerSlider: { height: 25 },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  container: {
    paddingHorizontal: 24,
    paddingBottom: 8,
    paddingTop: 12,
    zIndex: 8,
    position: 'absolute',
    bottom: 0,
    width: '100%',
    borderTopRightRadius: 16,
    borderTopLeftRadius: 16,
  },
})

export const YearsSlider = memo(YearsSliderComponent)