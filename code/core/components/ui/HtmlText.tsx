import { memo, ReactNode, useEffect, useMemo, useState } from 'react'
import {
  ColorValue,
  Image,
  Platform,
  processColor,
  StyleSheet,
  Text,
  TextStyle,
  TouchableHighlight,
  TouchableNativeFeedback,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native'
import { useTheme } from 'expo-router'
import {
  darkThemeColors,
  HtmlAttributes,
  HtmlBlockNode,
  HtmlNode,
  HtmlPhrasingNode,
  HtmlTextNode,
  hexColor,
  imageSource,
  over,
  parseHtml,
  TextInside,
} from './htmlTree'

/**
 * PastVu's texts (photo descriptions, comments, news) are HTML written by its users: mostly text
 * with links and line breaks, in news also paragraphs, lists, quotes, tables and pictures. This
 * draws them with plain Text, View and Image, each element with its own spacing: a paragraph's
 * margins are 1em above and below, lists are indented 30, links are underlined, and margins
 * between blocks do not collapse. The margins at the text's own top and bottom edge are dropped:
 * an author line, a source line and a description drawn one under another sit line to line, with
 * only the screen's spacers between.
 */

type Style = TextStyle & ViewStyle

type Context = {
  /** What `em` is measured in, for every element alike: the base font size, or 14 without one. */
  rootFontSize: number
  tagsStyles?: Partial<Record<string, TextStyle>>
  onLinkPress?: (href: string) => void
  /** A dark theme: the author's colours, picked for the site's white page, are adapted. */
  dark: boolean
}

/** Where a block sits: how deep in lists, and among how many siblings, for nested lists. */
type Scope = {
  /** The text style the blocks around pass down. */
  text: TextStyle
  /** What is under the text, 0xAARRGGBB: the nearest background of a block around, or the screen's. */
  background: number
  /**
   * The widest a picture may be here: the widest at all, less the sides of the blocks around, and
   * in a table row a cell's share.
   */
  width: number
  /**
   * How much of `width` lies outside the text's column: pictures may reach out over the screen's
   * padding, centred, but not out of a list's column, where the markers are, or a table's cell.
   */
  bleed: number
  ulLevel: number
  olLevel: number
  parentTag: string | null
  index: number
  siblings: number
  /** The block starts or ends the whole text, so its margin on that side is dropped. */
  edgeTop?: boolean
  edgeBottom?: boolean
}

const MONOSPACE = Platform.select({ ios: 'Menlo', default: 'monospace' })
const QUOTE_GREY = '#CCC'
// Also the underline's colour, which iOS draws in it even where a screen recolours the link's text.
const LINK_BLUE = '#245dc1'
const PRESS_COLOR = 'rgba(38, 132, 240, 0.2)'

const heading = (size: number, margin: number, em: number): Style => ({
  fontSize: size * em,
  marginTop: margin * em,
  marginBottom: margin * em,
  fontWeight: 'bold',
})

/** Each element's built-in look, the browser defaults links, lists and headings are known by. */
const userAgentStyle = (tag: string | null, attributes: HtmlAttributes, em: number): Style => {
  switch (tag) {
    case 'p':
    case 'dl':
      return { marginTop: em, marginBottom: em }
    case 'blockquote':
      return {
        marginTop: em,
        marginBottom: em,
        marginLeft: 30,
        marginRight: 30,
        ...(attributes.type === 'cite' && { borderLeftWidth: 2, borderLeftColor: QUOTE_GREY }),
      }
    case 'figure':
      return { marginTop: em, marginBottom: em, marginLeft: 30, marginRight: 30 }
    case 'ul':
    case 'ol':
    case 'dir':
      return { marginTop: em, marginBottom: em, paddingLeft: 30 }
    case 'dd':
      return { marginLeft: 30 }
    case 'figcaption':
      return { fontStyle: 'italic', textAlign: 'center' }
    case 'hr':
      return {
        marginLeft: 'auto',
        marginRight: 'auto',
        marginTop: em / 2,
        marginBottom: em / 2,
        height: 1,
        width: '100%',
        backgroundColor: QUOTE_GREY,
      }
    case 'pre':
    case 'xmp':
    case 'listing':
    case 'plaintext':
      return { fontFamily: MONOSPACE, marginTop: em, marginBottom: em }
    case 'h1':
      return heading(2, 0.67, em)
    case 'h2':
      return heading(1.5, 0.83, em)
    case 'h3':
      return heading(1.17, 1, em)
    case 'h4':
      return heading(1, 1.33, em)
    case 'h5':
      return heading(0.83, 1.67, em)
    case 'h6':
      return heading(0.67, 2.33, em)
    case 'tr':
      return { flexDirection: 'row', flexWrap: 'nowrap' }
    // A cell clips what is wider than it, rather than drawing it over the next cell.
    case 'td':
      return { padding: 2, flex: 1, overflow: 'hidden' }
    case 'th':
      return { padding: 2, flex: 1, fontWeight: 'bold', overflow: 'hidden' }
    case 'a':
      // Any href makes a link look like one, even an empty one that leads nowhere.
      return attributes.href === undefined
        ? {}
        : { color: LINK_BLUE, textDecorationLine: 'underline', textDecorationColor: LINK_BLUE }
    case 'b':
    case 'strong':
    case 'dt':
      return { fontWeight: 'bold' }
    case 'i':
    case 'em':
    case 'cite':
    case 'dfn':
    case 'var':
    case 'address':
      return { fontStyle: 'italic' }
    case 'u':
    case 'ins':
      return { textDecorationLine: 'underline', textDecorationStyle: 'solid' }
    case 's':
    case 'strike':
    case 'del':
      return { textDecorationLine: 'line-through' }
    case 'abbr':
    case 'acronym':
      return { textDecorationLine: 'underline', textDecorationStyle: 'dotted' }
    case 'code':
    case 'tt':
    case 'samp':
    case 'kbd':
      return { fontFamily: MONOSPACE }
    case 'mark':
      return { backgroundColor: 'yellow', color: 'black' }
    case 'small':
      return { fontSize: 0.83 * em }
    case 'big':
      return { fontSize: 1.2 * em }
    case 'sub':
      return { fontSize: 0.83 * em, textAlignVertical: 'bottom' }
    case 'sup':
      return { fontSize: 0.83 * em, textAlignVertical: 'top' }
    default:
      return {}
  }
}

const FONT_SIZE_KEYWORDS: Record<string, number> = {
  'xx-small': 8.5,
  'x-small': 10,
  small: 12,
  medium: 14,
  large: 17,
  'x-large': 20,
  'xx-large': 24,
}

/** A CSS length in points: px, em and rem (both the base font size), pt and %. */
const cssLength = (value: string, em: number, allowAuto = false): number | string | undefined => {
  if (value === '0') return 0
  if (value === 'auto') return allowAuto ? 'auto' : undefined
  const match = value.match(/^(\d*\.?\d+)(px|em|rem|pt|%)$/)
  if (!match) return undefined
  const number = Number(match[1])
  switch (match[2]) {
    case 'px':
      return number
    case 'pt':
      return (number * 4) / 3
    case '%':
      return `${number}%`
    default:
      return number * em
  }
}

const SIDES = ['Top', 'Right', 'Bottom', 'Left'] as const

/** `margin` and `padding` with one to four values, as CSS spreads them over the four sides. */
const boxShorthand = (name: 'margin' | 'padding', value: string, em: number): Style => {
  const values = value.split(/\s+/).map(part => cssLength(part, em, name === 'margin'))
  if (values.length > 4 || values.some(part => part === undefined)) return {}
  const [top, right = top, bottom = top, left = right] = values
  const sides = [top, right, bottom, left]
  return Object.fromEntries(SIDES.map((side, i) => [name + side, sides[i]]))
}

const isColor = (value: string) => processColor(value) != null

/** `<font size>` 1 to 7, from x-small to xxx-large: 3 is medium, as the keywords above. */
const FONT_ELEMENT_SIZES = [10, 12, 14, 17, 20, 24, 36]

/** `<font>`'s colour and size: old news posts mark warnings in red with it. */
const fontStyle = (attributes: HtmlAttributes): Style => {
  const color = attributes.color?.trim()
  // Browsers also take six hex digits without their `#`.
  const value = color && (isColor(color) ? color : /^[0-9a-f]{6}$/i.test(color) ? `#${color}` : '')
  // A size from 1 to 7, or one up or down from 3 with `+` or `-`, as browsers read it.
  const size = attributes.size?.trim().match(/^([+-]?)(\d+)/)
  const number = size ? Number(size[2]) : 0
  const level = size?.[1] === '+' ? 3 + number : size?.[1] === '-' ? 3 - number : number
  return {
    ...(value ? { color: value } : null),
    ...(size ? { fontSize: FONT_ELEMENT_SIZES[Math.min(7, Math.max(1, level)) - 1] } : null),
  }
}

const BORDER_WIDTHS: Record<string, number> = { thin: 1, medium: 2.5, thick: 5 }
const BORDER_STYLES = new Set(['solid', 'dotted', 'dashed'])

const borderWidth = (value: string, em: number) => {
  const width = BORDER_WIDTHS[value] ?? cssLength(value, em)
  return typeof width === 'number' ? width : undefined
}

/** A value's parts, split at spaces, with a colour such as `rgb(1, 2, 3)` kept whole. */
const valueParts = (value: string) => value.match(/[^\s(]+(?:\([^)]*\))?/g) ?? []

/** One to four values spread over the four sides, as CSS does; nothing if one is not understood. */
const fourSides = (
  value: string,
  read: (part: string) => number | string | undefined,
  key: (side: (typeof SIDES)[number]) => string,
): Style => {
  const values = valueParts(value).map(read)
  if (!values.length || values.length > 4 || values.some(part => part === undefined)) return {}
  const [top, right = top, bottom = top, left = right] = values
  const sides = [top, right, bottom, left]
  return Object.fromEntries(SIDES.map((side, i) => [key(side), sides[i]]))
}

/** `border`: a width, a style and a colour in any order, each left out at its default. */
const borderShorthand = (value: string, em: number): Style => {
  if (value.toLowerCase() === 'none') {
    return { borderWidth: 0, borderColor: 'black', borderStyle: 'solid' }
  }
  let width: number | undefined
  let style: string | undefined
  let color: string | undefined
  for (const part of valueParts(value)) {
    const lower = part.toLowerCase()
    const asWidth = width === undefined ? borderWidth(lower, em) : undefined
    if (asWidth !== undefined) width = asWidth
    else if (style === undefined && BORDER_STYLES.has(lower)) style = lower
    else if (color === undefined && isColor(part)) color = part
    else return {}
  }
  return {
    borderWidth: width ?? 1,
    borderColor: color ?? 'black',
    borderStyle: (style ?? 'solid') as ViewStyle['borderStyle'],
  }
}

/**
 * The element's own `style` attribute: news posts written in an editor carry colours, quotes'
 * margins and pictures' sizes there. Only what React Native can draw is read; the rest is left out.
 */
const inlineStyle = (css: string | undefined, em: number): Style => {
  const style: Record<string, unknown> = {}
  if (!css) return style
  for (const declaration of css.split(';')) {
    const colon = declaration.indexOf(':')
    if (colon === -1) continue
    const name = declaration.slice(0, colon).trim().toLowerCase()
    const value = declaration
      .slice(colon + 1)
      .replace(/!important/i, '')
      .trim()
    const lower = value.toLowerCase()
    switch (name) {
      case 'color':
        if (isColor(value)) style.color = value
        break
      case 'background-color':
        if (isColor(value)) style.backgroundColor = value
        break
      case 'font-weight':
        if (/^(normal|bold|[1-9]00)$/.test(lower)) style.fontWeight = lower
        break
      case 'font-style':
        if (lower === 'normal' || lower === 'italic') style.fontStyle = lower
        break
      case 'font-size': {
        const size =
          FONT_SIZE_KEYWORDS[lower] ??
          (lower === 'smaller' ? 0.83 * em : lower === 'larger' ? 1.2 * em : undefined) ??
          (lower.endsWith('%') ? (parseFloat(lower) / 100) * em : cssLength(lower, em))
        if (typeof size === 'number' && Number.isFinite(size)) style.fontSize = size
        break
      }
      case 'line-height': {
        const height = lower.endsWith('%') ? undefined : cssLength(lower, em)
        if (typeof height === 'number') style.lineHeight = height
        break
      }
      case 'text-align':
        if (/^(auto|left|right|center|justify)$/.test(lower)) style.textAlign = lower
        break
      case 'text-decoration':
      case 'text-decoration-line': {
        const underline = /\bunderline\b/.test(lower)
        const strike = /\bline-through\b/.test(lower)
        if (underline || strike) {
          style.textDecorationLine =
            underline && strike
              ? 'underline line-through'
              : underline
                ? 'underline'
                : 'line-through'
        } else if (/\bnone\b/.test(lower)) {
          style.textDecorationLine = 'none'
        }
        break
      }
      case 'margin':
      case 'padding':
        Object.assign(style, boxShorthand(name, lower, em))
        break
      // Drawn by blocks only: inline, a text has no box for them, as with margins.
      case 'border':
        Object.assign(style, borderShorthand(value, em))
        break
      case 'border-width':
        Object.assign(
          style,
          fourSides(
            lower,
            part => borderWidth(part, em),
            side => `border${side}Width`,
          ),
        )
        break
      case 'border-color':
        Object.assign(
          style,
          fourSides(
            value,
            part => (isColor(part) ? part : undefined),
            side => `border${side}Color`,
          ),
        )
        break
      case 'border-style': {
        const first = valueParts(lower)[0]
        if (first && BORDER_STYLES.has(first)) style.borderStyle = first
        break
      }
      case 'width':
      case 'height':
      case 'max-width':
      case 'max-height':
      case 'margin-top':
      case 'margin-right':
      case 'margin-bottom':
      case 'margin-left':
      case 'padding-top':
      case 'padding-right':
      case 'padding-bottom':
      case 'padding-left': {
        const length = cssLength(lower, em, name.startsWith('margin'))
        const key = name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())
        if (length !== undefined) style[key] = length
        break
      }
    }
  }
  return style as Style
}

