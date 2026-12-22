import { NativeTabs, Icon, Label, VectorIcon } from "expo-router/unstable-native-tabs";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";

/**
 * The phone's own tab bar: UITabBar on iOS (Liquid Glass from iOS 26), Material
 * on Android. `unstable` is Expo's word for an API that may change between SDKs,
 * so check this file first when upgrading.
 *
 * Five tabs is a hard limit. Android throws on a sixth and iOS folds it into a
 * "More" list, so Profile lives behind the avatar on Home (app/profile.jsx).
 *
 * Native tabs mount every screen at launch. Each one is wrapped in lazyTab so
 * it still waits for its first visit before it fetches or shows a tip.
 */
const TABS = [
  { name: "index", label: "Home", family: Ionicons, icon: "home-outline", selected: "home" },
  { name: "spoons", label: "Spoons", family: MaterialCommunityIcons, icon: "silverware-spoon", selected: "silverware-spoon" },
  { name: "trends", label: "Trends", family: Ionicons, icon: "trending-up-outline", selected: "trending-up" },
  { name: "medications", label: "Meds", family: Ionicons, icon: "medical-outline", selected: "medical" },
  { name: "appointments", label: "Appts", family: Ionicons, icon: "calendar-outline", selected: "calendar" },
];

const ACTIVE = "#7C6BAE";
// plum on the white bar is about 5.6:1; a faded lavender was about 1.9:1
const INACTIVE = "rgba(90,58,96,0.8)";

export default function TabLayout() {
  return (
    <NativeTabs
      tintColor={ACTIVE}
      iconColor={INACTIVE}
      labelStyle={{ color: INACTIVE, fontFamily: "Lato_400Regular", fontSize: 11 }}
      backgroundColor="rgba(255,255,255,0.92)"
      // the bar keeps its fill at the end of a scroll, where the gradient is palest
      disableTransparentOnScrollEdge
      // Android: a pill behind the active icon, so it isn't told apart by colour alone
      indicatorColor="rgba(124,107,174,0.18)"
      labelVisibilityMode="labeled"
    >
      {TABS.map((t) => (
        <NativeTabs.Trigger key={t.name} name={t.name}>
          <Icon
            src={{
              default: <VectorIcon family={t.family} name={t.icon} />,
              selected: <VectorIcon family={t.family} name={t.selected} />,
            }}
          />
          <Label>{t.label}</Label>
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
