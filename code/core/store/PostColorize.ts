import ColorizeStore from './Colorize.store'
import { Store } from './Store'

/**
 * The colour version of the photo in one post view (the narrow window's photo screen; the wide
 * window's map, collection, news and profile panes): whether the palette shows, what the photo
 * shows, and the colour version stacked above the original. A thin view over ColorizeStore, so
 * colour switched on in one view shows in every other place the photo appears.
 *
 * Its subscribers hear ColorizeStore's changes too (see Store.follow). What `cid`, `original` and
 * `file` return belongs to the owner, which calls `photoChanged()` when the photo or its post
 * changes. A change of photo quality is not told: every getter reads `original()` afresh, and the
 * owner hears that setting itself (PhotoPostModel follows ApiStore).
 */
export class PostColorize extends Store {
  /** The photo whose colour version is shown above its original; see `isComparingOriginal`. */
  comparingCid: string | null = null

  constructor(
    private readonly cid: () => string | null,
    /** The photo as PastVu serves it, which colouring always starts from. */
    private readonly original: () => string,
    private readonly file: () => string | undefined,
  ) {
    super()
    // The getters below read the shared store.
    this.follow(ColorizeStore)
    // The photo open from the start is checked at once.
    this.checkMonochrome()
  }

  /** Every photo opened gets its black-and-white check, from the small thumbnail. */
  private checkMonochrome() {
    const photo = this.cid()
    const name = this.file()
    if (photo && name) ColorizeStore.checkMonochrome(photo, `https://img.pastvu.com/h/${name}`)
  }

  /**
   * The owner calls it after changing what `cid`, `original` or `file` return: another photo
   * opened or the post closed (its post cleared with it), its post loaded. Not for another photo
   * quality (see the class doc).
   */
  photoChanged = () => {
    this.checkMonochrome()
    this.emit()
  }

  get canColorize() {
    return ColorizeStore.canColorize(this.cid())
  }

  get isColorized() {
    return ColorizeStore.isColorized(this.cid())
  }

  get isColorizing() {
    return ColorizeStore.isColorizing(this.cid())
  }

  /**
   * What the photo shows: the colour version while it is switched on, with the "AI" mark while that
   * is on in settings, the original otherwise. Full screen and then-and-now take it too.
   */
  get displayLink() {
    return ColorizeStore.displayUriFor(this.cid(), this.original())
  }

  /** The colour version's file as shown, which saving takes instead of downloading from PastVu. */
  get localFile() {
    return this.isColorized ? this.displayLink : undefined
  }

  /** Ends by itself when another photo opens or the colour is switched off. */
  get isComparingOriginal() {
    return this.comparingCid !== null && this.comparingCid === this.cid() && this.isColorized
  }

  toggle = () => {
    const cid = this.cid()
    if (cid) ColorizeStore.toggle(cid, this.original())
  }

  toggleCompareOriginal = () => {
    this.comparingCid = this.isComparingOriginal ? null : this.cid()
    this.emit()
  }
}