/** What every text inside inherits; everything else belongs to the box itself. */
const TEXT_KEYS = new Set([
  'color',
  'fontFamily',
  'fontSize',
  'fontStyle',
  'fontVariant',
  'fontWeight',
  'letterSpacing',
  'lineHeight',
  'textAlign',
  'textAlignVertical',
  'textDecorationColor',
  'textDecorationLine',
  'textDecorationStyle',
  'textTransform',
])

const splitStyle = (style: Style) => {
  const text: Record<string, unknown> = {}
  const box: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(style)) {
    if (TEXT_KEYS.has(key)) text[key] = value
    else box[key] = value
  }
  return { text: text as TextStyle, box: box as ViewStyle }
}

/** What an element's colours are seen against: the text colour it inherits, what is under it. */
type Backdrop = { color: ColorValue | undefined; background: number }

const BLACK = 0xff000000
const WHITE = 0xffffffff

/** A colour as 0xAARRGGBB, or nothing for one React Native cannot draw. */
const argb = (value: ColorValue | undefined): number | undefined => {
  if (value === undefined) return undefined
  const processed = processColor(value)
  return typeof processed === 'number' ? processed >>> 0 : undefined
}

/** What is under an element's contents: its own background, if any, over what is under it. */
const backgroundUnder = (style: ViewStyle, under: number) => {
  const own = argb(style.backgroundColor)
  return own === undefined ? under : over(own, under)
}

