import { Text } from "react-native";
import { Tabs } from "expo-router";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useTheme, textStyle } from "../../theme/useTheme";

// Five tabs (docs/DESIGN.md, TabBar). Icons stay outline in both states: the
// active tab is told apart by the accent colour and a bolder label. Profile is
// still a route here, so the bar stays visible on it, but it has no tab: it
// opens from the initials button on Today. "Visits" is the tab label only;
// everywhere else the word stays "appointment".
export default function TabLayout() {
  const { c } = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.accent,
        tabBarInactiveTintColor: c.ink2,
        tabBarLabel: ({ focused, color, children }) => (
          <Text style={[textStyle("tab", { active: focused }), { color }]}>{children}</Text>
        ),
        tabBarStyle: {
          backgroundColor: c.card,
          borderTopWidth: 1,
          borderTopColor: c.line,
          elevation: 0,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Today",
          tabBarIcon: ({ color, size }) => <Ionicons name="home-outline" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="trends"
        options={{
          title: "Trends",
          tabBarIcon: ({ color, size }) => <Ionicons name="trending-up-outline" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="medications"
        options={{
          title: "Meds",
          tabBarIcon: ({ color, size }) => <Ionicons name="medical-outline" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="spoons"
        options={{
          title: "Spoons",
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="silverware-spoon" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="appointments"
        options={{
          title: "Visits",
          tabBarIcon: ({ color, size }) => <Ionicons name="calendar-outline" size={size} color={color} />,
        }}
      />
      <Tabs.Screen name="profile" options={{ title: "Profile", href: null }} />
    </Tabs>
  );
}
