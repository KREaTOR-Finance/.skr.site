// Reads Android's own sound and touch-feedback settings so SKR.site's cues follow them.
// Local module (this repo), no permissions, no network. Falls back to "allowed" if unavailable.
import { requireOptionalNativeModule } from 'expo-modules-core'

export interface SystemFeedbackState {
  ringer: number // 0 silent, 1 vibrate, 2 normal (AudioManager.RINGER_MODE_*)
  dnd: boolean // Do Not Disturb filter is on
  touchSounds: boolean // Settings > Sound > Touch sounds
  touchHaptics: boolean // Settings > Sound/Vibration > Touch feedback
}

const native = requireOptionalNativeModule<{ state(): SystemFeedbackState }>('SkrFeedback')

export function systemFeedbackState(): SystemFeedbackState {
  try {
    if (native) return native.state()
  } catch {
    // fall through
  }
  return { ringer: 2, dnd: false, touchSounds: true, touchHaptics: true }
}
