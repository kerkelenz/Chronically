import { useState } from "react";
import { View, Text } from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { ConfirmDialog } from "./ui";
import { registerForPushNotifications } from "../lib/pushNotifications";
import { setPushDeclined } from "../lib/storage";
import { track } from "../lib/analytics";
import { useTheme, textStyle } from "../theme/useTheme";

const REASONS = [
  {
    Icon: Ionicons,
    icon: "medical",
    name: "Medication reminders",
    desc: "A nudge at each dose time, only until you've logged it.",
  },
  {
    Icon: MaterialCommunityIcons,
    icon: "bandage",
    name: "Patch removal",
    desc: "A reminder to take it off, timed from when you put it on.",
  },
  {
    Icon: Ionicons,
    icon: "checkmark-circle-outline",
    name: "A gentle check-in nudge",
    desc: "One quiet reminder in the evening. Never a streak, never a scolding.",
  },
];

/**
 * Asked once, before the OS prompt, so the system dialog arrives with context —
 * and so declining here costs nothing permanent (iOS only ever shows its own
 * prompt once, and a cold "Don't Allow" can't be undone inside the app).
 */
export default function NotificationPrimer({ onDone }) {
  const { c, space } = useTheme();
  const [busy, setBusy] = useState(false);

  const enable = async () => {
    setBusy(true);
    const result = await registerForPushNotifications({ promptIfNeeded: true });
    track("notifications_prompt_answered", { result });
    // Whatever the OS said, don't ask again on our own — Profile has the toggle
    await setPushDeclined(true);
    setBusy(false);
    onDone();
  };

  const notNow = async () => {
    await setPushDeclined(true);
    track("notifications_prompt_answered", { result: "not_now" });
    onDone();
  };

  return (
    <ConfirmDialog
      visible
      scrimCancels={false}
      title="Want a nudge?"
      message="Chronically can remind you about medications and check-ins. Everything below stays off until you say otherwise, and you can change it any time in Profile."
      confirmLabel="Enable reminders"
      cancelLabel="Not now"
      busy={busy}
      onConfirm={enable}
      onCancel={notNow}
    >
      <View style={{ gap: space[6] }}>
        {REASONS.map(({ Icon, icon, name, desc }) => (
          <View key={name} style={{ flexDirection: "row", alignItems: "center", gap: space[5] }}>
            <View style={{ width: 30, alignItems: "center" }}>
              <Icon name={icon} size={22} color={c.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[textStyle("bodyStrong"), { color: c.ink }]}>{name}</Text>
              <Text style={[textStyle("caption"), { color: c.ink2 }]}>{desc}</Text>
            </View>
          </View>
        ))}
      </View>
    </ConfirmDialog>
  );
}
