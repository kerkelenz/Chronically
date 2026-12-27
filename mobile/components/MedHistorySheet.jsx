import { useEffect, useState } from "react";
import { View, ActivityIndicator } from "react-native";
import { Sheet, ListGroup, ListRow, Button, Card } from "./ui";
import { useTheme } from "../theme/useTheme";
import { describeChange, describeChangeDate } from "../theme/medications";
import api from "../lib/api";

/**
 * What this medication's dosage and schedule used to be, newest first.
 *
 * Every medication has at least an "Added" entry — for one that predates the
 * feature the server derives it from `createdAt` and carries no field values,
 * because it genuinely does not know what they were. So there is no empty
 * state to write.
 *
 * The web twin is client/src/components/MedHistoryModal.jsx.
 */
export default function MedHistorySheet({ visible, med, onClose }) {
  const { c, space } = useTheme();
  const [entries, setEntries] = useState(null);
  const [error, setError] = useState("");

  const load = async () => {
    setError("");
    setEntries(null);
    try {
      const res = await api.get(`/api/medications/${med.id}/history`);
      setEntries(res.data.entries || []);
    } catch {
      setError("Couldn't load history. Try again.");
    }
  };

  useEffect(() => {
    if (visible && med) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, med?.id]);

  return (
    <Sheet visible={visible} title="History" cancelLabel="Close" onCancel={onClose} error={error || undefined}>
      {error ? (
        <View style={{ alignItems: "flex-start" }}>
          <Button kind="soft" label="Try again" onPress={load} />
        </View>
      ) : entries === null ? (
        <Card>
          <View style={{ alignItems: "center", paddingVertical: space[3] }}>
            <ActivityIndicator color={c.accent} />
          </View>
        </Card>
      ) : (
        <ListGroup label={med?.name}>
          {entries.map((entry, i) => {
            const lines = describeChange(entry);
            const when = describeChangeDate(entry.changedAt);
            return (
              <ListRow
                key={entry.id ?? `derived-${i}`}
                first={i === 0}
                label={lines.join(" · ")}
                sublabel={when}
                accessibilityLabel={`${when}: ${lines.join(", ")}`}
              />
            );
          })}
        </ListGroup>
      )}
    </Sheet>
  );
}
