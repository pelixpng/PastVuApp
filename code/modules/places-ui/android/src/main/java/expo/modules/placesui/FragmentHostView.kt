package expo.modules.placesui

import android.content.Context
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import androidx.fragment.app.Fragment
import androidx.fragment.app.FragmentActivity
import androidx.fragment.app.FragmentManager
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import kotlin.math.ceil

/**
 * A view holding one of Google's fragments (Places UI Kit comes only as fragments). The fragment
 * goes into the fragment the view is inside of (the screen's, from react-native-screens), else
 * into the activity's; it is added only while the view is in the window, where its container can
 * be found. Laid out by Android, as React Native does not lay out the fragment's views.
 */
abstract class FragmentHostView(
  context: Context,
  appContext: AppContext,
  containerId: Int,
  private val naturalHeight: Boolean,
) : ExpoView(context, appContext) {

  override val shouldUseAndroidLayout = true

  internal val onContentSize by EventDispatcher()

  /**
   * Where the fragment's view goes, by an ID the fragment manager looks up: a resource ID, one per
   * kind of view, as only one of each is shown at a time. With `naturalHeight` the fragment is laid
   * out at the height it needs whatever the view's: Google's card squeezes its last lines into each
   * other when held to a height (even one it fits), and JavaScript sizes the view by it anyway. The
   * list stays held to the view, to scroll inside it.
   */
  private val container =
    object : FrameLayout(context) {
      override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        if (!naturalHeight) return super.onMeasure(widthMeasureSpec, heightMeasureSpec)
        super.onMeasure(widthMeasureSpec, MeasureSpec.makeMeasureSpec(0, MeasureSpec.UNSPECIFIED))
        setMeasuredDimension(
          MeasureSpec.getSize(widthMeasureSpec),
          MeasureSpec.getSize(heightMeasureSpec),
        )
      }
    }.also { it.id = containerId }
  private var manager: FragmentManager? = null
  protected var fragment: Fragment? = null
    private set
  private var reportedHeight = -1

  init {
    addView(container, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
  }

  private fun findManager(): FragmentManager? =
    try {
      FragmentManager.findFragment<Fragment>(this).childFragmentManager
    } catch (_: IllegalStateException) {
      (appContext.currentActivity as? FragmentActivity)?.supportFragmentManager
    }

  /** Shows a new fragment in place of the one there; false while the view is out of the window. */
  protected fun showFragment(make: () -> Fragment): Boolean {
    if (!isAttachedToWindow) return false
    val manager = findManager() ?: return false
    removeFragment()
    val fragment = make()
    manager.beginTransaction().replace(container.id, fragment).commitNowAllowingStateLoss()
    this.manager = manager
    this.fragment = fragment
    reportedHeight = -1
    return true
  }

  /** Takes the fragment away, as the view goes or before another takes its place. */
  fun removeFragment() {
    val fragment = fragment ?: return
    this.fragment = null
    val manager = manager ?: return
    if (manager.isDestroyed) return
    try {
      manager.beginTransaction().remove(fragment).commitNowAllowingStateLoss()
    } catch (_: IllegalStateException) {
      // In the middle of the screen's own transaction: removed with it after all.
      manager.beginTransaction().remove(fragment).commitAllowingStateLoss()
    }
  }

  /**
   * Where the app's language is, which may differ from the system's: on Android 9 to 12 only the
   * activity has it.
   */
  protected val languageContext: Context
    get() = appContext.currentActivity ?: context

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    // Not while the window is attaching views, which may be in the screen's fragment transaction.
    post { if (isAttachedToWindow) onAttachedAndSettled() }
  }

  /** Shows what was asked for before the view was in the window. */
  protected abstract fun onAttachedAndSettled()

  /**
   * The height the fragment's content needs at the view's width, in dp, for JavaScript to size the
   * view by; the list scrolls inside a view shorter than that. Sent only when it changed, so that
   * the layout it brings about ends here.
   */
  private fun reportContentHeight() {
    val root = fragment?.view ?: return
    if (width <= 0) return
    root.measure(
      MeasureSpec.makeMeasureSpec(width, MeasureSpec.EXACTLY),
      MeasureSpec.makeMeasureSpec(0, MeasureSpec.UNSPECIFIED),
    )
    val height = root.measuredHeight
    // Measured and laid out again as the container lays it out: measuring it unbounded left the
    // list's layout manager sized for any height (rows not recycled, the list scrolling past its
    // end), and a plain measure at the same size would come from the measure cache without reaching
    // it. The card stays unbounded, as held to any height it squeezes its lines.
    forceLayoutTree(root)
    root.measure(
      MeasureSpec.makeMeasureSpec(root.width, MeasureSpec.EXACTLY),
      if (naturalHeight) {
        MeasureSpec.makeMeasureSpec(0, MeasureSpec.UNSPECIFIED)
      } else {
        MeasureSpec.makeMeasureSpec(root.height, MeasureSpec.EXACTLY)
      },
    )
    root.layout(root.left, root.top, root.right, root.top + root.measuredHeight)
    if (height <= 0 || height == reportedHeight) return
    reportedHeight = height
    onContentSize(mapOf("height" to ceil(height / resources.displayMetrics.density.toDouble())))
  }

  private fun forceLayoutTree(view: View) {
    view.forceLayout()
    if (view is ViewGroup) for (i in 0 until view.childCount) forceLayoutTree(view.getChildAt(i))
  }

  private var heightPending = false

  /** Measured once the views settle: once per frame at most. */
  protected fun scheduleContentHeight() {
    if (heightPending) return
    heightPending = true
    post {
      heightPending = false
      reportContentHeight()
    }
  }

  // Every time the fragment's views lay out again (a list loaded, a card's rating in, a new width).
  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
    super.onLayout(changed, l, t, r, b)
    scheduleContentHeight()
  }
}
