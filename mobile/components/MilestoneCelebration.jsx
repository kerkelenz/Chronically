import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  useWindowDimensions,
} from "react-native";
import ConfettiCannon from "react-native-confetti-cannon";
import { MILESTONE_COPY, MILESTONE_META } from "../lib/milestones";
import Badge from "./Badge";
import ChronicleMark from "./ChronicleMark";
import { useRegisterOverlay } from "../lib/overlayStack";

const CONFETTI_COLORS = ["#7C6BAE", "#9B8EC4", "#C4A8C0", "#C4A882", "#A9D8B4", "#FFFFFF"];

export default function MilestoneCelebration({ milestone, onDismiss }) {
  useRegisterOverlay(true); // shortcuts wait behind it
  const { width } = useWindowDimensions();
  return (
    <Modal transparent animationType="fade" visible statusBarTranslucent onRequestClose={onDismiss}>
      <View style={styles.scrim}>
        <ConfettiCannon
          count={150}
          origin={{ x: width / 2, y: -20 }}
          autoStart
          fadeOut
          explosionSpeed={350}
          fallSpeed={2800}
          colors={CONFETTI_COLORS}
        />
        <View style={styles.card}>
          <Badge days={milestone} earned size={128} />
          <Text style={styles.name}>{MILESTONE_META[milestone].name}</Text>
          {/* Chronicle sits beside the copy so it reads as him saying it. The
              badge above stays the hero — he is small and off to the side. */}
          <View style={styles.copyRow}>
            <ChronicleMark size={32} />
            <Text style={styles.copy}>{MILESTONE_COPY[milestone]}</Text>
          </View>
          <TouchableOpacity style={styles.btn} onPress={onDismiss} activeOpacity={0.85}>
            <Text style={styles.btnText}>Thank you</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.45)",
    paddingHorizontal: 16,
  },
  card: {
    width: "100%",
    maxWidth: 360,
    paddingVertical: 32,
    paddingHorizontal: 28,
    borderRadius: 28,
    alignItems: "center",
    backgroundColor: "rgba(120,105,160,0.92)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.35)",
  },
  name: { fontFamily: "PlayfairDisplay_500Medium", fontSize: 22, color: "white", marginTop: 14, textAlign: "center" },
  copyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 16,
    alignSelf: "stretch",
  },
  copy: {
    // flex so a long line wraps rather than squeezing Chronicle
    flex: 1,
    fontFamily: "PlayfairDisplay_500Medium",
    fontSize: 18,
    color: "white",
    textAlign: "left",
    lineHeight: 24,
  },
  btn: { marginTop: 22, paddingHorizontal: 32, paddingVertical: 13, borderRadius: 999, backgroundColor: "white" },
  btnText: { fontFamily: "Lato_700Bold", fontSize: 14, color: "#7C6BAE" },
});
