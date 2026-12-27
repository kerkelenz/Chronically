import { useState } from "react";
import axios from "axios";
import { Sheet, Card, ListGroup, ListRow, Button, InputRow } from "../ui";
import { c, textStyle } from "../theme/applyTheme";
import { space } from "../theme/tokens";

/**
 * Picks a weather location by name — never from browser geolocation, so there
 * is no permission prompt and no precise coordinates.
 *
 * Two steps on purpose: searching returns candidates, choosing one saves it.
 * "Springfield" is five different places and the user has to say which.
 */
export default function WeatherLocationModal({ open, current, token, onClose, onSaved }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState(null); // null = not searched yet
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const base = import.meta.env.VITE_API_URL;
  const headers = { Authorization: `Bearer ${token}` };
  const label = (p) => [p.name, p.admin1, p.country].filter(Boolean).join(", ");

  const close = () => {
    setQuery(""); setResults(null); setSearching(false); setSaving(false); setError("");
    onClose();
  };

  const cancel = () => { if (!saving) close(); };

  const search = async () => {
    if (!query.trim() || searching) return;
    setSearching(true);
    setError("");
    try {
      const res = await axios.post(
        `${base}/api/users/weather-location`, { query: query.trim() }, { headers },
      );
      setResults(res.data.results || []);
    } catch {
      setError("Couldn't search right now. Please try again.");
      setResults(null);
    } finally {
      setSearching(false);
    }
  };

  const choose = async (place) => {
    setSaving(true);
    setError("");
    try {
      const res = await axios.post(
        `${base}/api/users/weather-location`,
        { latitude: place.latitude, longitude: place.longitude, name: label(place) },
        { headers },
      );
      onSaved(res.data.weatherLocation);
      close();
    } catch {
      setError("Couldn't save that location. Please try again.");
      setSaving(false);
    }
  };

  const remove = async () => {
    setSaving(true);
    setError("");
    try {
      await axios.delete(`${base}/api/users/weather-location`, { headers });
      onSaved(null);
      close();
    } catch {
      setError("Couldn't remove that location. Please try again.");
      setSaving(false);
    }
  };

  const text = { ...textStyle("secondary"), margin: 0 };

  return (
    <Sheet visible={open} title="Weather" cancelLabel="Done" onCancel={cancel} busy={saving} error={error || undefined}>
      <p style={{ ...text, color: c("ink2"), paddingInline: space[2] }}>
        Used to look for patterns between the weather and how you feel. Your city only — never your exact location.
      </p>

      {current ? <ListGroup><ListRow first label="Current" value={current} /></ListGroup> : null}

      <ListGroup>
        <InputRow
          first
          label="City or postal code"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setError(""); }}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); search(); } }}
          placeholder="Torrance"
        />
      </ListGroup>
      <Button
        kind="soft"
        fill
        label="Search"
        busy={searching}
        busyLabel="Searching…"
        disabled={!query.trim() || saving}
        onPress={search}
      />

      {results !== null && results.length === 0 && !searching ? (
        <Card><p role="status" style={{ ...text, color: c("ink3") }}>No places matched that. Try a nearby larger town.</p></Card>
      ) : null}
      {results !== null && results.length > 0 ? (
        <ListGroup>
          {results.map((p, i) => (
            <ListRow
              key={`${p.latitude},${p.longitude},${i}`}
              first={i === 0}
              label={label(p)}
              accessibilityLabel={`Use ${label(p)}`}
              disabled={saving}
              onPress={() => choose(p)}
            />
          ))}
        </ListGroup>
      ) : null}

      {current ? (
        // plum, never red — removing a location is reversible and loses no history
        <div>
          <Button
            kind="destructive"
            label="Remove location"
            accessibilityLabel="Remove weather location"
            disabled={saving}
            onPress={remove}
          />
        </div>
      ) : null}
    </Sheet>
  );
}
