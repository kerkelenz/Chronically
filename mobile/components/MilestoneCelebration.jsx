import { useEffect, useState } from "react";
import { AccessibilityInfo, Modal, ScrollView, Text, View, useWindowDimensions } from "react-native";
import ConfettiCannon from "react-native-confetti-cannon";
import { MILESTONE_COPY, MILESTONE_META } from "../lib/milestones";
import { useTheme, textStyle } from "../theme/useTheme";
import Badge from "./Badge";
import { Button } from "./ui";

/** A milestone reached: its badge, its name, a line, and confetti unless motion is reduced. */
export default function MilestoneCelebration({ milestone, onDismiss }) {
  const { width } = useWindowDimensions();
  const { c, m, radius, space } = useTheme();
  const [confetti, setConfetti] = useState(false); // waits for the reduce-motion answer

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then((reduced) => { if (active) setConfetti(!reduced); }).catch(() => {});
    return () => { active = false; };
  }, []);

  return (
    <Modal transparent animationType="fade" visible statusBarTranslucent onRequestClose={onDismiss}>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: space[7], backgroundColor: c.scrim }}>
        {confetti ? (
          <ConfettiCannon
            count={150}
            origin={{ x: width / 2, y: -20 }}
            autoStart
            fadeOut
            explosionSpeed={350}
            fallSpeed={2800}
            colors={[c.accent, c.accentSoft, m.pain, m.energy, m.anxiety, m.appetite]}
          />
        ) : null}
        <View
          accessibilityViewIsModal
          style={{ width: "100%", maxWidth: 360, maxHeight: "88%", backgroundColor: c.card, borderRadius: radius.card, overflow: "hidden" }}
        >
          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ alignItems: "center", gap: space[6], padding: space[9] }}>
            <Badge days={milestone} earned size={128} />
            <Text accessibilityRole="header" style={[textStyle("title"), { color: c.ink, textAlign: "center" }]}>
              {MILESTONE_META[milestone].name}
            </Text>
            <Text style={[textStyle("body"), { color: c.ink3, textAlign: "center" }]}>{MILESTONE_COPY[milestone]}</Text>
            <Button fill label="Thank you" onPress={onDismiss} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
