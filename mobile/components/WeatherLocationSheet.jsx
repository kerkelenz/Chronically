import { useState } from "react";
import { Text } from "react-native";
import { Sheet, Card, ListGroup, ListRow, Button, InputRow } from "./ui";
import api from "../lib/api";
import { useTheme, textStyle } from "../theme/useTheme";

/**
 * Picks a weather location by name — never from device GPS, so there is no OS
 * permission prompt and nothing to declare on the privacy label.
 *
 * Two steps on purpose: searching returns candidates, choosing one saves it.
 * "Springfield" is five different places and the user has to say which.
 */
export default function WeatherLocationSheet({ visible, current, onClose, onSaved }) {
  const { c, space } = useTheme();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState(null); // null = not searched yet
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const reset = () => {
    setQuery(""); setResults(null); setSearching(false); setSaving(false); setError("");
  };

  const close = () => { reset(); onClose(); };
  const cancel = () => { if (!saving) close(); };

  const label = (p) => [p.name, p.admin1, p.country].filter(Boolean).join(", ");

  const search = async () => {
    if (!query.trim() || searching) return;
    setSearching(true);
    setError("");
    try {
      const res = await api.post("/api/users/weather-location", { query: query.trim() });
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
      const res = await api.post("/api/users/weather-location", {
        latitude: place.latitude, longitude: place.longitude, name: label(place),
      });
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
      await api.delete("/api/users/weather-location");
      onSaved(null);
      close();
    } catch {
      setError("Couldn't remove that location. Please try again.");
      setSaving(false);
    }
  };

  return (
    <Sheet visible={visible} title="Weather" cancelLabel="Done" onCancel={cancel} busy={saving} error={error || undefined}>
      <Text style={[textStyle("secondary"), { color: c.ink2, paddingHorizontal: space[2] }]}>
        Used to look for patterns between the weather and how you feel. Your city only — never your exact location.
      </Text>

      {current ? <ListGroup><ListRow first label="Current" value={current} /></ListGroup> : null}

      <ListGroup>
        <InputRow
          first
          label="City or postal code"
          value={query}
          onChangeText={(v) => { setQuery(v); setError(""); }}
          placeholder="Torrance"
          autoCapitalize="words"
          returnKeyType="search"
          onSubmitEditing={search}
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
        <Card>
          <Text accessibilityLiveRegion="polite" style={[textStyle("secondary"), { color: c.ink3 }]}>
            No places matched that. Try a nearby larger town.
          </Text>
        </Card>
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
        <Button
          kind="destructive"
          label="Remove location"
          accessibilityLabel="Remove weather location"
          disabled={saving}
          onPress={remove}
        />
      ) : null}
    </Sheet>
  );
}
