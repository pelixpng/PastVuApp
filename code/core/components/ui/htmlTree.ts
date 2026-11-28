/**
 * PastVu's texts (photo descriptions, comments, news) are HTML written by its users. This turns
 * such HTML into the tree HtmlText draws: a fixed set of elements become blocks, white space
 * collapses as CSS collapses it, broken markup is mended the way browsers mend it, and even an
 * empty paragraph keeps its margins.
 */

export type HtmlAttributes = Record<string, string>

/** Text: plain (no tag), or an element holding nothing but text, such as `<a>` or `<br>`. */
export type HtmlTextNode = {
  type: 'text'
  tag: string | null
  attributes: HtmlAttributes
  data: string
  /** Inside `<pre>`: white space and line breaks are kept as written. */
  preserve: boolean
}

/** An inline element holding more than text; without a tag, one line of a block's inline content. */
export type HtmlPhrasingNode = {
  type: 'phrasing'
  tag: string | null
  attributes: HtmlAttributes
  children: HtmlNode[]
  preserve: boolean
}

/** A box: a paragraph, a list, a quote, a picture, the whole text. */
export type HtmlBlockNode = {
  type: 'block'
  tag: string | null
  attributes: HtmlAttributes
  children: HtmlNode[]
  preserve: boolean
}

/** An element drawn as nothing, such as `<iframe>`, which still splits the lines around it. */
export type HtmlEmptyNode = { type: 'empty' }

export type HtmlNode = HtmlTextNode | HtmlPhrasingNode | HtmlBlockNode | HtmlEmptyNode

const NAMED: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
  laquo: '«',
  raquo: '»',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  copy: '©',
  reg: '®',
  trade: '™',
  deg: '°',
  times: '×',
  minus: '−',
  plusmn: '±',
  frac12: '½',
  bdquo: '„',
  ldquo: '“',
  rdquo: '”',
  lsquo: '‘',
  rsquo: '’',
  sbquo: '‚',
  prime: '′',
  Prime: '″',
  bull: '•',
  middot: '·',
  sect: '§',
  para: '¶',
  euro: '€',
  pound: '£',
  numero: '№',
  shy: '\u00ad',
  zwnj: '\u200c',
  zwj: '\u200d',
  thinsp: '\u2009',
  ensp: '\u2002',
  emsp: '\u2003',
  auml: 'ä',
  ouml: 'ö',
  uuml: 'ü',
  Auml: 'Ä',
  Ouml: 'Ö',
  Uuml: 'Ü',
  szlig: 'ß',
  eacute: 'é',
  egrave: 'è',
  agrave: 'à',
  ccedil: 'ç',
}

// An entity with its `;`, or one of the few old names browsers also read without it, as PastVu's
// own link markup leaves them: it takes `&quot` into a link and the `;` after it. Not before a
// letter, a digit or `=`, though: `&params=` in an address shown as text is a query, which a
// browser would garble into `¶ms=`.
const ENTITY = /&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);|&(quot|amp|lt|gt|nbsp)(?![a-z0-9=])/gi

const decode = (text: string, legacyNames: boolean): string =>
  text.indexOf('&') === -1
    ? text
    : text.replace(ENTITY, (match, body: string | undefined, legacy: string | undefined) => {
        if (legacy) return legacyNames ? NAMED[legacy.toLowerCase()] : match
        if (!body) return match
        if (body[0] === '#') {
          const hex = body[1] === 'x' || body[1] === 'X'
          const code = hex ? parseInt(body.slice(2), 16) : Number(body.slice(1))
          return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match
        }
        // Names are case-sensitive, but the old upper-case spellings like &QUOT; still count.
        return NAMED[body] ?? NAMED[body.toLowerCase()] ?? match
      })

/** Tolerant of a bare `&`, as in a link's query: what is not an entity stays as written. */
export const decodeEntities = (text: string): string => decode(text, true)

/**
 * An attribute's value: only entities with their `;`. A link's address keeps a stray `&quot` as
 * written, which is what the screens' link handling expects.
 */
const decodeAttribute = (value: string): string => decode(value, false)

/** Elements with no contents and no closing tag. */
const VOID_TAGS = new Set([
  'area',
  'base',
  'basefont',
  'br',
  'col',
  'command',
  'embed',
  'frame',
  'hr',
  'img',
  'input',
  'isindex',
  'keygen',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
])

