// Two small taps, and only two: one when a choice registers, one when something
// has actually been saved. Never on an error, and nothing that reads as a
// reward. A person logging their worst day gets the same quiet tick as anyone
// else. Android goes through the system's own haptics so its touch-feedback
// setting is respected; iOS does that by itself.
import { Platform } from "react-native";
import * as Haptics from "expo-haptics";

// a phone with no haptic motor rejects these; it's a nicety, so let it
const quietly = (run) => {
  try {
    run()?.catch?.(() => {});
  } catch {
    // no native module here
  }
};

/** A choice registered: a level, a symptom. */
export function tapChoice() {
  quietly(() => (Platform.OS === "android"
    ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Clock_Tick)
    : Haptics.selectionAsync()));
}

/** Something is saved: a dose, a check-in. Call it after the server says yes. */
export function tapSaved() {
  quietly(() => (Platform.OS === "android"
    ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Confirm)
    : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)));
}
