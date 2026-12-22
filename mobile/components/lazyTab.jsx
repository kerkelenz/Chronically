import { useCallback, useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import { TAB_BAR_COVER } from "../lib/tabBar";
import ScreenBackground from "./ScreenBackground";

/**
 * Holds a tab back until it is first visited, then leaves it mounted. Native
 * tabs mount every tab at launch; without this, opening the app would fetch
 * all five screens' data at once.
 *
 * It also ends the screen where Android's bar begins (see lib/tabBar.js).
 */
export default function lazyTab(Screen) {
  function LazyTab(props) {
    const [visited, setVisited] = useState(false);
    useFocusEffect(useCallback(() => { setVisited(true); }, []));
    const { bottom } = useSafeAreaInsets();
    return (
      <View style={{ flex: 1, marginBottom: TAB_BAR_COVER ? TAB_BAR_COVER + bottom : 0 }}>
        {visited ? <Screen {...props} /> : <ScreenBackground edges={["top", "left", "right"]} />}
      </View>
    );
  }
  LazyTab.displayName = `lazyTab(${Screen.name})`;
  return LazyTab;
}
