package expo.modules.statusbarflags

import androidx.core.view.WindowInsetsControllerCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Writes the colour of the status bar icons through a WindowInsetsControllerCompat made for the
 * window. With androidx.core 1.18 that sets only the legacy SYSTEM_UI_FLAG_LIGHT_STATUS_BAR up to
 * Android 14 and only the appearance API from 15, while React Native's StatusBar sets only the
 * appearance API from Android 12 and the legacy flag before. On 12 to 14 the two together are what
 * writes both.
 *
 * The app writes both: on a TECNO phone (HiOS) something touches the appearance API, after which
 * the system ignores the legacy flags, and with only those the icons followed the device's theme
 * instead of the app's. Which of the two a skin honours is not ours to know, so neither is dropped.
 */
class StatusBarFlagsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("StatusBarFlags")

    // "dark-content" asks for dark icons, as over a light screen; anything else for light ones.
    Function("setStyle") { style: String ->
      val activity = appContext.currentActivity ?: return@Function
      activity.runOnUiThread {
        if (activity.isFinishing || activity.isDestroyed) return@runOnUiThread
        val window = activity.window
        WindowInsetsControllerCompat(window, window.decorView).isAppearanceLightStatusBars =
          style == "dark-content"
      }
    }
  }
}