/**
 * The elements an opening tag closes when one of them is the innermost open element, the way
 * browsers mend markup: `<p>a<p>b` is two paragraphs, a list inside a paragraph ends it.
 */
const IMPLIED_CLOSE = new Map<string, Set<string>>([
  ['tr', new Set(['tr', 'th', 'td'])],
  ['th', new Set(['th'])],
  ['td', new Set(['thead', 'th', 'td'])],
  ['li', new Set(['li'])],
  ['dd', new Set(['dd', 'dt'])],
  ['dt', new Set(['dd', 'dt'])],
  ['tbody', new Set(['thead', 'tbody'])],
  ['tfoot', new Set(['thead', 'tbody'])],
  ...[
    'p',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'address',
    'article',
    'aside',
    'blockquote',
    'details',
    'div',
    'dl',
    'fieldset',
    'figcaption',
    'figure',
    'footer',
    'form',
    'header',
    'hr',
    'main',
    'nav',
    'ol',
    'pre',
    'section',
    'table',
    'ul',
  ].map(tag => [tag, new Set(['p'])] as const),
])

/** Elements drawn as boxes, one under another. */
const BLOCK_TAGS = new Set([
  'address',
  'article',
  'aside',
  'blockquote',
  'body',
  'dd',
  'dir',
  'div',
  'dl',
  'dt',
  'figcaption',
  'figure',
  'footer',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'header',
  'hgroup',
  'hr',
  'img',
  'li',
  'listing',
  'main',
  'menu',
  'nav',
  'ol',
  'p',
  'picture',
  'plaintext',
  'pre',
  'section',
  'table',
  'tbody',
  'td',
  'tfoot',
  'th',
  'thead',
  'tr',
  'ul',
  'xmp',
])

/** Drawn as nothing, with everything inside: forms, media, scripts, the document's head. */
const EMPTY_TAGS = new Set([
  'accesskey',
  'area',
  'audio',
  'base',
  'button',
  'canvas',
  'caption',
  'col',
  'colgroup',
  'datalist',
  'details',
  'dialog',
  'embed',
  'fieldset',
  'form',
  'head',
  'iframe',
  'input',
  'label',
  'legend',
  'link',
  'map',
  'math',
  'meta',
  'meter',
  'noscript',
  'object',
  'optgroup',
  'option',
  'output',
  'param',
  'progress',
  'script',
  'select',
  'source',
  'style',
  'summary',
  'svg',
  'template',
  'textarea',
  'title',
  'track',
  'video',
])

const PRE_TAGS = new Set(['pre', 'xmp', 'listing', 'plaintext'])

/** Blocks whose place counts even when empty: a list's item, a table's cell. */
const PLACE_TAGS = new Set(['li', 'td', 'th'])

type DomElement = { tag: string; attributes: HtmlAttributes; children: DomNode[] }
type DomNode = DomElement | string

const parseAttributes = (source: string): HtmlAttributes => {
  const attributes: HtmlAttributes = {}
  for (const match of source.matchAll(
    /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g,
  )) {
    const name = match[1].toLowerCase()
    // The first of two same-named attributes wins, as in browsers.
    if (!(name in attributes)) {
      attributes[name] = decodeAttribute(match[2] ?? match[3] ?? match[4] ?? '')
    }
  }
  return attributes
}