/** The author's own look for an element: `<font>`'s attributes, then its `style`. */
const authorStyle = (node: { tag: string | null; attributes: HtmlAttributes }, em: number) => ({
  ...(node.tag === 'font' ? fontStyle(node.attributes) : undefined),
  ...inlineStyle(node.attributes.style, em),
})

const VISIBLE = /[^\s\u00a0\u200b]/

/** The text drawn inside a node, for a plate under it to be judged by (see darkThemeColors). */
const textInside = (node: HtmlNode, context: Context): TextInside => {
  if (node.type === 'empty') return { inherits: false, colors: [] }
  if (node.type === 'text') return { inherits: VISIBLE.test(node.data), colors: [] }
  const inside: TextInside = { inherits: false, colors: [] }
  for (const child of node.children) {
    const nested = textInside(child, context)
    const own =
      child.type === 'empty' || child.tag === null
        ? undefined
        : argb(
            authorStyle(child, context.rootFontSize).color ??
              context.tagsStyles?.[child.tag]?.color ??
              userAgentStyle(child.tag, child.attributes, context.rootFontSize).color,
          )
    if (own === undefined) inside.inherits ||= nested.inherits
    else if (nested.inherits) inside.colors.push(own)
    inside.colors.push(...nested.colors)
  }
  return inside
}

