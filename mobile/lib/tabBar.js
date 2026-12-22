import { Platform } from "react-native";

/**
 * How much of a tab screen the native bar covers, on top of the bottom inset.
 *
 * iOS draws content under the bar and tells scroll views about it, so 0 there.
 * Android puts the bar below the content but still lays the screen out at full
 * height, which would leave the last 80dp unreachable. 80dp is Material 3's
 * fixed bar height; react-native-screens gives us no way to measure it.
 */
export const TAB_BAR_COVER = Platform.OS === "android" ? 80 : 0;
