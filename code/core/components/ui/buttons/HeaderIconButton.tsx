import { FC } from 'react'
import { Pressable, StyleSheet } from 'react-native'
import { MaterialIcons } from '../icons'

type Props = {
  name: keyof typeof MaterialIcons.glyphMap
  color: string
  onPress?: () => void
  accessibilityLabel?: string
  /** Shown but not pressable, e.g. while what it starts is already under way; the caller greys it. */
  disabled?: boolean
}

/** Apple's and Google's minimum touch target; the glyph itself is only 24 pt. */
const HIT_SIZE = 44

/**
 * A header action with a full-size touch target.
 *
 * `MaterialIcons` with `onPress` responds only on the 24 pt glyph, too small to hit reliably, so
 * the glyph sits centred in a 44 pt box. With the usual 4 pt gap between boxes (HEADER_GAP) the
 * glyphs' centres are 48 pt apart.
 */
export const HeaderIconButton: FC<Props> = ({
  name,
  color,
  onPress,
  accessibilityLabel,
  disabled,
}) => (
  <Pressable
    onPress={onPress}
    disabled={disabled}
    accessibilityRole="button"
    accessibilityLabel={accessibilityLabel}
    accessibilityState={{ disabled: !!disabled }}
    hitSlop={4}
    style={({ pressed }) => [s.button, pressed && s.pressed]}>
    <MaterialIcons name={name} size={24} color={color} />
  </Pressable>
)

const s = StyleSheet.create({
  button: {
    width: HIT_SIZE,
    height: HIT_SIZE,
    borderRadius: HIT_SIZE / 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pressed: { opacity: 0.5 },
})
