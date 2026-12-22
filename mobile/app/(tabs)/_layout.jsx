import { Text } from "react-native";
import { Tabs } from "expo-router";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";

function TabIcon({ name, color, size }) {
  return <Ionicons name={name} size={size} color={color} />;
}

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: "#7C6BAE",
        // The bar is white, not gradient, so the inactive tint is the brand plum
        // (about 5.6:1 on white) rather than a faded lavender (about 1.9:1). The
        // active tab is told apart by more than colour: a bold label, and the
        // filled icon each screen already swaps in.
        tabBarInactiveTintColor: "rgba(90,58,96,0.8)",
        tabBarLabel: ({ focused, color, children }) => (
          <Text style={{ color, fontSize: 11, fontFamily: focused ? "Lato_700Bold" : "Lato_400Regular" }}>
            {children}
          </Text>
        ),
        tabBarStyle: {
          backgroundColor: "rgba(255,255,255,0.92)",
          borderTopWidth: 1,
          borderTopColor: "rgba(124,107,174,0.15)",
          elevation: 0,
        },
        tabBarLabelStyle: {
          fontFamily: "Lato_400Regular",
          fontSize: 11,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarIcon: ({ color, size, focused }) => (
            <TabIcon
              name={focused ? "home" : "home-outline"}
              color={color}
              size={size}
            />
          ),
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
        name="trends"
        options={{
          title: "Trends",
          tabBarIcon: ({ color, size, focused }) => (
            <TabIcon
              name={focused ? "trending-up" : "trending-up-outline"}
              color={color}
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="medications"
        options={{
          title: "Meds",
          tabBarIcon: ({ color, size, focused }) => (
            <TabIcon
              name={focused ? "medical" : "medical-outline"}
              color={color}
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="appointments"
        options={{
          title: "Appts",
          tabBarIcon: ({ color, size, focused }) => (
            <TabIcon
              name={focused ? "calendar" : "calendar-outline"}
              color={color}
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ({ color, size, focused }) => (
            <TabIcon
              name={focused ? "person" : "person-outline"}
              color={color}
              size={size}
            />
          ),
        }}
      />
    </Tabs>
  );
}
