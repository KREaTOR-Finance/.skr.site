package site.skr.feedback

import android.app.NotificationManager
import android.content.Context
import android.media.AudioManager
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Read-only: ringer mode, Do Not Disturb and the system touch sound / touch haptic switches.
// None of these reads needs a permission.
class SkrFeedbackModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SkrFeedback")

    Function("state") {
      val ctx = appContext.reactContext
      if (ctx == null) {
        mapOf("ringer" to 2, "dnd" to false, "touchSounds" to true, "touchHaptics" to true)
      } else {
        val am = ctx.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        val filter = nm?.currentInterruptionFilter ?: NotificationManager.INTERRUPTION_FILTER_ALL
        val dnd = filter != NotificationManager.INTERRUPTION_FILTER_ALL && filter != NotificationManager.INTERRUPTION_FILTER_UNKNOWN
        mapOf(
          "ringer" to (am?.ringerMode ?: AudioManager.RINGER_MODE_NORMAL),
          "dnd" to dnd,
          "touchSounds" to (Settings.System.getInt(ctx.contentResolver, Settings.System.SOUND_EFFECTS_ENABLED, 1) == 1),
          "touchHaptics" to (Settings.System.getInt(ctx.contentResolver, Settings.System.HAPTIC_FEEDBACK_ENABLED, 1) == 1)
        )
      }
    }
  }
}
