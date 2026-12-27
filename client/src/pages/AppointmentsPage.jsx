import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import { useAuth } from "../hooks/useAuth";
import { Screen, LargeTitle, Card, ListGroup, ListRow, SectionHeading, Button } from "../ui";
import { c, textStyle } from "../theme/applyTheme";
import { radius, size, space } from "../theme/tokens";
import { NextApptCard, ApptRow } from "../components/ApptCards";
import ApptCalendar from "../components/ApptCalendar";
import ApptDetailSheet from "../components/ApptDetailSheet";
import ApptEditSheet from "../components/ApptEditSheet";
import { PrepSheet, OutcomeSheet } from "../components/ApptNotesSheets";
import DoctorsModal from "../components/DoctorsModal";
import ReportOptionsModal from "../components/ReportOptionsModal";
import TipsOverlay from "../components/TipsOverlay";
import { useDoctorReport } from "../lib/useDoctorReport";
import { useScreenTips } from "../lib/tipsStore";
import { isAlreadySaved, visitSummaryRange } from "../utils/doctorHelpers";
import { prefsSummary } from "../utils/reportOptions";
import { localToday } from "../utils/flareHelpers";
import {
  EMPTY_APPT_FORM, apptToForm, atNoon, awaitsOutcome, firstLine, formComplete, formToPayload,
  formatApptTime, joinParts, splitAppointments, toDateOnly, toTimeOnly,
} from "../lib/appointments";

const LOAD_ERROR = "We couldn't load your appointments. Check your connection and try again.";
const SAVE_ERROR = "Couldn't save that. Please try again.";
const DELETE_ERROR = "Couldn't delete that. Please try again.";
const REPORT_ERROR = "Failed to prepare report. Please try again.";

const text = (name, color, extra) => ({ ...textStyle(name), color: c(color), margin: 0, ...extra });
const stack = (gap) => ({ display: "flex", flexDirection: "column", gap });

function AddButton({ onPress }) {
  return (
    <button
      type="button"
      onClick={onPress}
      aria-label="Add an appointment"
      style={{
        width: size.iconButton, height: size.iconButton, borderRadius: radius.round, border: "none",
        background: c("accentSoft"), color: c("accent"), cursor: "pointer",
        display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
      }}
    >
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M8 2v12M2 8h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </button>
  );
}