const buildDom = (html: string): DomElement => {
  const root: DomElement = { tag: '', attributes: {}, children: [] }
  const stack = [root]
  const append = (node: DomNode) => {
    const { children } = stack[stack.length - 1]
    const last = children[children.length - 1]
    if (typeof node === 'string' && typeof last === 'string') {
      children[children.length - 1] = last + node
    } else {
      children.push(node)
    }
  }
  const open = (tag: string, attributes: HtmlAttributes) => {
    const closes = IMPLIED_CLOSE.get(tag)
    while (closes && stack.length > 1 && closes.has(stack[stack.length - 1].tag)) stack.pop()
    const element: DomElement = { tag, attributes, children: [] }
    append(element)
    if (!VOID_TAGS.has(tag)) stack.push(element)
  }
  const close = (tag: string) => {
    if (VOID_TAGS.has(tag)) {
      // `</br>` is read as a line break; any other closed void element is ignored.
      if (tag === 'br') open('br', {})
      return
    }
    for (let i = stack.length - 1; i > 0; i--) {
      if (stack[i].tag === tag) {
        stack.length = i
        return
      }
    }
    // A `</p>` with no paragraph open is an empty paragraph. The texts are sent to HtmlText
    // wrapped in <p>, so one of these follows every text that has a block of its own inside.
    if (tag === 'p') append({ tag, attributes: {}, children: [] })
  }

  for (const token of html.split(/(<!--[\s\S]*?-->|<[!?][^>]*>|<\/?[a-zA-Z][^>]*>)/)) {
    if (!token) continue
    const tag = token.match(/^<(\/?)([a-zA-Z][^\s/>]*)/)
    if (tag) {
      const name = tag[2].toLowerCase()
      if (tag[1]) close(name)
      else open(name, parseAttributes(token.slice(tag[0].length)))
    } else if (!/^<[!?]/.test(token)) {
      // Comments, the doctype and processing instructions are left out.
      append(decodeEntities(token))
    }
  }
  return root
}

/**
 * A picture's address as the app can load it, or nothing for one that loads nowhere: blank, or an
 * address on the author's own computer such as `chrome-extension:`, which an extension left in an
 * old post. Plain http is asked for over https: iOS and Android release builds refuse it, and the
 * site, served over https, has the browser upgrade such pictures too. A path is on PastVu.
 */
