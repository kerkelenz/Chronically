import { useEffect, useRef, useState } from "react";
import { refreshTips } from "../lib/tipsStore";
import {
  Modal, View, Text, ScrollView, AccessibilityInfo, findNodeHandle,
} from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { Button, ListGroup, ListRow, OptionList } from "./ui";
import { TRACKING_OPTIONS } from "./TrackingFocusSheet";
import { useAuth } from "../context/AuthContext";
import api from "../lib/api";
import { track } from "../lib/analytics";
import { WELCOME_STEPS, WELCOME_FEATURES, WELCOME_PRIVACY, welcomeStepLabel } from "../theme/tips";
import { useTheme, textStyle } from "../theme/useTheme";

const ICONS = {
  checkin: [Ionicons, "checkmark-circle-outline"],
  spoons: [MaterialCommunityIcons, "silverware-spoon"],
  medications: [Ionicons, "medical"],
  appointments: [Ionicons, "calendar"],
  trends: [Ionicons, "trending-up"],
};

/**
 * The welcome: three short steps, skippable at any point. The first
 * close enrols a new account in tips (PUT /welcome); `replay` (from Profile)
 * just shows the steps again and changes nothing else. Web twin:
 * client/src/components/WelcomeModal.jsx — the copy is shared via theme/tips.js.
 */
export default function WelcomeModal({ onClose, onTrackingChange, replay = false }) {
  const { user, updateUser } = useAuth();
  const { c, radius, size, space } = useTheme();
  const [step, setStep] = useState(0);
  // Preselected, and left alone if they skip — nobody is made to answer this
  // to get into the app.
  const [mode, setMode] = useState(() => (replay && user?.trackingMode) || "both");
  const titleRef = useRef(null);
  const closing = useRef(false);

  const current = WELCOME_STEPS[step];
  const last = step === WELCOME_STEPS.length - 1;

  const chooseMode = async (value) => {
    setMode(value);
    try {
      await api.put("/api/users/tracking-mode", { trackingMode: value });
      updateUser({ ...user, trackingMode: value });
      onTrackingChange?.(value);
    } catch {
      // non-fatal — "both" is the default and the Profile row is the other route
    }
  };

  const dismiss = async (skipped) => {
    if (closing.current) return;
    closing.current = true;
    if (!replay) {
      try {
        await api.put("/api/users/welcome");
      } catch {
        // non-fatal — still dismiss locally
      }
      // closing the welcome is what enrols a new account in tips
      refreshTips();
      track("welcome_completed", { step: current.id, skipped });
      updateUser({ ...user, hasSeenWelcome: true });
    }
    onClose();
  };

  // screen readers start each step at its title
  useEffect(() => {
    const node = titleRef.current && findNodeHandle(titleRef.current);
    if (node) AccessibilityInfo.setAccessibilityFocus?.(node);
  }, [step]);

  // Android back steps back, and skips from the first step
  const onBack = () => (step > 0 ? setStep((s) => s - 1) : dismiss(true));

  const icon = (key) => {
    const [Icon, name] = ICONS[key];
    return <Icon name={name} size={22} color={c.accent} />;
  };

  return (
    <Modal transparent animationType="fade" visible statusBarTranslucent onRequestClose={onBack}>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: space[7], backgroundColor: c.scrim }}>
        <View
          accessibilityViewIsModal
          style={{
            width: "100%", maxWidth: 420, maxHeight: "88%", overflow: "hidden", backgroundColor: c.bg, borderRadius: radius.sheet,
            paddingTop: space[3], paddingBottom: space[7],
          }}
        >
          {/* where you are and a way out, on every step but the last */}
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: size.touch, paddingLeft: space[7] }}>
            <Text style={[textStyle("caption"), { color: c.ink2 }]}>{welcomeStepLabel(step)}</Text>
            {!last ? <Button kind="text" label={replay ? "Close" : "Skip"} onPress={() => dismiss(true)} /> : null}
          </View>

          <ScrollView
            key={current.id}
            style={{ flexGrow: 0, flexShrink: 1 }}
            contentContainerStyle={{ gap: space.gap, paddingHorizontal: space[7], paddingVertical: space[3] }}
          >
            <View style={{ gap: space[3] }}>
              <Text ref={titleRef} accessibilityRole="header" style={[textStyle("title"), { color: c.ink, textAlign: "center" }]}>
                {current.title}
              </Text>
              <Text style={[textStyle("body"), { color: c.ink3, textAlign: "center" }]}>{current.body}</Text>
            </View>

            {current.id === "hello" ? (
              <ListGroup>
                {WELCOME_FEATURES.map((f, i) => (
                  <ListRow key={f.key} first={i === 0} leading={icon(f.key)} label={f.name} sublabel={f.desc} />
                ))}
              </ListGroup>
            ) : null}

            {current.id === "focus" ? (
              <OptionList
                label={current.title}
                options={TRACKING_OPTIONS.map((o) => ({ value: o.value, label: o.label, sublabel: o.hint }))}
                value={mode}
                onChange={chooseMode}
              />
            ) : null}

            {current.id === "pace" ? (
              <>
                <Text style={[textStyle("secondary"), { color: c.ink2, textAlign: "center" }]}>{current.note}</Text>
                <Text style={[textStyle("footnote"), { color: c.ink2, textAlign: "center" }]}>{WELCOME_PRIVACY}</Text>
              </>
            ) : null}
          </ScrollView>

          <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: space[7], paddingTop: space[5] }}>
            {step > 0 ? <Button kind="text" label="Back" onPress={() => setStep((s) => s - 1)} /> : null}
            <View style={{ flex: 1 }}>
              <Button
                fill
                label={last ? (replay ? "Done" : "Get started") : "Next"}
                onPress={() => (last ? dismiss(false) : setStep((s) => s + 1))}
              />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}