export default function AppointmentsPage() {
  const { token, user } = useAuth();
  const {
    exporting, exportError, customizeOpen, openCustomize, closeCustomize, customizeKey, reportPrefs, exportWith,
  } = useDoctorReport({ token, username: user?.username });

  const [appointments, setAppointments] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retrying, setRetrying] = useState(false);

  // saved doctors, and the names found in past appointments
  const [doctors, setDoctors] = useState([]);
  const [doctorsError, setDoctorsError] = useState(false);

  // what is open: { kind: "detail" | "form" | "prep" | "outcome" | "doctors", … }
  const [sheet, setSheet] = useState(null);
  const [form, setForm] = useState(EMPTY_APPT_FORM);
  const [saveDoctor, setSaveDoctor] = useState(true);

  // one change at a time, named so the control that started it says so; its
  // failure is shown in the sheet it was made from
  const [busy, setBusy] = useState(null);
  const busyRef = useRef(false);
  const [sheetError, setSheetError] = useState("");
  const [notice, setNotice] = useState("");
  // where the running or last export was started: "report", "card", or a detail sheet
  const [exportFrom, setExportFrom] = useState(null);

  const api = useCallback(
    (method, path, data) => axios[method](
      `${import.meta.env.VITE_API_URL}${path}`,
      ...(data === undefined ? [] : [data]),
      { headers: { Authorization: `Bearer ${token}` } },
    ),
    [token],
  );

  // ── Loading ───────────────────────────────────────────────────────────────

  // never throws: a change that saved must not read as failed because the
  // list after it didn't load
  const fetchAppointments = useCallback(async () => {
    try {
      const res = await api("get", "/api/appointments");
      setAppointments(res.data.appointments || []);
      setLoaded(true);
      setLoadError(false);
    } catch (err) {
      console.error("Failed to fetch appointments:", err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [api]);

  // A convenience for the form, so its failure is only said in My doctors
  const fetchDoctors = useCallback(async () => {
    try {
      const res = await api("get", "/api/doctors");
      setDoctors(res.data.doctors || []);
      setDoctorsError(false);
    } catch (err) {
      console.error("Failed to fetch doctors:", err);
      setDoctorsError(true);
    }
  }, [api]);

  useEffect(() => {
    if (!token) return;
    const load = async () => { await Promise.all([fetchAppointments(), fetchDoctors()]); };
    load();
  }, [token, fetchAppointments, fetchDoctors]);

  const retry = async () => {
    setRetrying(true);
    await Promise.all([fetchAppointments(), fetchDoctors()]);
    setRetrying(false);
  };

  // ── Opening and closing ───────────────────────────────────────────────────

  const open = (next) => {
    setSheetError("");
    setNotice("");
    setSheet(next);
  };
  const close = () => { if (!busyRef.current) setSheet(null); };

  const openForm = (values, id = null) => {
    setForm({ ...EMPTY_APPT_FORM, ...values });
    // the unchecked state is deliberately not remembered between forms — each
    // appointment asks again, and the answer defaults to yes
    setSaveDoctor(true);
    open({ kind: "form", id });
  };
  const openAdd = (day = "") => openForm({ day });
  const openDetail = (appt) => open({ kind: "detail", id: appt.id });
  const openPrep = (appt) => open({ kind: "prep", appt });
  const openOutcome = (appt) => open({ kind: "outcome", appt });
  const scheduleFollowUp = (appt) => openForm({
    doctorName: appt.doctorName || "",
    specialty: appt.specialty || "",
    location: appt.location || "",
    day: toDateOnly(appt.followUpDate),
    time: toTimeOnly(appt.followUpDate),
  });

  // ── Saving ────────────────────────────────────────────────────────────────

  /** Runs one change, then reloads the list. → whether it worked. */
  const change = async (key, request, failure = SAVE_ERROR) => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(key);
    setSheetError("");
    try {
      await request();
      await fetchAppointments();
      return true;
    } catch (err) {
      console.error(`Appointment ${key} failed:`, err);
      setSheetError(failure);
      return false;
    } finally {
      busyRef.current = false;
      setBusy(null);
    }
  };
  const put = (appt, fields) => api("put", `/api/appointments/${appt.id}`, { ...appt, ...fields });

  const saveForm = async () => {
    if (!formComplete(form)) return;
    let doctorFailed = false;
    const ok = await change("save", async () => {
      if (sheet.id) {
        await api("put", `/api/appointments/${sheet.id}`, formToPayload(form));
        return;
      }
      await api("post", "/api/appointments", formToPayload(form));
      // Deliberately after the appointment and in its own try: the appointment
      // is what the user asked for, and failing to remember the doctor must
      // never lose it or read as if it had failed.
      if (saveDoctor && !isAlreadySaved(doctors, form.doctorName)) {
        try {
          await api("post", "/api/doctors", { name: form.doctorName, specialty: form.specialty, location: form.location });
          await fetchDoctors();
        } catch (err) {
          console.error("Failed to save doctor:", err);
          doctorFailed = true;
        }
      }
    });
    if (!ok) return;
    setSheet(null);
    if (doctorFailed) {
      setNotice(`Your appointment is saved. We couldn't add ${form.doctorName.trim()} to your doctors; you can do that from My doctors.`);
    }
  };

  const savePrep = async (notesBefore) => {
    if (await change("save", () => put(sheet.appt, { notesBefore }))) setSheet(null);
  };

  const saveOutcome = async (notesAfter, followUp) => {
    const { appt } = sheet;
    const ok = await change("save", () => put(appt, {
      // saving how an appointment went is what marks it done; a completed or
      // cancelled one keeps its status
      status: appt.status === "upcoming" ? "completed" : appt.status,
      notesAfter,
      followUpDate: followUp ? atNoon(followUp).toISOString() : null,
    }));
    if (ok) setSheet(null);
  };

  const markCompleted = async (appt) => {
    if (await change("complete", () => put(appt, { status: "completed" }))) {
      openOutcome({ ...appt, status: "completed" });
    }
  };

  const remove = async (appt) => {
    if (await change("delete", () => api("delete", `/api/appointments/${appt.id}`), DELETE_ERROR)) setSheet(null);
  };

  // A report covering exactly the stretch since this doctor last saw them
  const exportSummary = (appt, from) => {
    const range = visitSummaryRange(appt, appointments, localToday());
    setExportFrom(from);
    exportWith({ from: range.from, to: range.to, heading: range.heading });
  };

  const tips = useScreenTips("appointments", { blocked: loading || loadError || sheet !== null || customizeOpen });

  // ── Derived ───────────────────────────────────────────────────────────────

  const { upcoming, past } = splitAppointments(appointments);
  const [next, ...later] = upcoming;
  // the after-visit tip points at the first past appointment still waiting on an answer or notes
  const tipAfterVisitId = past.find(awaitsOutcome)?.id ?? null;
  const detail = sheet?.kind === "detail" ? appointments.find((a) => a.id === sheet.id) : null;
  const savedCount = doctors.filter((d) => d.saved).length;
  const timeLine = (a) => joinParts(a.specialty, formatApptTime(a.date));
  const summaryBusy = (from) => exporting && exportFrom === from;
  const errorFor = (from) => (exportError && exportFrom === from ? REPORT_ERROR : "");

  return (
    <Screen wash>
      <LargeTitle title="Visits" trailing={<span data-tip="appts.add"><AddButton onPress={() => openAdd()} /></span>} />

      {notice ? (
        <Card><p role="alert" style={text("secondary", "caution", { fontWeight: 600 })}>{notice}</p></Card>
      ) : null}

      {loading ? (
        <Card><p role="status" style={text("secondary", "ink2")}>Loading…</p></Card>
      ) : (
        <>
          {loadError ? (
            <Card style={stack(space[5])}>
              <p style={text("secondary", "ink3")}>{LOAD_ERROR}</p>
              <div><Button kind="soft" label="Try again" busy={retrying} busyLabel="Loading…" onPress={retry} /></div>
            </Card>
          ) : null}

          {next ? (
            <NextApptCard
              appt={next}
              onOpen={() => openDetail(next)}
              onPrep={() => openPrep(next)}
              onSummary={() => exportSummary(next, "card")}
              summaryBusy={summaryBusy("card")}
              summaryDisabled={exporting}
              error={errorFor("card")}
            />
          ) : loaded ? (
            <Card style={stack(space[5])}>
              {appointments.length === 0 ? (
                <div style={stack(space[1])}>
                  <p style={text("cardTitle", "ink")}>No appointments yet</p>
                  <p style={text("secondary", "ink3")}>Track your doctor visits and upcoming appointments</p>
                </div>
              ) : (
                <p style={text("secondary", "ink3")}>No upcoming appointments</p>
              )}
              <div><Button kind="soft" label="Add an appointment" onPress={() => openAdd()} /></div>
            </Card>
          ) : null}

          {later.length > 0 ? (
            <>
              <SectionHeading title="Coming up" />
              <ListGroup>
                {later.map((a, i) => (
                  <ApptRow key={a.id} appt={a} first={i === 0} sublabel={timeLine(a)} onPress={() => openDetail(a)} />
                ))}
              </ListGroup>
            </>
          ) : null}

          {past.length > 0 ? (
            <>
              <SectionHeading title="Past" />
              <ListGroup>
                {past.map((a, i) => (
                  <div key={a.id}>
                    <ApptRow
                      appt={a}
                      past
                      first={i === 0}
                      sublabel={a.status === "cancelled" ? a.specialty : firstLine(a.notesAfter) || a.specialty}
                      value={a.status === "cancelled" ? "Cancelled" : undefined}
                      onPress={() => openDetail(a)}
                    />
                    {awaitsOutcome(a) ? (
                      <div
                        data-tip={a.id === tipAfterVisitId ? "appts.afterVisit" : undefined}
                        style={{ padding: `0 ${space[7]}px ${space[6]}px` }}
                      >
                        <Button
                          kind="soft"
                          fill
                          label={a.notesAfter ? "Edit what happened" : "Add what happened"}
                          accessibilityLabel={`${a.notesAfter ? "Edit" : "Add"} what happened with ${a.doctorName}`}
                          onPress={() => openOutcome(a)}
                        />
                      </div>
                    ) : null}
                  </div>
                ))}
              </ListGroup>
            </>
          ) : null}

          {appointments.length > 0 ? <ApptCalendar appointments={appointments} onOpen={openDetail} onAdd={openAdd} /> : null}

          <SectionHeading title="More" />
          <div style={stack(space[2])}>
            <ListGroup>
              <div data-tip="appts.doctors">
                <ListRow
                  first
                  label="My doctors"
                  value={savedCount > 0 ? `${savedCount} saved` : undefined}
                  chevron
                  onPress={() => open({ kind: "doctors" })}
                />
              </div>
              <div data-tip="appts.report">
                <ListRow
                  label="Doctor report"
                  sublabel={(reportPrefs && prefsSummary(reportPrefs)) || undefined}
                  value={summaryBusy("report") ? "Preparing…" : undefined}
                  chevron
                  disabled={exporting}
                  onPress={openCustomize}
                />
              </div>
            </ListGroup>
            {errorFor("report") ? (
              <p role="alert" style={text("caption", "caution", { fontWeight: 600, paddingInline: space[7] })}>{REPORT_ERROR}</p>
            ) : null}
          </div>
        </>
      )}

      {/* ── Sheets ─────────────────────────────────────────────────────────── */}
      {detail ? (
        <ApptDetailSheet
          appt={detail}
          past={past.includes(detail)}
          busy={busy}
          error={sheetError || errorFor(`detail-${detail.id}`)}
          exporting={exporting}
          summaryBusy={summaryBusy(`detail-${detail.id}`)}
          on={{
            close,
            edit: () => openForm(apptToForm(detail), detail.id),
            prep: () => openPrep(detail),
            outcome: () => openOutcome(detail),
            followUp: () => scheduleFollowUp(detail),
            summary: () => exportSummary(detail, `detail-${detail.id}`),
            complete: () => markCompleted(detail),
            cancel: () => change("cancel", () => put(detail, { status: "cancelled" })),
            reopen: () => change("reopen", () => put(detail, { status: "upcoming" })),
            remove: () => remove(detail),
          }}
        />
      ) : null}
      {sheet?.kind === "form" ? (
        <ApptEditSheet
          form={form}
          setForm={setForm}
          editing={!!sheet.id}
          doctors={doctors}
          saveDoctor={saveDoctor}
          onSaveDoctorChange={setSaveDoctor}
          onSave={saveForm}
          onCancel={close}
          busy={!!busy}
          error={sheetError}
        />
      ) : null}
      {sheet?.kind === "prep" ? (
        <PrepSheet appt={sheet.appt} onSave={savePrep} onCancel={close} busy={!!busy} error={sheetError} />
      ) : null}
      {sheet?.kind === "outcome" ? (
        <OutcomeSheet appt={sheet.appt} onSave={saveOutcome} onCancel={close} busy={!!busy} error={sheetError} />
      ) : null}
      {sheet?.kind === "doctors" ? (
        <DoctorsModal onClose={close} doctors={doctors} loadError={doctorsError} token={token} onChanged={fetchDoctors} />
      ) : null}
      <ReportOptionsModal
        key={customizeKey}
        open={customizeOpen}
        onClose={closeCustomize}
        onExport={(options) => {
          closeCustomize();
          setExportFrom("report");
          exportWith(options);
        }}
      />

      {tips.show && <TipsOverlay screen="appointments" tipsSeen={tips.tipsSeen} onDone={tips.done} />}
    </Screen>
  );
}