export const imageSource = (src: string | undefined): string | undefined => {
  const address = src?.trim()
  if (!address) return undefined
  if (/^https:/i.test(address) || /^data:image\//i.test(address)) return address
  if (/^http:/i.test(address)) return `https:${address.slice(5)}`
  if (address.startsWith('//')) return `https:${address}`
  if (/^[a-z][a-z0-9+.-]*:/i.test(address)) return undefined
  return `https://pastvu.com${address.startsWith('/') ? '' : '/'}${address}`
}

/** `white-space` as an element's own style sets it: only `pre` and `normal` are understood. */
const ownWhiteSpace = (style: string | undefined) =>
  style?.match(/(?:^|;)\s*white-space\s*:\s*(pre|normal)\s*(?:!important\s*)?(?:;|$)/i)?.[1]

const isWhiteSpace = (node: HtmlNode) =>
  node.type === 'text' && node.tag === null && /^[ \t\n\r\f]*$/.test(node.data)

/**
 * A node, or, as a string, what is left of an element that held nothing but pictures that load
 * nowhere and white space: nothing of a block, the white space of an inline element.
 */
type Translated = HtmlNode | string

/**
 * The children as nodes, and whether pictures that load nowhere were left out of them. The text on
 * either side of what was left out joins up, as if it had never been there.
 */
const translateChildren = (children: DomNode[], preserve: boolean) => {
  const nodes: HtmlNode[] = []
  let lost = false
  for (const child of children) {
    let node = translate(child, preserve)
    if (typeof node === 'string') {
      lost = true
      if (!node) continue
      node = { type: 'text', tag: null, attributes: {}, data: node, preserve }
    }
    const last = nodes[nodes.length - 1]
    if (node.type === 'text' && node.tag === null && last?.type === 'text' && last.tag === null) {
      last.data += node.data
    } else {
      nodes.push(node)
    }
  }
  return { nodes, lost }
}

function translate(node: DomNode, preserve: boolean): Translated {
  if (typeof node === 'string') {
    return { type: 'text', tag: null, attributes: {}, data: node, preserve }
  }
  const { attributes } = node
  if (EMPTY_TAGS.has(node.tag)) return { type: 'empty' }
  // A picture at an address that loads nowhere, such as the `chrome-extension:` icon an extension
  // left in old posts, is left out whole: on the site it lay out of the text's way, positioned
  // absolutely, so here it gives no box and no empty line. One with no address at all becomes an
  // empty span.
  if (node.tag === 'img' && attributes.src?.trim() && !imageSource(attributes.src)) return ''
  const tag = node.tag === 'img' && !imageSource(attributes.src) ? 'span' : node.tag
  const whiteSpace = ownWhiteSpace(attributes.style)?.toLowerCase()
  const nodePreserve = whiteSpace ? whiteSpace === 'pre' : preserve || PRE_TAGS.has(tag)
  const { nodes: children, lost } = translateChildren(node.children, nodePreserve)
  // An element left with nothing but white space once such pictures are dropped is dropped too, or
  // a paragraph would still show its margins. Only one they emptied, though: a `<p></p>` written
  // empty keeps its margins. An inline element leaves its white space behind, which may be all
  // that parts the words around it.
  if (lost && !nodePreserve && children.every(isWhiteSpace)) {
    if (!BLOCK_TAGS.has(tag)) return children.map(child => (child as HtmlTextNode).data).join('')
    // A list item stays, empty, to keep its marker and the numbers after it; a cell to keep its
    // column. On the site they stood so, the picture taking no room in them.
    if (!PLACE_TAGS.has(tag)) return ''
    return { type: 'block', tag, attributes, children: [], preserve: nodePreserve }
  }
  if (BLOCK_TAGS.has(tag)) {
    return { type: 'block', tag, attributes, children, preserve: nodePreserve }
  }
  // Text-level elements, and tags no HTML version knows (old posts carry <font>), whose text is
  // kept as plain text.
  const only = children[0]
  if (children.length <= 1 && (only === undefined || (only.type === 'text' && only.tag === null))) {
    return { type: 'text', tag, attributes, data: only?.data ?? '', preserve: nodePreserve }
  }
  return { type: 'phrasing', tag, attributes, children, preserve: nodePreserve }
}

const isInline = (node: HtmlNode) => node.type === 'text' || node.type === 'phrasing'

/** A block's runs of inline content, each wrapped as one line of text. */
const groupInline = (children: HtmlNode[], preserve: boolean): HtmlNode[] => {
  const grouped: HtmlNode[] = []
  let run: HtmlNode[] = []
  const flush = () => {
    if (run.length) {
      grouped.push({ type: 'phrasing', tag: null, attributes: {}, children: run, preserve })
    }
    run = []
  }
  for (const child of children) {
    if (isInline(child)) {
      run.push(child)
    } else {
      flush()
      grouped.push(child)
    }
  }
  flush()
  return grouped
}

/**
 * A block inside an inline element turns that element into a block too, up to the nearest block:
 * `<a href><img></a>` is a pressable box around the picture.
 */
const hoist = (node: HtmlNode): HtmlNode => {
  if (node.type === 'text' || node.type === 'empty') return node
  const children = node.children.map(hoist)
  if (node.type === 'phrasing' && !children.some(child => child.type === 'block')) {
    return { ...node, children }
  }
  return {
    type: 'block',
    tag: node.tag,
    attributes: node.attributes,
    children: children.length ? groupInline(children, node.preserve) : children,
    preserve: node.preserve,
  }
}

const isVoidText = (node: HtmlTextNode) => node.tag === 'br' || node.tag === 'wbr'

const isEmpty = (node: HtmlNode): boolean =>
  node.type === 'text'
    ? node.tag === null && !node.data
    : node.type === 'phrasing' && node.tag === null && node.children.every(isEmpty)

const startsWithSpace = (node: HtmlNode): boolean => {
  if (node.type === 'empty' || node.preserve) return false
  if (node.type === 'text') return !isEmpty(node) && node.data[0] === ' '
  return !!node.children.length && startsWithSpace(node.children[0])
}

const endsWithSpace = (node: HtmlNode): boolean => {
  if (node.type === 'empty' || node.preserve) return false
  if (node.type === 'text') {
    return !isEmpty(node) && (isVoidText(node) || node.data[node.data.length - 1] === ' ')
  }
  return !!node.children.length && endsWithSpace(node.children[node.children.length - 1])
}

/**
 * White space as CSS collapses it: runs of spaces and line breaks become one space, which never
 * doubles up across tags, never follows a `<br>` and never opens or closes a line.
 */
const collapse = (root: HtmlBlockNode) => {
  // Each element's ends are trimmed once, as the text inside them is final by then.
  const trimmedStart = new Set<HtmlNode>()
  const trimmedEnd = new Set<HtmlNode>()

  // A child left empty by the trim is dropped, and the trim goes on to the next one at that end:
  // at the end of `<span> <b>y</b> </span> ` the space after the span goes first, then its own.
  const trimStart = (node: HtmlNode) => {
    if (node.type === 'text') {
      if (startsWithSpace(node)) node.data = node.data.slice(1)
    } else if (node.type !== 'empty' && !trimmedStart.has(node) && node.children.length) {
      trimmedStart.add(node)
      while (node.children.length) {
        trimStart(node.children[0])
        if (!isEmpty(node.children[0])) break
        node.children.splice(0, 1)
      }
    }
  }
  const trimEnd = (node: HtmlNode) => {
    if (node.type === 'text') {
      if (endsWithSpace(node)) node.data = node.data.slice(0, -1)
    } else if (node.type !== 'empty' && !trimmedEnd.has(node) && node.children.length) {
      trimmedEnd.add(node)
      while (node.children.length) {
        const last = node.children.length - 1
        trimEnd(node.children[last])
        if (!isEmpty(node.children[last])) break
        node.children.splice(last, 1)
      }
    }
  }
  const visit = (node: HtmlNode) => {
    if (node.type === 'text') {
      if (!node.preserve) {
        node.data = node.data
          .replace(/[ \t]*[\r\n\f]+[ \t]*/g, '\n')
          .replace(/(\u200b\n\u200b?|\u200b?\n\u200b)/g, '\u200b')
          .replace(/\n/g, ' ')
          .replace(/[ \t]+/g, ' ')
      }
    } else if (node.type === 'phrasing') {
      node.children.forEach((child, index) => {
        visit(child)
        if (index > 0 && startsWithSpace(child) && endsWithSpace(node.children[index - 1])) {
          trimStart(child)
        }
      })
      // Only a whole line drops the spaces at its ends. An element inside it keeps its own, as the
      // line goes on around it: `<a>list</a> </strong><span>with` keeps the space between words.
      if (node.tag === null) {
        trimStart(node)
        trimEnd(node)
      }
    } else if (node.type === 'block') {
      node.children.forEach(visit)
      node.children = node.children.filter(child => !isEmpty(child))
    }
  }
  visit(root)
  trimStart(root)
  trimEnd(root)
}

/** The HTML as a tree of blocks and lines of text, the root being the text as a whole. */
export const parseHtml = (html: string): HtmlBlockNode => {
  const children = translateChildren(buildDom(html).children, false).nodes
  const root = hoist({
    type: 'block',
    tag: null,
    attributes: {},
    children,
    preserve: false,
  }) as HtmlBlockNode
  collapse(root)
  return root
}

/*
 * Colours, as React Native's processColor gives them: 0xAARRGGBB, signed on Android. Kept here, out
 * of HtmlText, so the dark theme's choice can be checked without React Native.
 */

const channel = (color: number, shift: number) => ((color >>> 0) >>> shift) & 255

/** WCAG's relative luminance, 0 for black to 1 for white; the alpha is left out. */
export const luminance = (color: number): number => {
  const [r, g, b] = [16, 8, 0].map(shift => {
    const value = channel(color, shift) / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** A colour as it looks over an opaque one: a translucent one mixed with what is under it. */
export const over = (color: number, background: number): number => {
  const alpha = channel(color, 24) / 255
  const mix = (shift: number) =>
    Math.round(channel(color, shift) * alpha + channel(background, shift) * (1 - alpha))
  return ((0xff << 24) | (mix(16) << 16) | (mix(8) << 8) | mix(0)) >>> 0
}

/** WCAG's contrast ratio of two opaque colours: 1 when alike, 21 for black on white. */
export const contrastRatio = (a: number, b: number): number => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

/** An opaque colour as `#rrggbb`, the way a style takes it. */
export const hexColor = (color: number): string =>
  `#${((color >>> 0) & 0xffffff).toString(16).padStart(6, '0')}`

/*
 * The dark theme adapts colours in OKLCH, Björn Ottosson's perceptual space: there a colour's
 * lightness changes on its own, the hue the eye sees staying put. HSL's lightness is no measure of
 * how light a colour looks, and its hues drift as it changes (a lighter blue turns violet); so do
 * CIELAB's blues, towards purple. The conversion is Ottosson's, from linear sRGB.
 */

/** Lightness from 0 for black to 1 for white, chroma from 0 for greys, hue in radians. */
type Lch = { l: number; c: number; h: number }

const toLinear = (value: number) =>
  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
const toGamma = (value: number) =>
  value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055

/** An opaque colour in OKLCH; the alpha is left out. */
export const oklch = (color: number): Lch => {
  const [r, g, b] = [16, 8, 0].map(shift => toLinear(channel(color, shift) / 255))
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return {
    l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    c: Math.hypot(a, bb),
    h: Math.atan2(bb, a),
  }
}

/** Linear sRGB, outside 0 to 1 for a colour sRGB has not got. */
const linearRgb = ({ l, c, h }: Lch) => {
  const a = c * Math.cos(h)
  const b = c * Math.sin(h)
  const lc = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const mc = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const sc = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * lc - 3.3077115913 * mc + 0.2309699292 * sc,
    -1.2684380046 * lc + 2.6097574011 * mc - 0.3413193965 * sc,
    -0.0041960863 * lc - 0.7034186147 * mc + 1.707614701 * sc,
  ]
}

const inGamut = (lch: Lch) => linearRgb(lch).every(value => value > -1e-4 && value < 1 + 1e-4)

/**
 * Where a test that changes once between two values turns: the value nearest `fail` that passes,
 * found by halving, to well within a step of 8-bit colour.
 */
const boundary = (fail: number, pass: number, test: (value: number) => boolean) => {
  for (let step = 0; step < 20; step++) {
    const middle = (fail + pass) / 2
    if (test(middle)) pass = middle
    else fail = middle
  }
  return pass
}

/** An OKLCH colour as an opaque one. Out of sRGB, it gives up chroma, keeping lightness and hue. */
const fromOklch = (lch: Lch): number => {
  const fitted = inGamut(lch) ? lch : { ...lch, c: boundary(lch.c, 0, c => inGamut({ ...lch, c })) }
  const [r, g, b] = linearRgb(fitted).map(value =>
    Math.round(toGamma(Math.min(1, Math.max(0, value))) * 255),
  )
  return ((0xff << 24) | (r << 16) | (g << 8) | b) >>> 0
}

/** WCAG's least contrast for large text, below which a line in a post stops being read. */
const MIN_CONTRAST = 3
/** WCAG's contrast for body text: what a colour made lighter is brought up to. */
const TEXT_CONTRAST = 4.5
/**
 * The lightest plate kept as written: one lighter shows as a bright stripe on a dark screen,
 * whatever the text on it (the old rules' pink rgb(217, 150, 148), 0.39, has 7:1 to the screen).
 * The slate #677A8F an old post sets its white and green text on, 0.19, stays.
 */
const MAX_PLATE_LUMINANCE = 0.2
/**
 * How light a plate made dark is: on it the app's text, #C1C1C1, has 6.1:1 and its links,
 * #428BF9, 3.3:1, while the plate still stands out from the screen's #1C1C1E (1.5:1) and the
 * cards' #2C2C2E (1.25:1), its hue telling it apart beyond that.
 */
const DARK_PLATE_LUMINANCE = 0.045
/**
 * OKLCH chroma under which a colour passes for a grey, dropped rather than adapted. The posts'
 * colours are those of Office's palette, as editors offer it, and this parts it where its tints
 * part: the row of 60% tints the rules mark lines with is coloured throughout, down to its violet
 * #CCC1D9 at 0.035, so a blue highlight keeps its meaning as a pink one does; beige (0.033), misty
 * rose (0.030) and the 80% tints of red, green and orange (0.024 to 0.030) are all but white, and
 * go rather than turn murky. Grey and black text has none, dark red, blue and brown 0.09 and more.
 */
const MIN_CHROMA = 0.034

const BLACK = 0xff000000

const standsOut = (color: number, background: number) =>
  contrastRatio(over(color, background), background) >= MIN_CONTRAST

/**
 * A colour search that remembers what it found: a post repeats its few colours many times over,
 * the old rules' pink plate fifteen times in one.
 */
const remembered = <Other, Found>(find: (color: number, other: Other) => Found) => {
  const found = new Map<string, Found>()
  return (color: number, other: Other): Found => {
    const key = `${color} ${other}`
    if (!found.has(key)) {
      if (found.size >= 256) found.clear()
      found.set(key, find(color, other))
    }
    return found.get(key) as Found
  }
}

/**
 * A text colour made lighter at its hue, with as much of its chroma as sRGB holds there, just until
 * it reads as body text does; nothing where even white falls short, as on a mid-tone plate.
 */
const lighterText = remembered((color: number, background: number): number | undefined => {
  const lch = oklch(color)
  const reads = (l: number) => contrastRatio(fromOklch({ ...lch, l }), background) >= TEXT_CONTRAST
  return reads(1) ? fromOklch({ ...lch, l: boundary(lch.l, 1, reads) }) : undefined
})

const radians = (degrees: number) => (degrees * Math.PI) / 180
const AMBER_HUE = radians(95)
const YELLOW_HUE = radians(115)
const GREEN_HUE = radians(120)

/**
 * The hue a plate is made dark at. Yellow has no dark tone of its own: at its hue it darkens to
 * olive, a green no author chose, which beside a dark gold reads as a third kind of highlight. Dark
 * themes turn dark yellows towards amber, as Radix's and GitHub's do, and so does this: yellows,
 * 95° to 115°, become 95°, the few hues on to 120° close up after them, and greens keep theirs,
 * the editor's olive green (121° to 125°) among them.
 */
const plateHue = (hue: number) => {
  if (hue <= AMBER_HUE || hue >= GREEN_HUE) return hue
  const spread = (GREEN_HUE - AMBER_HUE) / (GREEN_HUE - YELLOW_HUE)
  return Math.max(AMBER_HUE, GREEN_HUE - (GREEN_HUE - hue) * spread)
}

/**
 * A plate made dark: the lightest tone of it no lighter than DARK_PLATE_LUMINANCE on which `text`,
 * the colour that text without one of its own takes there, still stands out. A plate already so
 * dark stays as it is.
 */
const darkerPlate = remembered((plate: number, text: number): number => {
  const fits = (tone: number) => luminance(tone) <= DARK_PLATE_LUMINANCE && standsOut(text, tone)
  if (fits(plate)) return plate
  const lch = oklch(plate)
  const hue = plateHue(lch.h)
  const tone = (l: number) => fromOklch({ ...lch, l, h: hue })
  return tone(boundary(lch.l, 0, l => fits(tone(l))))
})

/**
 * The text drawn inside an element: whether some of it takes the element's own colour, and the
 * colours the elements inside set for theirs.
 */
export type TextInside = { inherits: boolean; colors: number[] }

/**
 * The colours an element is drawn in on a dark screen. Posts were written on the site's white
 * page: black and grey text there all but vanishes on a dark screen, dark red turns murky, and pale
 * plates under the theme's light text hide it or glare. So:
 * - a background stays as written when it is dark and all the text on it stands out from it;
 *   otherwise a coloured one is made dark at its hue (a yellow at amber's, see plateHue), so that
 *   a pink or yellow highlight still marks its lines, and a grey or white one goes;
 * - a text colour stays as written when it stands out from the background finally under it;
 *   otherwise a coloured one is made lighter at its hue, so red stays red, and black or grey goes.
 * What goes is left to the theme: the text takes the colour around it, the plate shows what is
 * under it. `around` is the text colour the element has without the author's, and the background
 * under its text without the author's: a built-in one, as `<mark>`'s, or what is under the
 * element. A colour comes back as written, or opaque where it was adapted.
 */
export const darkThemeColors = (
  own: { color?: number; background?: number },
  around: { color: number; background: number },
  inside: TextInside = { inherits: true, colors: [] },
): { color?: number; background?: number } => {
  let under = around.background
  let background: number | undefined
  if (own.background !== undefined) {
    const plate = over(own.background, around.background)
    const text = own.color !== undefined && standsOut(own.color, plate) ? own.color : around.color
    const drawn = inside.inherits ? [text, ...inside.colors] : inside.colors
    if (luminance(plate) <= MAX_PLATE_LUMINANCE && drawn.every(color => standsOut(color, plate))) {
      background = own.background
      under = plate
    } else if (oklch(plate).c >= MIN_CHROMA && standsOut(around.color, BLACK)) {
      // The plate is made dark for the colour around, which any text inside may fall back to
      // where its own goes. Text in a colour of its own is adapted to the new plate in turn, below
      // and inside. Where the colour around is dark, as `<mark>`'s black, no dark plate suits it:
      // the plate goes, and the built-in one, `<mark>`'s yellow, is back under that dark text.
      background = darkerPlate(plate, around.color)
      under = background
    }
  }
  let color: number | undefined
  if (own.color !== undefined) {
    const shown = over(own.color, under)
    if (standsOut(own.color, under)) color = own.color
    else if (oklch(shown).c >= MIN_CHROMA) color = lighterText(shown, under)
  }
  return { color, background }
}
