import { View, Text, Image } from "react-native";
import { useTheme } from "../theme/useTheme";

/** The user's photo, or their initials on accentSoft. The web twin is client/src/ui/UserAvatar.jsx. */
export default function Avatar({ user, size = 40 }) {
  const { c } = useTheme();
  const box = { width: size, height: size, borderRadius: size / 2 };
  if (user?.avatar) return <Image source={{ uri: user.avatar }} style={box} />;
  return (
    <View style={[box, { backgroundColor: c.accentSoft, alignItems: "center", justifyContent: "center" }]}>
      <Text style={{ color: c.accentSoftInk, fontWeight: "700", fontSize: Math.round(size * 0.36) }}>
        {user?.username?.slice(0, 2).toUpperCase() || "?"}
      </Text>
    </View>
  );
}