/** The author's colour as written where the dark theme keeps it, else the one it is adapted to. */
const shownColor = (
  written: ColorValue | undefined,
  value: number | undefined,
  shown: number | undefined,
): ColorValue | undefined =>
  shown === undefined ? undefined : shown === value ? written : hexColor(shown)

/**
 * Built-in look, then the screen's own style for the tag, then the author's: `<font>`'s attributes
 * and the element's `style`. In a dark theme the author's colours are adapted (see
 * darkThemeColors).
 */
const elementStyle = (
  node: Exclude<HtmlNode, { type: 'empty' }>,
  context: Context,
  backdrop: Backdrop,
): Style => {
  const screen = node.tag ? context.tagsStyles?.[node.tag] : undefined
  const builtIn: Style = {
    ...userAgentStyle(node.tag, node.attributes, context.rootFontSize),
    ...screen,
  }
  const { color, backgroundColor, ...author }: Style = authorStyle(node, context.rootFontSize)
  let ownColor = color
  let ownBackground = backgroundColor
  if (context.dark && (color !== undefined || backgroundColor !== undefined)) {
    const written = { color: argb(color), background: argb(backgroundColor) }
    // Without the author's plate the text is on the built-in one, `<mark>`'s yellow, if any.
    const shown = darkThemeColors(
      written,
      {
        color: argb(builtIn.color ?? backdrop.color) ?? BLACK,
        background: backgroundUnder(builtIn, backdrop.background),
      },
      backgroundColor === undefined ? undefined : textInside(node, context),
    )
    ownColor = shownColor(color, written.color, shown.color)
    ownBackground = shownColor(backgroundColor, written.background, shown.background)
  }
  // iOS draws a text's line in a colour of its own: where a screen or the author recolours a link,
  // its underline would stay the built-in blue under the new colour. Browsers draw it in the
  // link's own colour, the adapted one on a dark screen.
  const lineColor = ownColor ?? screen?.color
  const line =
    lineColor !== undefined &&
    screen?.textDecorationColor === undefined &&
    builtIn.textDecorationLine !== undefined &&
    builtIn.textDecorationLine !== 'none'
      ? { textDecorationColor: lineColor }
      : null
  return {
    ...builtIn,
    ...line,
    ...author,
    ...(ownColor !== undefined ? { color: ownColor } : null),
    ...(ownBackground !== undefined ? { backgroundColor: ownBackground } : null),
  }
}

