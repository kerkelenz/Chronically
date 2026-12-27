import { useCallback, useRef, useState } from "react";
import { Alert } from "react-native";
import { useFocusEffect } from "expo-router";
import * as Sharing from "expo-sharing";
import { prepareDoctorReport } from "./exportReport";
import { loadReportPrefs, prefsToOptions } from "./reportPrefs";
import { track } from "./analytics";
import { openOverlay, openSystemOverlay } from "./overlayStack";
import { localToday } from "../theme/flareHelpers";

// The doctor-report export, in one place: the busy flag, the quiet failure
// line, the remembered choice and the Customize sheet. Appointments and Trends
// both use it, so the report behaves the same wherever it is started.
//
// `exportWith(options, fileName)` returns a promise that settles when the
// export is done, so a caller with extra state (Appointments' per-visit
// summary) can clear it afterwards. With no options it exports the remembered
// choice. `report_exported` is tracked once, below, after generation.
export function useDoctorReport({ username }) {
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(null);
  // the remembered report choice, and the Customize sheet (remounted per open)
  const [reportPrefs, setReportPrefs] = useState(null);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [customizeKey, setCustomizeKey] = useState(0);
  // a second tap while one is in flight must not start a second export
  const busy = useRef(false);

  // refreshed on every focus, so a choice made on the other screen shows here
  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadReportPrefs().then((p) => { if (active) setReportPrefs(p); });
      return () => { active = false; };
    }, []),
  );

  const exportWith = useCallback(
    async (options, fileName) => {
      if (busy.current) return;
      busy.current = true;
      setExporting(true);
      setExportError(null);
      // the share sheet can come up on whichever screen is open by then, so no
      // first-visit tip starts from here until it has gone
      const prepared = openOverlay();
      try {
        const opts = options ?? prefsToOptions(await loadReportPrefs(), localToday());
        // fetch → compute → build → print, in lib/exportReport.js
        const { shareUri } = await prepareDoctorReport({ username, options: opts, fileName });

        // The PDF now exists — generation is done. Stop the spinner and count the
        // export here, BEFORE presenting the sheet: on iOS `shareAsync` never
        // resolves when the sheet is dismissed without picking an activity, so
        // anything awaited after it can hang forever. The spinner means
        // "generating", not "sharing", so it must not depend on the sheet.
        setExporting(false);
        busy.current = false;
        track("report_exported");

        if (await Sharing.isAvailableAsync()) {
          const shared = openSystemOverlay();
          prepared();
          try {
            await Sharing.shareAsync(shareUri, {
              mimeType: "application/pdf",
              dialogTitle: "Doctor report",
              UTI: "com.adobe.pdf",
            });
          } catch (shareErr) {
            // a genuine share failure (not a user cancel) — surface it quietly
            console.error("Share failed:", shareErr);
            setExportError("Could not open the share sheet. Please try again.");
          } finally {
            shared();
          }
        } else {
          const read = openSystemOverlay();
          Alert.alert("Report ready", "Sharing isn't available on this device.", [{ text: "OK", onPress: read }]);
        }
      } catch (err) {
        console.error("Export failed:", err);
        setExportError("Could not generate report. Please try again.");
      } finally {
        prepared();
        // harmless backstop — already cleared after generation on the happy path
        setExporting(false);
        busy.current = false;
        loadReportPrefs().then(setReportPrefs);
      }
    },
    [username],
  );

  const openCustomize = useCallback(() => {
    setCustomizeKey((k) => k + 1);
    setCustomizeOpen(true);
  }, []);
  const closeCustomize = useCallback(() => setCustomizeOpen(false), []);

  return { exporting, exportError, customizeOpen, openCustomize, closeCustomize, customizeKey, reportPrefs, exportWith };
}
