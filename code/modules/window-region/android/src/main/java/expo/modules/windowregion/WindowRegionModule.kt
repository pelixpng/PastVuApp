package expo.modules.windowregion

import android.view.View
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Google Maps draws into a SurfaceView, which makes Android keep a "transparent region" hint for
 * the whole window: the parts not covered by opaque views, where the map below is allowed to show.
 * ViewRootImpl recomputes that hint only during its own layout pass, and React Native never asks
 * for one: ReactViewGroup.requestLayout() is a no-op and Fabric positions views directly. A view
 * that appears over the map (the tablet photo panel) therefore stays marked transparent, and the
 * map bleeds through along its edges until something else relayouts the window, such as a tab
 * switch that hides and shows the SurfaceView.
 */
class WindowRegionModule : Module() {
  private companion object {
    const val ATTRIBUTION_MS = 200L
  }

  override fun definition() = ModuleDefinition {
    Name("WindowRegion")

    // Asks the decor view for a layout pass so ViewRootImpl gathers the transparent region again.
    // Children keep their frames, so nothing moves; only the region and a full redraw follow.
    Function("refresh") {
      val decorView = appContext.currentActivity?.window?.decorView
      decorView?.post { decorView.requestLayout() }
      Unit
    }

    // Google's terms want its logo and copyright in sight. Padding would move them, and the camera
    // with them; these are views of their own inside the map, tagged by Google, and moving them up
    // (and the logo to `right` from the right edge, the copyright to `left` from the left one, where
    // given) leaves the map as it is. True once the logo was there to move.
    AsyncFunction("placeGoogleAttribution") {
      viewTag: Int, logo: Double, copyright: Double, right: Double?, left: Double? ->
      val map = appContext.findView<View>(viewTag) ?: return@AsyncFunction false
      val density = map.resources.displayMetrics.density
      fun px(points: Double) = (points * density).toFloat()
      map.findViewWithTag<View>("GoogleCopyrights")?.run {
        val x = if (left == null) 0f else px(left) - this.left
        animate().translationX(x).translationY(-px(copyright)).setDuration(ATTRIBUTION_MS).start()
      }
      map.findViewWithTag<View>("GoogleWatermark")?.run {
        val x = if (right == null) 0f else map.width - width - px(right) - this.left
        animate().translationX(x).translationY(-px(logo)).setDuration(ATTRIBUTION_MS).start()
        true
      } ?: false
    }.runOnQueue(Queues.MAIN)
  }
}