/** A link's href, trimmed: editors leave spaces around some of them. */
const linkOf = (node: { tag: string | null; attributes: HtmlAttributes }) =>
  node.tag === 'a' && node.attributes.href ? node.attributes.href.trim() : undefined

const renderInline = (
  node: HtmlNode,
  context: Context,
  key: number,
  backdrop: Backdrop,
): ReactNode => {
  if (node.type === 'empty' || node.type === 'block') return null
  if (node.tag === null && node.type === 'text') return node.data
  if (node.tag === 'br') return '\n'
  if (node.tag === 'wbr') return '\u200b'
  const { text, box } = splitStyle(elementStyle(node, context, backdrop))
  // Inline, only the text's own background is drawn: margins and paddings have no box to go to.
  const style = box.backgroundColor ? { ...text, backgroundColor: box.backgroundColor } : text
  const inner: Backdrop = {
    color: text.color ?? backdrop.color,
    background: backgroundUnder(box, backdrop.background),
  }
  const href = linkOf(node)
  return (
    <Text
      key={key}
      style={style}
      // Every link takes the press, whether or not the screen does anything with it.
      onPress={href === undefined ? undefined : () => context.onLinkPress?.(href)}
      accessibilityRole={href === undefined ? undefined : 'link'}
    >
      {node.type === 'text'
        ? node.data
        : node.children.map((child, index) => renderInline(child, context, index, inner))}
    </Text>
  )
}

/** A block's line of inline content, in the text style the block passes down. */
const renderLine = (
  node: HtmlPhrasingNode | HtmlTextNode,
  scope: Scope,
  context: Context,
  key: number,
) => {
  const backdrop: Backdrop = { color: scope.text.color, background: scope.background }
  return (
    <Text key={key} style={scope.text}>
      {node.type === 'text'
        ? renderInline(node, context, 0, backdrop)
        : node.children.map((child, index) => renderInline(child, context, index, backdrop))}
    </Text>
  )
}

const renderChildren = (
  node: HtmlBlockNode,
  scope: Scope,
  context: Context,
  edges: { top: boolean; bottom: boolean } = { top: false, bottom: false },
) => {
  // Only a block can take the edge on: text first or last has no margin to drop.
  const shown = node.children.filter(child => child.type !== 'empty')
  const first = shown[0]
  const last = shown[shown.length - 1]
  return node.children.map((child, index) => {
    if (child.type === 'block') {
      return renderBlock(
        child,
        {
          ...scope,
          parentTag: node.tag,
          index,
          siblings: node.children.length,
          edgeTop: edges.top && child === first,
          edgeBottom: edges.bottom && child === last,
        },
        context,
        index,
      )
    }
    return child.type === 'empty' ? null : renderLine(child, scope, context, index)
  })
}

/** A side's length in points; `auto` and percentages count as nothing. */
const sideLength = (...values: unknown[]) => {
  const value = values.find(candidate => candidate !== undefined)
  return typeof value === 'number' ? value : 0
}

/** What a box's sides take from the width inside it: margins, paddings and borders. */
const sideInsets = (box: ViewStyle) =>
  sideLength(box.marginLeft, box.marginHorizontal, box.margin) +
  sideLength(box.marginRight, box.marginHorizontal, box.margin) +
  sideLength(box.paddingLeft, box.paddingHorizontal, box.padding) +
  sideLength(box.paddingRight, box.paddingHorizontal, box.padding) +
  sideLength(box.borderLeftWidth, box.borderWidth) +
  sideLength(box.borderRightWidth, box.borderWidth)

