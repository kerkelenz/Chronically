import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, RefreshControl, Text, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Screen, LargeTitle, Card, ListGroup, ListRow, SectionHeading, Button } from "../../components/ui";
import { NextApptCard, ApptRow } from "../../components/ApptCards";
import ApptCalendar from "../../components/ApptCalendar";
import ApptDetailSheet from "../../components/ApptDetailSheet";
import ApptEditSheet from "../../components/ApptEditSheet";
import { PrepSheet, OutcomeSheet } from "../../components/ApptNotesSheets";
import DoctorsSheet from "../../components/DoctorsSheet";
import ReportOptionsSheet from "../../components/ReportOptionsSheet";
import TipAnchor from "../../components/TipAnchor";
import TipsOverlay from "../../components/TipsOverlay";
import api from "../../lib/api";
import { useDoctorReport } from "../../lib/useDoctorReport";
import { useScreenTips } from "../../lib/tipsStore";
import { useTipScroll } from "../../lib/tipAnchors";
import { useAuth } from "../../context/AuthContext";
import { useTheme, textStyle } from "../../theme/useTheme";
import { isAlreadySaved, visitSummaryRange } from "../../theme/doctorHelpers";
import { prefsSummary } from "../../theme/reportOptions";
import { localToday } from "../../theme/flareHelpers";
import {
  EMPTY_APPT_FORM, apptToForm, atNoon, awaitsOutcome, firstLine, formComplete, formToPayload,
  formatApptTime, joinParts, splitAppointments, toDateOnly, toTimeOnly,
} from "../../theme/appointments";

const LOAD_ERROR = "We couldn't load your appointments. Check your connection and try again.";
const SAVE_ERROR = "Couldn't save that. Please try again.";
const DELETE_ERROR = "Couldn't delete that. Please try again.";
const REPORT_ERROR = "Failed to prepare report. Please try again.";

// one sheet at a time: iOS can't present a modal while another is leaving
const thenOpen = (fn) => setTimeout(fn, Platform.OS === "ios" ? 350 : 0);

