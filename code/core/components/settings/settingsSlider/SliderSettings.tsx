import { FC } from 'react'
import { View, Text } from 'react-native'
import { useTheme } from 'expo-router'
import { RangeSlider } from '../../ui/RangeSlider'
import { s } from './style'

type SliderComponentProps = {
  value: number
  setValue: (value: number[]) => void
  title: string
  minValue: number
  maxValue: number
}

export const SliderComponent: FC<SliderComponentProps> = ({
  value,
  setValue,
  title,
  minValue,
  maxValue,
}) => {
  const { colors } = useTheme()
  return (
    <View style={s.sliderContainer}>
      <View style={s.labelTextContainer}>
        <Text style={[s.labelText, { color: colors.textFirst }]}>{title}</Text>
        <Text style={[s.labelText, { color: colors.textFirst }]}>{value.toString()}</Text>
      </View>
      {/* The number above comes from the store, so the setting is saved as the thumb moves. */}
      <RangeSlider
        min={minValue}
        max={maxValue}
        step={1}
        thumbSize={s.thumb.width}
        style={s.container}
        value={[value]}
        onChange={setValue}
      />
      <View style={s.labelTextContainer}>
        <Text style={[s.labelText, { color: colors.textSecond }]}>{minValue.toString()}</Text>
        <Text style={[s.labelText, { color: colors.textSecond }]}>{maxValue.toString()}</Text>
      </View>
    </View>
  )
}