/** Nothing at that side of the box (no padding, no border) that would stop a margin passing through. */
const openTop = (box: ViewStyle) =>
  !box.padding && !box.paddingVertical && !box.paddingTop && !box.borderWidth && !box.borderTopWidth
const openBottom = (box: ViewStyle) =>
  !box.padding &&
  !box.paddingVertical &&
  !box.paddingBottom &&
  !box.borderWidth &&
  !box.borderBottomWidth

/** A pressable box, as a link around a picture is: a ripple on Android, a highlight on iOS. */
const BlockLink = ({
  style,
  onPress,
  children,
}: {
  style: ViewStyle
  onPress: () => void
  children: ReactNode
}) =>
  Platform.OS === 'android' ? (
    <View style={style}>
      <TouchableNativeFeedback
        useForeground
        background={TouchableNativeFeedback.Ripple(PRESS_COLOR, false)}
        onPress={onPress}
        accessibilityRole="link"
      >
        <View>{children}</View>
      </TouchableNativeFeedback>
    </View>
  ) : (
    <TouchableHighlight
      underlayColor={PRESS_COLOR}
      style={style}
      onPress={onPress}
      accessibilityRole="link"
    >
      <View>{children}</View>
    </TouchableHighlight>
  )

function renderBlock(node: HtmlBlockNode, scope: Scope, context: Context, key: number): ReactNode {
  const { text, box: ownBox } = splitStyle(
    elementStyle(node, context, { color: scope.text.color, background: scope.background }),
  )
  const box: ViewStyle = {
    ...ownBox,
    ...(scope.edgeTop ? { marginTop: 0 } : null),
    ...(scope.edgeBottom ? { marginBottom: 0 } : null),
  }
  // As in CSS, an edge margin passes on through a block with nothing at that side: the first
  // paragraph inside a wrapper loses its top margin too.
  const edges = {
    top: !!scope.edgeTop && openTop(box),
    bottom: !!scope.edgeBottom && openBottom(box),
  }
  // A table row's cells share the row's width, its column's own: none may reach out of it.
  const width = scope.width - sideInsets(box)
  const cells = node.tag === 'tr' ? node.children.filter(child => child.type === 'block').length : 0
  const inner: Scope = {
    ...scope,
    text: { ...scope.text, ...text },
    background: backgroundUnder(box, scope.background),
    width: cells ? (width - scope.bleed) / cells : width,
    bleed: cells ? 0 : scope.bleed,
    edgeTop: false,
    edgeBottom: false,
  }
  if (node.tag === 'img') {
    return (
      <HtmlImage
        key={key}
        attributes={node.attributes}
        box={box}
        altColor={inner.text.color}
        maxWidth={inner.width}
      />
    )
  }
  if (node.tag === 'ul' || node.tag === 'ol') {
    return <HtmlList key={key} node={node} box={box} scope={inner} context={context} />
  }
  const children = renderChildren(node, inner, context, edges)
  const href = linkOf(node)
  if (href !== undefined) {
    return (
      <BlockLink key={key} style={box} onPress={() => context.onLinkPress?.(href)}>
        {children}
      </BlockLink>
    )
  }
  return (
    <View key={key} style={box}>
      {children}
    </View>
  )
}

const alphabetic = (index: number, upper: boolean): string => {
  let label = ''
  for (let n = index; n > 0; n = Math.floor((n - 1) / 26)) {
    label = String.fromCharCode(((n - 1) % 26) + (upper ? 65 : 97)) + label
  }
  return label
}

/** An ordered list's counter at its nesting depth: 1, A, a, then 1 again. */
const orderedMarker = (index: number, level: number) => {
  const kind = level % 3
  return `${kind === 0 || index < 1 ? index : alphabetic(index, kind === 1)}. `
}

/** The marker's text: the list's own font, colour and line height. */
const MARKER_KEYS = [
  'fontStyle',
  'fontSize',
  'fontWeight',
  'fontFamily',
  'fontVariant',
  'color',
  'lineHeight',
] as const

/** A disc, circle or square by nesting depth, centred on the first line, then a space. */
const UnorderedMarker = ({ level, text }: { level: number; text: TextStyle }) => {
  const fontSize = text.fontSize ?? 14
  const lineHeight = text.lineHeight ?? fontSize * 1.3
  const kind = level % 3
  const size = fontSize / (kind === 2 ? 1.2 * 2.8 : 2.8)
  const shape: ViewStyle =
    kind === 0
      ? { borderRadius: size, backgroundColor: text.color }
      : kind === 1
        ? { borderRadius: size, borderWidth: size / 10, borderColor: text.color }
        : { backgroundColor: text.color }
  return (
    <>
      <View style={[{ width: size, height: size, top: (lineHeight - size) / 2 }, shape]} />
      <Text style={text}> </Text>
    </>
  )
}

