import { Pressable, Text, View, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Card, Button } from "./ui";
import TipAnchor from "./TipAnchor";
import { useTheme, textStyle } from "../theme/useTheme";
import {
  formatApptLongDate, formatApptShortDate, formatApptTime, howSoon, joinParts, weekdayName,
} from "../theme/appointments";

// How one appointment looks on the Visits screen: the next one as a card, any
// other as a row. The web twin is client/src/components/ApptCards.jsx.

/** The soonest appointment. Its details open it; the buttons get ready for it. */
export function NextApptCard({ appt, onOpen, onPrep, onSummary, summaryBusy, summaryDisabled, error }) {
  const { c, radius, space } = useTheme();
  const when = `${weekdayName(appt.date)} at ${formatApptTime(appt.date)}`;
  const soon = howSoon(appt.date);
  return (
    <Card>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[soon, appt.doctorName, appt.specialty, `${formatApptLongDate(appt.date)} at ${formatApptTime(appt.date)}`, appt.location].filter(Boolean).join(", ")}
        onPress={onOpen}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "flex-start", gap: space[6], opacity: pressed ? 0.8 : 1 })}
      >
        {/* the date again, as a picture: the label above says it in words */}
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ minWidth: 58, minHeight: 62, borderRadius: radius.button, backgroundColor: c.accentSoft, alignItems: "center", justifyContent: "center", paddingHorizontal: space[1] }}
        >
          <Text style={[textStyle("overline"), { color: c.accentSoftInk }]}>{weekdayName(appt.date, "short")}</Text>
          <Text style={{ color: c.accentSoftInk, fontSize: 24, lineHeight: 28, fontWeight: "700" }}>{new Date(appt.date).getDate()}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[textStyle("overline"), { color: c.accent }]}>{soon}</Text>
          <Text style={[textStyle("heading"), { color: c.ink }]}>{appt.doctorName}</Text>
          <Text style={[textStyle("secondary"), { color: c.ink2 }]}>{joinParts(appt.specialty, when)}</Text>
          {appt.location ? <Text style={[textStyle("secondary"), { color: c.ink2 }]}>{appt.location}</Text> : null}
        </View>
        <Ionicons name="chevron-forward" size={18} color={c.control} style={{ alignSelf: "center" }} />
      </Pressable>

      {appt.notesBefore ? (
        <View style={{ marginTop: space[6], paddingTop: space[6], borderTopWidth: 1, borderTopColor: c.line, gap: space[1] }}>
          <Text style={[textStyle("caption"), { color: c.ink2, fontWeight: "700" }]}>What you want to bring up</Text>
          <Text style={[textStyle("secondary"), { color: c.ink3 }]}>{appt.notesBefore}</Text>
        </View>
      ) : null}

      <View style={{ flexDirection: "row", gap: space[3], marginTop: space[7] }}>
        <TipAnchor id="appts.prep" style={{ flex: 1 }}>
          <Button
            fill
            label={appt.notesBefore ? "Edit notes" : "Prepare"}
            accessibilityLabel={`${appt.notesBefore ? "Edit notes" : "Prepare"} for ${appt.doctorName}`}
            onPress={onPrep}
          />
        </TipAnchor>
        <View style={{ flex: 1 }}>
          <Button
            kind="soft"
            fill
            label="Visit summary"
            accessibilityLabel={`Visit summary for ${appt.doctorName}`}
            busy={summaryBusy}
            busyLabel="Preparing…"
            disabled={summaryDisabled}
            onPress={onSummary}
          />
        </View>
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={[textStyle("caption"), { color: c.caution, fontWeight: "600", marginTop: space[5] }]}>{error}</Text>
      ) : null}
    </Card>
  );
}

/** One appointment in a list: its date, who it's with, and one line more. */
export function ApptRow({ appt, first, past = false, sublabel, value, onPress }) {
  const { c, size, space } = useTheme();
  const { fontScale } = useWindowDimensions();
  const year = new Date(appt.date).getFullYear();
  const otherYear = year !== new Date().getFullYear();
  const day = [textStyle("caption"), { color: past ? c.ink2 : c.accentSoftInk, fontWeight: "700" }];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[formatApptLongDate(appt.date), appt.doctorName, sublabel, value].filter(Boolean).join(", ")}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row", alignItems: "center", gap: space[5], minHeight: size.rowTwoLine,
        paddingVertical: space[3], paddingHorizontal: space[7], borderTopWidth: first ? 0 : 1, borderTopColor: c.line,
        backgroundColor: pressed ? c.bg : "transparent",
      })}
    >
      {/* one width for every row, growing with the text size, so names line up */}
      <View style={{ width: 52 * Math.max(1, fontScale) }}>
        <Text style={day}>{formatApptShortDate(appt.date)}</Text>
        {otherYear ? <Text style={day}>{year}</Text> : null}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[textStyle("bodyStrong"), { color: c.ink }]}>{appt.doctorName}</Text>
        {sublabel ? <Text numberOfLines={2} style={[textStyle("caption"), { color: c.ink2 }]}>{sublabel}</Text> : null}
      </View>
      {value ? <Text style={[textStyle("secondary"), { color: c.ink2 }]}>{value}</Text> : null}
      <Ionicons name="chevron-forward" size={18} color={c.control} />
    </Pressable>
  );
}
