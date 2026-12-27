import { useEffect, useState } from "react";
import axios from "axios";
import { Sheet, ListGroup, ListRow, Button } from "../ui";
import { c, textStyle } from "../theme/applyTheme";
import { describeChange, describeChangeDate } from "../utils/medicationHelpers";

const API = import.meta.env.VITE_API_URL;

/**
 * What this medication's dosage and schedule used to be, newest first.
 *
 * Every medication has at least an "Added" entry — for one that predates the
 * feature the server derives it from `createdAt` and carries no field values,
 * because it genuinely does not know what they were. So there is no empty
 * state to write.
 *
 * The mobile twin is mobile/components/MedHistorySheet.jsx.
 */
export default function MedHistoryModal({ open, med, token, onClose }) {
  const [entries, setEntries] = useState(null);
  const [error, setError] = useState("");

  const load = async () => {
    setError("");
    setEntries(null);
    try {
      const res = await axios.get(`${API}/api/medications/${med.id}/history`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setEntries(res.data.entries || []);
    } catch {
      setError("Couldn't load history. Try again.");
    }
  };

  useEffect(() => {
    if (open && med) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, med?.id]);

  return (
    <Sheet visible={open} title="History" cancelLabel="Close" onCancel={onClose} error={error}>
      {error ? (
        <Button kind="soft" label="Try again" onPress={load} />
      ) : entries === null ? (
        <p role="status" style={{ ...textStyle("secondary"), color: c("ink2"), margin: 0 }}>Loading history…</p>
      ) : (
        <ListGroup label={med?.name}>
          {entries.map((entry, i) => (
            <ListRow
              key={entry.id ?? `derived-${i}`}
              first={i === 0}
              label={describeChange(entry).join(", ")}
              sublabel={describeChangeDate(entry.changedAt)}
            />
          ))}
        </ListGroup>
      )}
    </Sheet>
  );
}