const HtmlList = ({
  node,
  box,
  scope,
  context,
}: {
  node: HtmlBlockNode
  box: ViewStyle
  scope: Scope
  context: Context
}) => {
  const ordered = node.tag === 'ol'
  const level = ordered ? scope.olLevel + 1 : scope.ulLevel + 1
  // A picture in an item keeps to the list's column: reaching out, it would cover the markers.
  const listScope: Scope = {
    ...scope,
    ...(ordered ? { olLevel: level } : { ulLevel: level }),
    width: scope.width - scope.bleed,
    bleed: 0,
  }
  const start = Number(node.attributes.start)
  const first = node.attributes.start && !Number.isNaN(start) ? start : 1
  // Only an item has a marker and a number. Anything else straight in the list, such as a list
  // put there with no item around it, is indented with the items, but with no marker of its own.
  let count = 0
  const numbers = node.children.map(child =>
    child.type === 'block' && child.tag === 'li' ? first + count++ : undefined,
  )
  const markerText: TextStyle = {
    flexGrow: 0,
    flexShrink: 0,
    textAlign: 'right',
    alignSelf: 'flex-end',
    lineHeight: 14 * 1.3,
    fontSize: 14,
    color: 'black',
  }
  for (const key of MARKER_KEYS) {
    if (scope.text[key] !== undefined) Object.assign(markerText, { [key]: scope.text[key] })
  }
  // The indent is the markers' column; a list opening or closing a list item adds no margin there.
  // A list straight inside a list stands in for an item and, as in browsers, has no margins at all.
  const markerColumn: ViewStyle = { width: box.paddingLeft }
  const inList = scope.parentTag === 'ul' || scope.parentTag === 'ol'
  const nested = scope.parentTag === 'li'
  const style: ViewStyle[] = [
    box,
    inList || (nested && scope.index === 0) ? s.noMarginTop : {},
    inList || (nested && scope.index === scope.siblings - 1) ? s.noMarginBottom : {},
    s.listBox,
  ]
  const children = renderChildren(node, listScope, context)
  return (
    <View style={style}>
      {children.map((child, index) => {
        if (node.children[index].type === 'empty') return null
        const number = numbers[index]
        return (
          <View key={index} style={s.listItem}>
            {number === undefined ? (
              <View style={markerColumn} />
            ) : ordered ? (
              <View style={markerColumn}>
                <Text numberOfLines={1} ellipsizeMode="clip" style={markerText}>
                  {orderedMarker(number, level)}
                </Text>
              </View>
            ) : (
              <View style={[markerColumn, s.unorderedMarker]}>
                <UnorderedMarker level={level} text={markerText} />
              </View>
            )}
            <View style={s.listContent}>{child}</View>
          </View>
        )
      })}
    </View>
  )
}

type Size = { width: number; height: number }

const FALLBACK_SIZE: Size = { width: 100, height: 100 }

const fitInto = (box: Size, size: Size): Size => {
  const ratio = size.width / size.height
  if (size.width > box.width) return fitInto(box, { width: box.width, height: box.width / ratio })
  if (size.height > box.height) {
    return fitInto(box, { width: box.height * ratio, height: box.height })
  }
  return size
}

const attributeSize = (value: string | undefined) =>
  value !== undefined && /^[\d.]+$/.test(value.trim()) ? parseFloat(value) : undefined

/**
 * A picture in a news post: at the size its tag gives, else at its own size, never wider than
 * `maxWidth` and never enlarged; an empty box while its size is fetched, its alt text if it fails,
 * and nothing at all if it fails with no alt text.
 */
