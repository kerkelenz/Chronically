import { useCallback, useEffect, useRef, useState } from "react";
import { exportDoctorReport } from "../utils/exportReport";
import { loadReportPrefs, prefsToOptions } from "../utils/reportPrefs";
import { localToday } from "../utils/flareHelpers";

// The doctor-report export, in one place: the busy flag, the quiet failure
// line, the remembered choice and the Customize dialog. Dashboard, Appointments
// and Trends all use it, so the report behaves the same wherever it is started.
//
// `exportWith(options)` returns a promise that settles when the export is done,
// so a caller with extra state (Appointments' per-visit summary) can clear it
// afterwards. With no options it exports the remembered choice.
// `report_exported` is tracked once, inside exportDoctorReport.
export function useDoctorReport({ token, username }) {
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);
  // the remembered report choice, and the Customize dialog (remounted per open)
  const [reportPrefs, setReportPrefs] = useState(loadReportPrefs);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [customizeKey, setCustomizeKey] = useState(0);
  const errorTimer = useRef(null);

  useEffect(() => () => clearTimeout(errorTimer.current), []);

  const exportWith = useCallback(
    async (options = prefsToOptions(loadReportPrefs(), localToday())) => {
      setReportPrefs(loadReportPrefs());
      setExporting(true);
      setExportError(false);
      clearTimeout(errorTimer.current);
      try {
        await exportDoctorReport({ token, username, options });
      } catch (err) {
        console.error("Export failed:", err);
        setExportError(true);
        errorTimer.current = setTimeout(() => setExportError(false), 5000);
      } finally {
        setExporting(false);
      }
    },
    [token, username],
  );

  const openCustomize = useCallback(() => {
    setCustomizeKey((k) => k + 1);
    setCustomizeOpen(true);
  }, []);
  const closeCustomize = useCallback(() => setCustomizeOpen(false), []);

  return { exporting, exportError, customizeOpen, openCustomize, closeCustomize, customizeKey, reportPrefs, exportWith };
}