export default function AppointmentsScreen() {
  const { user } = useAuth();
  const { c, radius, size, space } = useTheme();
  const {
    exporting, exportError, customizeOpen, openCustomize, closeCustomize, customizeKey, reportPrefs, exportWith,
  } = useDoctorReport({ username: user?.username });

  const [appointments, setAppointments] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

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

  // ── Loading ───────────────────────────────────────────────────────────────

  // never throws: a change that saved must not read as failed because the
  // list after it didn't load
  const fetchAppointments = useCallback(async (isWanted = () => true) => {
    try {
      const res = await api.get("/api/appointments");
      if (!isWanted()) return;
      setAppointments(res.data.appointments || []);
      setLoaded(true);
      setLoadError(false);
    } catch (err) {
      console.error("Failed to fetch appointments:", err);
      if (isWanted()) setLoadError(true);
    } finally {
      if (isWanted()) setLoading(false);
    }
  }, []);

  // A convenience for the form, so its failure is only said in My doctors
  const fetchDoctors = useCallback(async () => {
    try {
      const res = await api.get("/api/doctors");
      setDoctors(res.data.doctors || []);
      setDoctorsError(false);
    } catch (err) {
      console.error("Failed to fetch doctors:", err);
      setDoctorsError(true);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      fetchAppointments(() => active);
      fetchDoctors();
      return () => { active = false; };
    }, [fetchAppointments, fetchDoctors]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchAppointments(), fetchDoctors()]);
    setRefreshing(false);
  };

  // ── Opening and closing ───────────────────────────────────────────────────

  const open = (next) => {
    setSheetError("");
    setNotice("");
    setSheet(next);
  };
  /** Closes the sheet, back to the form a notification tap interrupted, if one did. */
  const leave = () => {
    const back = sheet?.back;
    setSheet(null);
    if (back) thenOpen(() => setSheet(back));
  };
  const close = () => { if (!busyRef.current) leave(); };
  /** From one sheet to another: the first leaves before the next arrives. */
  const swap = (fn) => { setSheet(null); thenOpen(fn); };

  const openForm = (values, id = null) => {
    setForm({ ...EMPTY_APPT_FORM, ...values });
    // the unchecked state is deliberately not remembered between sheets — each
    // appointment asks again, and the answer defaults to yes
    setSaveDoctor(true);
    open({ kind: "form", id });
  };
  const openAdd = (day = "") => openForm({ day });
  const openEdit = (appt) => openForm(apptToForm(appt), appt.id);
  const openPrep = (appt, back) => open({ kind: "prep", appt, back });
  const openOutcome = (appt, back) => open({ kind: "outcome", appt, back });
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
  const put = (appt, fields) => api.put(`/api/appointments/${appt.id}`, { ...appt, ...fields });

  const saveForm = async () => {
    if (!formComplete(form)) return;
    let doctorFailed = false;
    const ok = await change("save", async () => {
      if (sheet.id) {
        await api.put(`/api/appointments/${sheet.id}`, formToPayload(form));
        return;
      }
      await api.post("/api/appointments", formToPayload(form));
      // Deliberately after the appointment and in its own try: the appointment
      // is what the user asked for, and failing to remember the doctor must
      // never lose it or read as if it had failed.
      if (saveDoctor && !isAlreadySaved(doctors, form.doctorName)) {
        try {
          await api.post("/api/doctors", { name: form.doctorName, specialty: form.specialty, location: form.location });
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
    if (await change("save", () => put(sheet.appt, { notesBefore }))) leave();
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
    if (ok) leave();
  };

  const markCompleted = async (appt) => {
    if (await change("complete", () => put(appt, { status: "completed" }))) {
      swap(() => openOutcome({ ...appt, status: "completed" }));
    }
  };

  const remove = async (appt) => {
    if (await change("delete", () => api.delete(`/api/appointments/${appt.id}`), DELETE_ERROR)) setSheet(null);
  };

  // A report covering exactly the stretch since this doctor last saw them
  const exportSummary = (appt, from) => {
    const range = visitSummaryRange(appt, appointments, localToday());
    setExportFrom(from);
    exportWith({ from: range.from, to: range.to, heading: range.heading }, `Chronically-Visit-Summary-${range.to}`);
  };

  // ── A tap on an appointment notification ──────────────────────────────────
  // It lands here with ?prepApptId= (the evening reminder) or ?outcomeApptId=
  // (the after-visit check-in). Wait until the list is loaded, then open that
  // sheet only if the appointment is still there and not cancelled. Opening
  // never changes anything — only saving does. The param is cleared either
  // way, so coming back to the tab does not reopen it.
  const params = useLocalSearchParams();
  const router = useRouter();
  const handledApptParam = useRef(null);

  useEffect(() => {
    const pick = (raw) => (Array.isArray(raw) ? raw[0] : raw);
    const prepId = pick(params?.prepApptId);
    const outcomeId = pick(params?.outcomeApptId);
    const id = prepId || outcomeId;
    if (!id || loading) return;
    const key = `${prepId ? "prep" : "outcome"}:${id}`;
    if (handledApptParam.current === key) return;
    handledApptParam.current = key;

    const appt = appointments.find((a) => String(a.id) === String(id));
    if (appt && appt.status !== "cancelled") {
      // whatever was open steps aside; a form being filled in comes back after
      const back = sheet?.kind === "form" ? sheet : undefined;
      const show = () => (prepId ? openPrep(appt, back) : openOutcome(appt, back));
      if (customizeOpen) closeCustomize();
      if (sheet || customizeOpen) swap(show);
      else show();
    }
    router.setParams({ prepApptId: undefined, outcomeApptId: undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params?.prepApptId, params?.outcomeApptId, loading, appointments]);

  // first-visit tips never land on a sheet, nor on an error
  const tipScroll = useTipScroll();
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
  const openDetail = (a) => open({ kind: "detail", id: a.id });

  if (loading) {
    return (
      <Screen scroll={false} wash>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: space[3] }}>
          <ActivityIndicator size="large" color={c.onBgLink} />
          <Text style={[textStyle("footnote"), { color: c.onBg2 }]}>Loading…</Text>
        </View>
      </Screen>
    );
  }

  const body = [textStyle("secondary"), { color: c.ink3 }];

  return (
    <>
      <Screen
        wash
        scrollRef={tipScroll.scrollRef}
        onScroll={tipScroll.onScroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.onBgLink} colors={[c.onBgLink]} />}
      >
        <LargeTitle
          title="Visits"
          trailing={
            <TipAnchor id="appts.add">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add an appointment"
                onPress={() => openAdd()}
                style={({ pressed }) => ({
                  width: size.iconButton, height: size.iconButton, borderRadius: radius.round, backgroundColor: c.accentSoft,
                  alignItems: "center", justifyContent: "center", opacity: pressed ? 0.8 : 1,
                })}
              >
                <Ionicons name="add" size={24} color={c.accent} />
              </Pressable>
            </TipAnchor>
          }
        />

        {notice ? (
          <Card>
            <Text accessibilityRole="alert" style={[textStyle("secondary"), { color: c.caution, fontWeight: "600" }]}>{notice}</Text>
          </Card>
        ) : null}

        {loadError ? (
          <Card style={{ gap: space[5] }}>
            <Text style={body}>{LOAD_ERROR}</Text>
            <Button kind="soft" label="Try again" busy={refreshing} busyLabel="Loading…" onPress={onRefresh} />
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
          <Card style={{ gap: space[5] }}>
            {appointments.length === 0 ? (
              <View style={{ gap: space[1] }}>
                <Text style={[textStyle("cardTitle"), { color: c.ink }]}>No appointments yet</Text>
                <Text style={body}>Track your doctor visits and upcoming appointments</Text>
              </View>
            ) : (
              <Text style={body}>No upcoming appointments</Text>
            )}
            <Button kind="soft" label="Add an appointment" onPress={() => openAdd()} />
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
                <View key={a.id}>
                  <ApptRow
                    appt={a}
                    past
                    first={i === 0}
                    sublabel={a.status === "cancelled" ? a.specialty : firstLine(a.notesAfter) || a.specialty}
                    value={a.status === "cancelled" ? "Cancelled" : undefined}
                    onPress={() => openDetail(a)}
                  />
                  {awaitsOutcome(a) ? (
                    <TipAnchor
                      id={a.id === tipAfterVisitId ? "appts.afterVisit" : null}
                      style={{ paddingHorizontal: space[7], paddingBottom: space[6] }}
                    >
                      <Button
                        kind="soft"
                        fill
                        label={a.notesAfter ? "Edit what happened" : "Add what happened"}
                        accessibilityLabel={`${a.notesAfter ? "Edit" : "Add"} what happened with ${a.doctorName}`}
                        onPress={() => openOutcome(a)}
                      />
                    </TipAnchor>
                  ) : null}
                </View>
              ))}
            </ListGroup>
          </>
        ) : null}

        {appointments.length > 0 ? <ApptCalendar appointments={appointments} onOpen={openDetail} onAdd={openAdd} /> : null}

        <SectionHeading title="More" />
        <View style={{ gap: space[2] }}>
          <ListGroup>
            <TipAnchor id="appts.doctors">
              <ListRow
                first
                label="My doctors"
                value={savedCount > 0 ? `${savedCount} saved` : undefined}
                chevron
                onPress={() => open({ kind: "doctors" })}
              />
            </TipAnchor>
            <TipAnchor id="appts.report">
              <ListRow
                label="Doctor report"
                sublabel={(reportPrefs && prefsSummary(reportPrefs)) || undefined}
                value={summaryBusy("report") ? "Preparing…" : undefined}
                chevron
                accessibilityLabel={summaryBusy("report") ? "Doctor report, preparing" : undefined}
                disabled={exporting}
                onPress={openCustomize}
              />
            </TipAnchor>
          </ListGroup>
          {errorFor("report") ? (
            <Text accessibilityRole="alert" style={[textStyle("caption"), { color: c.caution, fontWeight: "600", paddingHorizontal: space[7] }]}>
              {REPORT_ERROR}
            </Text>
          ) : null}
        </View>
      </Screen>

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
            edit: () => swap(() => openEdit(detail)),
            prep: () => swap(() => openPrep(detail)),
            outcome: () => swap(() => openOutcome(detail)),
            followUp: () => swap(() => scheduleFollowUp(detail)),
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
        <DoctorsSheet onClose={close} doctors={doctors} loadError={doctorsError} onChanged={fetchDoctors} />
      ) : null}
      <ReportOptionsSheet
        key={customizeKey}
        visible={customizeOpen}
        prefs={reportPrefs}
        onClose={closeCustomize}
        onExport={(options) => {
          closeCustomize();
          setExportFrom("report");
          exportWith(options);
        }}
      />

      {tips.show ? (
        <TipsOverlay screen="appointments" tipsSeen={tips.tipsSeen} onDone={tips.done} scroll={tipScroll} />
      ) : null}
    </>
  );
}