const HtmlImage = ({
  attributes,
  box,
  altColor,
  maxWidth,
}: {
  attributes: HtmlAttributes
  box: ViewStyle
  altColor: TextStyle['color']
  maxWidth: number
}) => {
  const src = imageSource(attributes.src) ?? ''
  const [natural, setNatural] = useState<Size | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    setNatural(null)
    setFailed(false)
    if (!src) return
    let cancelled = false
    Image.getSize(
      src,
      (width, height) => !cancelled && setNatural({ width, height }),
      () => !cancelled && setFailed(true),
    )
    return () => {
      cancelled = true
    }
  }, [src])

  const { width, height, ...containerBox } = box
  // Sizes in percent are not followed: the picture takes its own size instead.
  const specifiedWidth = typeof width === 'number' ? width : attributeSize(attributes.width)
  const specifiedHeight = typeof height === 'number' ? height : attributeSize(attributes.height)
  const limit: Size = {
    // Blocks indented deeper than the screen is wide leave no room at all, not less than none.
    width: Math.max(
      0,
      Math.min(
        maxWidth,
        typeof box.maxWidth === 'number' ? box.maxWidth : Infinity,
        specifiedWidth ?? Infinity,
      ),
    ),
    height: Math.min(
      specifiedHeight ?? Infinity,
      typeof box.maxHeight === 'number' ? box.maxHeight : Infinity,
    ),
  }
  const size =
    specifiedWidth !== undefined && specifiedHeight !== undefined
      ? fitInto(limit, { width: specifiedWidth, height: specifiedHeight })
      : natural && fitInto(limit, natural)
  const alt = attributes.alt
  let content: ReactNode
  if (failed) {
    // An empty frame says nothing, and the page has room for the text after it.
    if (!alt?.trim()) return null
    content = (
      <View
        style={[s.altBox, size ?? FALLBACK_SIZE, { borderColor: altColor }]}
        accessibilityRole="image"
        accessibilityLabel={alt}
      >
        <Text style={[s.altText, { color: altColor }]}>{alt}</Text>
      </View>
    )
  } else if (size) {
    content = <Image source={{ uri: src }} onError={() => setFailed(true)} style={size} />
  } else {
    content = <View style={FALLBACK_SIZE} />
  }
  return (
    <View
      style={[s.imageContainer, containerBox]}
      accessibilityRole={alt ? 'image' : 'none'}
      accessibilityLabel={alt || undefined}
    >
      {content}
    </View>
  )
}

const DEFAULT_BASE_STYLE: TextStyle = { fontSize: 14 }

type HtmlTextProps = {
  html: string
  /** The text style everything inherits; its font size is also 1em. 14 pt text without it. */
  baseStyle?: TextStyle
  /** A tag's style over its built-in one, such as the links' colour. */
  tagsStyles?: Partial<Record<string, TextStyle>>
  onLinkPress?: (href: string) => void
  /** The widest a picture may be, the window's width without it. */
  contentWidth?: number
}

const COLUMN_TAGS = new Set(['ul', 'ol', 'tr'])

/** A picture in a list or a table row, which has to know the text's own column to fit in. */
const hasPictureInColumn = (node: HtmlNode, inColumn = false): boolean =>
  (node.type === 'block' || node.type === 'phrasing') &&
  ((inColumn && node.tag === 'img') ||
    node.children.some(child =>
      hasPictureInColumn(child, inColumn || (node.tag !== null && COLUMN_TAGS.has(node.tag))),
    ))

/** A piece of PastVu's HTML: a description, a comment, a news post. */
export const HtmlText = memo(function HtmlText({
  html,
  baseStyle = DEFAULT_BASE_STYLE,
  tagsStyles,
  onLinkPress,
  contentWidth,
}: HtmlTextProps) {
  const window = useWindowDimensions()
  const { colors, names } = useTheme()
  const root = useMemo(() => parseHtml(html), [html])
  // The text's column, measured only where a list's or a table's picture needs it.
  const measure = useMemo(() => hasPictureInColumn(root), [root])
  const [column, setColumn] = useState<number>()
  const maxImageWidth = contentWidth ?? window.width
  const context: Context = {
    rootFontSize: typeof baseStyle.fontSize === 'number' ? baseStyle.fontSize : 14,
    tagsStyles,
    onLinkPress,
    dark: names?.themeName === 'dark',
  }
  const scope: Scope = {
    text: baseStyle,
    // The screens draw texts on the app's background.
    background: argb(colors.backgroundApp ?? colors.background) ?? WHITE,
    width: maxImageWidth,
    bleed: column === undefined ? 0 : Math.max(0, maxImageWidth - column),
    ulLevel: -1,
    olLevel: -1,
    parentTag: null,
    index: 0,
    siblings: 1,
    edgeTop: true,
    edgeBottom: true,
  }
  const content = renderBlock(root, scope, context, 0)
  return measure ? (
    <View onLayout={event => setColumn(event.nativeEvent.layout.width)}>{content}</View>
  ) : (
    content
  )
})

const s = StyleSheet.create({
  noMarginTop: { marginTop: 0 },
  noMarginBottom: { marginBottom: 0 },
  listBox: { position: 'relative', paddingLeft: 0 },
  listItem: { flexWrap: 'nowrap', alignSelf: 'stretch', flexDirection: 'row' },
  listContent: { flexShrink: 1 },
  unorderedMarker: { flexDirection: 'row', justifyContent: 'flex-end' },
  imageContainer: { flexDirection: 'row', alignSelf: 'stretch', justifyContent: 'center' },
  altBox: {
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  altText: { textAlign: 'center', fontStyle: 'italic' },
})
