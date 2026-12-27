import { useState, useRef, useEffect, useId } from "react";
import axios from "axios";
import { useAuth } from "../hooks/useAuth";
import { track } from "../lib/analytics";
import LavenderConfetti from "./LavenderConfetti";
import { COMMON_SYMPTOMS, COMMON_MENTAL_SYMPTOMS, SYMPTOM_CATALOG } from "../utils/symptomCatalog";
import { SUPPORT_TOAST_LINK } from "../utils/supportResources";
import { METRIC_LABELS } from "../utils/metricLabels";
import TipsOverlay from "./TipsOverlay";
import { useScreenTips } from "../lib/tipsStore";
import { AFFIRMATIONS, getTier, getIndividualToast, getComboToast } from "../utils/checkinCopy";
import { Button, Card, Chip, ListGroup, ListRow, OptionList } from "../ui";
import { useModal } from "../ui/useModal";
import { c, m, textStyle } from "../theme/applyTheme";
import { radius, size, space } from "../theme/tokens";

// Mirrors NOTE_MAX in server/lib/checkInNote.js, which is the authority and has
// the test. Both maxLength counts and the server measure the same UTF-16 units,
// so the field cannot hold a note the API would then refuse.
const NOTE_MAX = 280;
// The counter stays hidden until the limit is close; shown from the first
// keystroke it would turn a note into a word budget.
const NOTE_COUNTER_FROM = 240;

// Steps are indexed in this order, so a metric's step === its index here.
const ORDER = ["sleep", "pain", "mood", "energy", "anxiety", "appetite"];
const NAMES = { sleep: "Sleep", pain: "Pain", mood: "Mood", energy: "Energy", anxiety: "Anxiety", appetite: "Appetite" };
const QUESTIONS = {
  sleep: "How did you sleep?",
  pain: "How is your pain right now?",
  mood: "How is your mood right now?",
  energy: "How is your energy right now?",
  anxiety: "How is your anxiety right now?",
  appetite: "How is your appetite right now?",
};
const MOOD_NOTE = "Mood is the one question every check-in needs. Everything after it can be skipped.";

// best (5) first; the level drives the five-bar glyph
const optionsFor = (metric) =>
  [5, 4, 3, 2, 1].map((level) => ({ value: level, label: METRIC_LABELS[metric][level], level }));

const text = (name, color = "ink", extra) => ({ ...textStyle(name), color: c(color), margin: 0, ...extra });

// dedupe a name list case-insensitively, preserving first-seen order + casing
function uniqByLower(arr) {
  const seen = new Set();
  const out = [];
  for (const s of arr) {
    const k = s.toLowerCase();
    if (!seen.has(k)) {
      seen.add(k);
      out.push(s);
    }
  }
  return out;
}

const groupLabel = (label) => <p style={text("overline", "onBg2")}>{label}</p>;

// Personal symptom picker: the user's recents lead, then a condition-neutral
// default set, with search + add-your-own. Shared by the step-6 flow and the
// step-7 edit path (both route through step 6).
function SymptomPicker({ selected, onToggle, search, setSearch, recents, onAddCustom, onHide, trackingMode = "both" }) {
  const searchId = useId();
  const q = search.trim();
  const qLower = q.toLowerCase();

  const recentSet = new Set(recents.map((r) => r.toLowerCase()));
  // both quick-pick grids count as "shown somewhere", so a selected chip from
  // either doesn't get duplicated into YOUR SYMPTOMS
  const commonSet = new Set(
    [...COMMON_SYMPTOMS, ...COMMON_MENTAL_SYMPTOMS].map((d) => d.toLowerCase()),
  );
  // selected symptoms not shown in the non-search sections (recents / common) —
  // customs AND catalog-but-not-common picks — join YOUR SYMPTOMS so they stay
  // visible as selected this session
  const extraSelected = selected.filter(
    (s) => !recentSet.has(s.toLowerCase()) && !commonSet.has(s.toLowerCase()),
  );
  const yourAll = uniqByLower([...extraSelected, ...recents]);
  const yourShown = q
    ? yourAll.filter((s) => s.toLowerCase().includes(qLower))
    : yourAll.slice(0, 12);

  const yourSet = new Set(yourAll.map((s) => s.toLowerCase()));
  const SEARCH_MIN = 2;   // catalog search kicks in at 2+ chars
  const SEARCH_CAP = 12;  // ranked results shown before "keep typing"

  // Resting view is mode-aware; searching (2+ chars) always covers the whole
  // catalog whatever the mode — a mode only changes what is offered first,
  // it never hides anything.
  const searchingCatalog = qLower.length >= SEARCH_MIN;
  const showCommon = trackingMode !== "mental";
  const showMental = trackingMode !== "physical";
  const commonBase = searchingCatalog
    ? SYMPTOM_CATALOG.map((c) => c.name)
    : showCommon ? COMMON_SYMPTOMS : [];
  const commonAll = commonBase.filter((s) => !yourSet.has(s.toLowerCase()));

  let commonShown;
  let truncatedFrom = 0;
  if (!q) {
    commonShown = commonAll;
  } else {
    const matches = commonAll
      .filter((s) => s.toLowerCase().includes(qLower))
      .sort((a, b) => {
        const ra = a.toLowerCase().startsWith(qLower) ? 0 : 1;
        const rb = b.toLowerCase().startsWith(qLower) ? 0 : 1;
        return ra - rb || a.localeCompare(b);
      });
    if (matches.length > SEARCH_CAP) truncatedFrom = matches.length;
    commonShown = matches.slice(0, SEARCH_CAP);
  }

  // MOOD & MIND only appears at rest — in search everything is one Results list
  const commonShownSet = new Set(commonShown.map((s) => s.toLowerCase()));
  const mentalShown =
    searchingCatalog || q || !showMental
      ? []
      : COMMON_MENTAL_SYMPTOMS.filter(
          (s) => !yourSet.has(s.toLowerCase()) && !commonShownSet.has(s.toLowerCase()),
        );

  const visible = [...yourShown, ...commonShown, ...mentalShown];
  const showAdd = qLower.length >= SEARCH_MIN && visible.length === 0;

  const chip = (s, removable) => (
    <Chip
      key={s}
      variant="outline"
      label={s}
      selected={selected.includes(s)}
      onPress={() => onToggle(s)}
      onRemove={removable ? () => onHide(s) : undefined}
      removeLabel={`Remove ${s} from your symptoms`}
    />
  );
  const group = (label, items) => (
    <div style={{ display: "flex", flexDirection: "column", gap: space[1] }}>
      {groupLabel(label)}
      <div style={{ display: "flex", flexWrap: "wrap", columnGap: space[3] }}>{items}</div>
    </div>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: space[8] }}>
      <div style={{ display: "flex", flexDirection: "column", gap: space[2] }}>
        <label htmlFor={searchId} style={text("caption", "onBg2")}>Search or add a symptom</label>
        <input
          id={searchId}
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search or add a symptom…"
          style={{
            width: "100%",
            boxSizing: "border-box",
            height: size.button,
            padding: `0 ${space[7]}px`,
            borderRadius: radius.button,
            border: `1px solid ${c("control")}`,
            background: c("card"),
            color: c("ink"),
            fontSize: 16,
          }}
        />
      </div>
      {searchingCatalog ? (
        visible.length > 0 &&
        group("Results", [
          ...yourShown.map((s) => chip(s, recentSet.has(s.toLowerCase()))),
          ...commonShown.map((s) => chip(s, false)),
        ])
      ) : (
        <>
          {yourShown.length > 0 && group("Your symptoms", yourShown.map((s) => chip(s, recentSet.has(s.toLowerCase()))))}
          {commonShown.length > 0 && group("Common", commonShown.map((s) => chip(s, false)))}
          {mentalShown.length > 0 && group("Mood & mind", mentalShown.map((s) => chip(s, false)))}
        </>
      )}
      {truncatedFrom > 0 && (
        <p style={text("caption", "onBg2")}>
          Showing {commonShown.length} of {truncatedFrom} — keep typing to narrow
        </p>
      )}
      {showAdd && <Button kind="soft" label={`+ Add "${q}"`} onPress={() => onAddCustom(q)} />}
    </div>
  );
}

function BackChevron() {
  return (
    <svg width="10" height="16" viewBox="0 0 10 16" aria-hidden="true">
      <path d="M8 2L2 8l6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Dot({ metric }) {
  return <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 4, background: m(metric), flexShrink: 0 }} />;
}

function CheckInModal({ onClose, onComplete, askSleep = true, prefill = null }) {
  // What the user asked to keep front and centre; "both" until they choose.
  // Declared first because the step maths below derives from it — a `const`
  // hoists without initialising, so reading it any earlier is a TDZ crash.
  const { token, user } = useAuth();
  const trackingMode = user?.trackingMode || "both";

  // Sleep is asked only on the first check-in of the day (askSleep); a later
  // same-day check-in skips step 0 entirely. Skip is always available.
  // Pain is skipped entirely for someone tracking their mind — not hidden,
  // just not asked. Profile -> Tracking focus brings it back.
  const askPain = trackingMode !== "mental";
  // walking forwards, step 1 is passed over when pain isn't asked
  const nextStep = (n) => (n === 1 && !askPain ? 2 : n);
  const firstStep = askSleep ? 0 : nextStep(1);
  // walking backwards, the mirror of nextStep: pain is passed over when it
  // wasn't asked, and we never go earlier than the first step actually shown
  const prevStep = (n) => {
    let p = n - 1;
    if (p === 1 && !askPain) p = 0;
    return p < firstStep ? firstStep : p;
  };
  // the question steps this check-in will ask, for the progress bar
  const askedSteps = [...(askSleep ? [0] : []), ...(askPain ? [1] : []), 2, 3, 4, 5, 6];
  // "Same as last time": open straight on the review with the previous answers
  // copied in. Sleep is deliberately NOT copied — last night isn't yesterday.
  const prefilled = !!prefill;
  const [step, setStep] = useState(prefilled ? 7 : firstStep);
  const [sleepLevel, setSleepLevel] = useState(null);
  const [painLevel, setPainLevel] = useState(prefill?.painLevel ?? null);
  const [moodLevel, setMoodLevel] = useState(prefill?.moodLevel ?? null);
  const [energyLevel, setEnergyLevel] = useState(prefill?.energyLevel ?? null);
  const [anxietyLevel, setAnxietyLevel] = useState(prefill?.anxietyLevel ?? null);
  const [appetiteLevel, setAppetiteLevel] = useState(prefill?.appetiteLevel ?? null);
  const [symptoms, setSymptoms] = useState(prefill?.symptoms ?? []);
  // set while editing a single answer from a pre-filled review, so choosing a
  // value returns to the review instead of marching forward through the flow
  const [returnToReview, setReturnToReview] = useState(false);
  const [sleepSkipped, setSleepSkipped] = useState(false);
  // an answer the arrow keys have moved to but not chosen yet, for one step
  const [draft, setDraft] = useState(null);
  // Today's note belongs to today, so it is never copied from `prefill` — the
  // same reasoning that leaves sleep out of the quick path.
  const [note, setNote] = useState("");
  const [noteOpen, setNoteOpen] = useState(false);
  // "This is the start of a flare" — offered only once we know no flare is
  // ongoing; unknown (still loading, or the fetch failed) means no offer
  const [canStartFlare, setCanStartFlare] = useState(false);
  const [startsFlare, setStartsFlare] = useState(false);
  // open once asked for, and stay open if there is already text to show
  const noteExpanded = noteOpen || note.trim() !== "";
  const [recentSymptoms, setRecentSymptoms] = useState([]);
  const [symptomSearch, setSymptomSearch] = useState("");
  const [error, setError] = useState("");
  // one submit at a time: the ref closes the gap between two clicks landing
  // before React has re-rendered the disabled button
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [affirmation] = useState(() => AFFIRMATIONS[Math.floor(Math.random() * AFFIRMATIONS.length)]);
  const [toastMessage, setToastMessage] = useState("");
  const [toastVisible, setToastVisible] = useState(false);
  // Shown only when the user themselves answered mood or anxiety at its lowest.
  // This responds to an explicit choice — the app never infers a state.
  const [toastSupport, setToastSupport] = useState(false);
  const toastTimerRef = useRef(null);
  // the short fade-out before a toast is removed; tracked so both timers can be
  // cleared when the modal unmounts
  const toastFadeRef = useRef(null);
  // first-visit tips: a fresh check-in only, on its first question, never
  // under a toast or the confetti — and never over "Same as last time"
  const tips = useScreenTips("checkin", {
    blocked: prefilled || step !== firstStep || !!toastMessage || step === 8,
  });

  // the whole window is the dialog: focus stays inside, Escape is Close, and
  // focus goes back to whatever opened it. It doesn't count as an overlay, or
  // its own first-visit tips would wait for it forever; while they're up, they
  // handle the keys.
  const dialogRef = useModal(true, onClose, { overlay: false, paused: tips.show });
  const headingId = useId();
  const headingRef = useRef(null);
  const toastRef = useRef(null);
  const noteId = useId();
  const flareTitleId = useId();

  // each new screen is announced by moving focus to its heading; a toast takes
  // focus on its button, so Enter or Space dismisses it
  useEffect(() => {
    if (toastMessage) toastRef.current?.querySelector("button")?.focus();
    else headingRef.current?.focus();
  }, [step, toastMessage]);

  // is a flare already going? only a clear "no" offers to start one
  useEffect(() => {
    if (!token) return;
    let active = true;
    axios
      .get(`${import.meta.env.VITE_API_URL}/api/flares`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then((res) => {
        if (active) setCanStartFlare(!(res.data?.flares || []).some((f) => !f.endDate));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [token]);

  // fetch the user's personal recent symptoms; silent-fail to none
  useEffect(() => {
    if (!token) return;
    let active = true;
    axios
      .get(`${import.meta.env.VITE_API_URL}/api/checkins/symptoms`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then((res) => {
        if (active) setRecentSymptoms((res.data || []).map((r) => r.name));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [token]);

  // Someone who asked for reduced motion gets no fade: the toast is removed
  // at once rather than easing out over half a second.
  const prefersReducedMotion = () =>
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const clearToastTimers = () => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    if (toastFadeRef.current) clearTimeout(toastFadeRef.current);
  };

  // fade the toast out, then remove it (instantly with reduced motion)
  const hideToast = () => {
    setToastVisible(false);
    const remove = () => {
      setToastMessage("");
      setToastSupport(false);
    };
    if (prefersReducedMotion()) remove();
    else toastFadeRef.current = setTimeout(remove, 500);
  };

  useEffect(() => clearToastTimers, []);

  const showToast = (message, withSupport = false) => {
    clearToastTimers();
    setToastMessage(message);
    setToastSupport(withSupport);
    setToastVisible(true);
    // A toast carrying the support link waits for the user instead of expiring.
    // Someone who just reported their lowest mood should not have a lifeline
    // flash past them in two seconds. Every other toast is untouched below.
    if (withSupport) return;
    toastTimerRef.current = setTimeout(hideToast, 1500);
  };

  // Dismissing a toast: the Continue button on a support toast, or a tap on any
  // other. The step underneath has already advanced — the toast is only a
  // curtain — so this just draws it back.
  const dismissToast = () => {
    clearToastTimers();
    hideToast();
  };

  // ── Answer helpers ──────────────────────────────────────────────────────────
  const SETTERS = {
    sleep: setSleepLevel, pain: setPainLevel, mood: setMoodLevel,
    energy: setEnergyLevel, anxiety: setAnxietyLevel, appetite: setAppetiteLevel,
  };
  const VALUES = { sleep: sleepLevel, pain: painLevel, mood: moodLevel, energy: energyLevel, anxiety: anxietyLevel, appetite: appetiteLevel };

  // Picking a value sets that one answer, shows its toast and moves on — to the
  // review when this was an edit from there, otherwise to the next question.
  // Answers given later in the flow are never touched.
  const chooseMetric = (key, level) => {
    SETTERS[key](level);
    // the user picked the lowest value for mood or anxiety — offer the door,
    // without changing the toast's copy or its timing
    const offerSupport = level === 1 && (key === "mood" || key === "anxiety");
    showToast(getIndividualToast(getTier(level), key), offerSupport);
    if (returnToReview) { setReturnToReview(false); setStep(7); return; }
    setStep(nextStep(ORDER.indexOf(key) + 1));
  };

  // Continue, on a step that already held an answer: keep it, no toast, and go
  // on — or back to the review. An arrowed-to answer is chosen as a pick would.
  const continueStep = (key) => {
    const pending = draft?.step === step ? draft.value : null;
    if (pending != null && pending !== VALUES[key]) { chooseMetric(key, pending); return; }
    if (returnToReview) { setReturnToReview(false); setStep(7); return; }
    setStep(nextStep(ORDER.indexOf(key) + 1));
  };

  // Skip the rest and review: everything not yet answered stays null, the
  // symptoms stay as they are, and there is no toast.
  const skipToReview = () => setStep(7);

  // "No pain" is an answer, and the best one there is: it gets the toast a best
  // answer gets. It is stored as null, because the scale stops at "Very Light".
  const chooseNoPain = () => {
    setPainLevel(null);
    showToast(getIndividualToast("best", "pain"));
    if (returnToReview) { setReturnToReview(false); setStep(7); return; }
    setStep(2);
  };

  // Skip on the sleep step behaves like any other answer, minus a value.
  // Nothing else is cleared.
  const skipSleepStep = () => {
    setSleepLevel(null);
    setSleepSkipped(true);
    if (returnToReview) { setReturnToReview(false); setStep(7); return; }
    setStep(nextStep(1));
  };

  // Skip on energy, anxiety or appetite: the answer is null (not asked), with no
  // toast. Mood has no skip — it is the one required answer.
  const skipMetricStep = (key) => {
    SETTERS[key](null);
    if (returnToReview) { setReturnToReview(false); setStep(7); return; }
    setStep(nextStep(ORDER.indexOf(key) + 1));
  };
  const SKIPS = { sleep: skipSleepStep, pain: chooseNoPain, energy: () => skipMetricStep("energy"), anxiety: () => skipMetricStep("anxiety"), appetite: () => skipMetricStep("appetite") };

  // Review-row edit: open that one question, keep every other answer, and come
  // back to the review once it's answered or skipped.
  const onEditMetric = (key) => () => {
    setReturnToReview(true);
    setStep(ORDER.indexOf(key));
  };

  const toggleSymptom = (s) =>
    setSymptoms((prev) => prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]);

  const addCustomSymptom = (raw) => {
    let v = raw.trim();
    if (!v) return;
    v = (v.charAt(0).toUpperCase() + v.slice(1)).slice(0, 40);
    setSymptoms((prev) =>
      prev.some((s) => s.toLowerCase() === v.toLowerCase()) ? prev : [...prev, v],
    );
    setSymptomSearch("");
  };

  const handleHideSymptom = async (name) => {
    const prev = recentSymptoms;
    // optimistic: drop from suggestions + deselect if picked
    setRecentSymptoms((r) => r.filter((x) => x.toLowerCase() !== name.toLowerCase()));
    setSymptoms((sel) => sel.filter((x) => x.toLowerCase() !== name.toLowerCase()));
    try {
      await axios.post(
        `${import.meta.env.VITE_API_URL}/api/checkins/symptoms/hide`,
        { name },
        { headers: { Authorization: `Bearer ${token}` } },
      );
    } catch {
      setRecentSymptoms(prev); // restore on error
    }
  };

  const finishSymptoms = () => {
    if (returnToReview) { setReturnToReview(false); setStep(7); return; }
    // "No pain" counts as a best answer here too, when pain was asked
    const painReading = askPain && painLevel === null ? 5 : painLevel;
    const combo = getComboToast(painReading, moodLevel, energyLevel, anxietyLevel, appetiteLevel, sleepLevel);
    if (combo) showToast(combo);
    setStep(7);
  };

  const handleSubmit = async () => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setError("");
    try {
      const today = new Date().toLocaleDateString("en-CA");
      await axios.post(
        `${import.meta.env.VITE_API_URL}/api/checkins`,
        {
          painLevel,
          moodLevel,
          energyLevel,
          anxietyLevel,
          appetiteLevel,
          sleepLevel,
          symptoms: symptoms.length > 0 ? symptoms : null,
          date: today,
          note: note.trim() || null,
        },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      // The check-in is saved. Starting the flare is a second, separate step:
      // if it fails (or one was started elsewhere meanwhile, a 409) the
      // check-in still stands and the user sees nothing about it.
      if (canStartFlare && startsFlare) {
        try {
          await axios.post(
            `${import.meta.env.VITE_API_URL}/api/flares`,
            { startDate: today },
            { headers: { Authorization: `Bearer ${token}` } },
          );
        } catch (flareErr) {
          console.warn("Couldn't start the flare from the check-in:", flareErr?.response?.status || flareErr?.message);
        }
      }
      track("checkin_completed");
      setStep(8);
    } catch (err) {
      setError(err.response?.data?.error || "Something went wrong. Please try again.");
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  // ── Pieces ──────────────────────────────────────────────────────────────────

  const heading = (style, children) => (
    <h1 id={headingId} ref={headingRef} tabIndex={-1} style={{ ...text(style), outline: "none" }}>{children}</h1>
  );

  const isQuestion = step >= 0 && step <= 6;
  const position = askedSteps.indexOf(step) + 1;
  const showBack = returnToReview || (!prefilled && step > firstStep);

  const topBar = (
    <div style={{ display: "flex", alignItems: "center", gap: space[5], height: size.touch, marginTop: space[5], flexShrink: 0 }}>
      {showBack ? (
        <button
          type="button"
          aria-label="Previous question"
          onClick={() => {
            if (returnToReview) { setReturnToReview(false); setStep(7); }
            else setStep(prevStep(step));
          }}
          style={{
            width: size.iconButton, height: size.iconButton, borderRadius: radius.round, border: "none",
            background: c("card"), color: c("ink"), display: "inline-flex", alignItems: "center", justifyContent: "center",
            cursor: "pointer", flexShrink: 0,
          }}
        >
          <BackChevron />
        </button>
      ) : (
        <span aria-hidden="true" style={{ width: size.iconButton, flexShrink: 0 }} />
      )}
      <div style={{ flex: 1, minWidth: 0 }}>
        {isQuestion && position > 0 ? (
          <div
            role="progressbar"
            aria-label={`Question ${position} of ${askedSteps.length}`}
            aria-valuemin={1}
            aria-valuemax={askedSteps.length}
            aria-valuenow={position}
            style={{ display: "flex", gap: 5 }}
          >
            {askedSteps.map((s, i) => (
              <span key={s} aria-hidden="true" style={{ flex: 1, height: 5, borderRadius: 3, background: i < position ? c("accent") : c("track") }} />
            ))}
          </div>
        ) : null}
      </div>
      <span data-tip="checkin.cancel" style={{ flexShrink: 0 }}>
        <Button kind="text" tone="onBackground" label="Close" onPress={onClose} />
      </span>
    </div>
  );

  // ── Question steps 0–5 ──────────────────────────────────────────────────────

  const questionStep = (key) => {
    const stored = VALUES[key];
    const shown = draft?.step === step ? draft.value : stored;
    const laterStep = step > 2 && step <= 5;
    return {
      body: (
        <div style={{ display: "flex", flexDirection: "column", gap: space[8] }}>
          <div style={{ display: "flex", flexDirection: "column", gap: space[2] }}>
            <p style={text("overline", "ink", { color: m(key) })}>{NAMES[key]}</p>
            {heading("title", QUESTIONS[key])}
          </div>
          <div data-tip="checkin.levels">
            <OptionList
              key={step}
              label={QUESTIONS[key]}
              options={optionsFor(key)}
              value={shown}
              onChange={(level) => chooseMetric(key, level)}
              onPreview={(level) => setDraft({ step, value: level })}
            />
          </div>
          {key === "mood" ? <p style={text("caption", "onBg2")}>{MOOD_NOTE}</p> : null}
        </div>
      ),
      footer: (
        <>
          {stored != null ? <Button kind="primary" footer label="Continue" onPress={() => continueStep(key)} /> : null}
          {key !== "mood" ? (
            <span data-tip={key === "sleep" ? "checkin.skip" : undefined}>
              {/* pain's best answer is "Very Light", so a pain-free moment is "No pain" (null), not a skip */}
              <Button
                kind="text"
                tone="onBackground"
                label={key === "pain" ? "No pain" : "Skip"}
                accessibilityLabel={key === "pain" ? "No pain" : `Skip ${key}`}
                onPress={SKIPS[key]}
              />
            </span>
          ) : null}
          {laterStep && moodLevel != null && !prefilled && !returnToReview ? (
            <Button kind="text" tone="onBackground" label="Skip the rest and review" onPress={skipToReview} />
          ) : null}
        </>
      ),
    };
  };

  // ── Review (step 7) ─────────────────────────────────────────────────────────

  const showSleepRow = sleepLevel !== null || (askSleep && (!prefilled || sleepSkipped));
  const reviewMetrics = [
    ...(showSleepRow ? ["sleep"] : []),
    ...(askPain || painLevel !== null ? ["pain"] : []),
    "mood", "energy", "anxiety", "appetite",
  ];

  const reviewStep = () => (
    <div style={{ display: "flex", flexDirection: "column", gap: space.gap }}>
      <div style={{ display: "flex", flexDirection: "column", gap: space[2], marginBottom: space[2] }}>
        {heading("title", "Does this look right?")}
        <p style={text("secondary", "onBg2")}>
          {prefilled ? "Copied from your last check-in — change anything that's different." : "Tap any line to change it."}
        </p>
      </div>

      {/* Sleep isn't copied. On the day's first check-in, ask it right here
          as one optional block instead of reopening the whole flow. */}
      {prefilled && askSleep && sleepLevel === null && !sleepSkipped && (
        <Card>
          <div style={{ display: "flex", flexDirection: "column", gap: space[5] }}>
            <p style={text("cardTitle")}>How did you sleep?</p>
            <OptionList
              label="How did you sleep?"
              options={optionsFor("sleep")}
              value={draft?.step === "sleep" ? draft.value : sleepLevel}
              onChange={(level) => setSleepLevel(level)}
              onPreview={(level) => setDraft({ step: "sleep", value: level })}
            />
            <Button kind="text" label="Skip" accessibilityLabel="Skip sleep" onPress={() => setSleepSkipped(true)} />
          </div>
        </Card>
      )}

      <ListGroup>
        {reviewMetrics.map((key, i) => {
          const v = VALUES[key];
          const word = v == null ? null : METRIC_LABELS[key][v];
          return (
            <ListRow
              key={key}
              first={i === 0}
              leading={<Dot metric={key} />}
              label={NAMES[key]}
              value={word || key === "pain" ? <span style={{ color: c("ink"), fontWeight: 600 }}>{word ?? "No pain"}</span> : "Skipped"}
              chevron
              accessibilityLabel={`${NAMES[key]}, ${word ? word.toLowerCase() : key === "pain" ? "no pain" : "skipped"}. Change`}
              onPress={onEditMetric(key)}
            />
          );
        })}
      </ListGroup>

      <Card>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: space[5] }}>
          <p style={text("cardTitle")}>Symptoms</p>
          <button
            type="button"
            aria-label="Edit symptoms"
            onClick={() => {
              // the chosen symptoms stay; the picker opens on them and returns to the review
              setReturnToReview(true);
              setStep(6);
            }}
            style={{ ...text("secondary", "accent"), fontWeight: 600, background: "none", border: "none", minHeight: size.touch, minWidth: size.touch, cursor: "pointer" }}
          >
            Edit
          </button>
        </div>
        {symptoms.length > 0 ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: space[3], marginTop: space[3] }}>
            {symptoms.map((s) => <Chip key={s} label={s} />)}
          </div>
        ) : (
          <p style={text("secondary", "ink2")}>None</p>
        )}
      </Card>

      <ListGroup>
        {/* Optional note. Collapsed until asked for — nothing here should read
            as a prompt to explain yourself. */}
        {noteExpanded ? (
          <div style={{ padding: `${space[5]}px ${space[7]}px`, display: "flex", flexDirection: "column", gap: space[2] }}>
            <label htmlFor={noteId} style={text("caption", "ink2")}>Anything else about today?</label>
            <textarea
              id={noteId}
              rows={2}
              maxLength={NOTE_MAX}
              value={note}
              autoFocus
              onChange={(e) => setNote(e.target.value)}
              // one line: Enter must neither break the line nor submit the check-in
              onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
              placeholder="A few words, if you like"
              style={{
                width: "100%", boxSizing: "border-box", padding: `${space[3]}px ${space[5]}px`, borderRadius: radius.button,
                border: `1px solid ${c("control")}`, background: c("bg"), color: c("ink"), fontSize: 16, lineHeight: "21px", resize: "none", font: "inherit",
              }}
            />
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <Button kind="text" label="Remove" accessibilityLabel="Remove note" onPress={() => { setNote(""); setNoteOpen(false); }} />
              {/* only once the limit is near — a counter from the first
                  keystroke would turn a note into a word budget */}
              {note.length >= NOTE_COUNTER_FROM && (
                <span style={text("caption", "ink2")} aria-live="polite">
                  {note.length}/{NOTE_MAX}
                </span>
              )}
            </div>
          </div>
        ) : (
          <ListRow
            first
            label={<span style={{ color: c("accent"), fontWeight: 600 }}>Add a note</span>}
            accessibilityLabel="Add a note to this check-in"
            onPress={() => setNoteOpen(true)}
          />
        )}
        {canStartFlare && (
          // the whole row toggles the box; its name is the title alone, and the
          // help sentence describes it
          <label
            htmlFor="checkin-starts-flare"
            style={{
              display: "flex", alignItems: "center", gap: space[5], minHeight: size.rowTwoLine,
              padding: `${space[3]}px ${space[7]}px`, borderTop: `1px solid ${c("line")}`, cursor: "pointer",
            }}
          >
            <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
              <span id={flareTitleId} style={text("body")}>This is the start of a flare</span>
              <span id="checkin-starts-flare-help" style={text("caption", "ink2")}>
                It&apos;s marked from today. You can end it whenever it eases.
              </span>
            </span>
            <input
              id="checkin-starts-flare"
              type="checkbox"
              checked={startsFlare}
              onChange={(e) => setStartsFlare(e.target.checked)}
              aria-labelledby={flareTitleId}
              aria-describedby="checkin-starts-flare-help"
              style={{ width: 22, height: 22, flexShrink: 0, accentColor: c("accent"), cursor: "pointer" }}
            />
          </label>
        )}
      </ListGroup>
    </div>
  );

  // ── Screens ─────────────────────────────────────────────────────────────────

  let body = null;
  let footer = null;
  if (step >= 0 && step <= 5) {
    ({ body, footer } = questionStep(ORDER[step]));
  } else if (step === 6) {
    body = (
      <div style={{ display: "flex", flexDirection: "column", gap: space[8] }}>
        <div style={{ display: "flex", flexDirection: "column", gap: space[2] }}>
          <p style={text("overline", "accent")}>Symptoms</p>
          {heading("title", "Any symptoms right now?")}
        </div>
        <SymptomPicker
          selected={symptoms}
          onToggle={toggleSymptom}
          search={symptomSearch}
          setSearch={setSymptomSearch}
          recents={recentSymptoms}
          onAddCustom={addCustomSymptom}
          onHide={handleHideSymptom}
          trackingMode={trackingMode}
        />
      </div>
    );
    footer = <Button kind="primary" footer label={symptoms.length > 0 ? "Continue" : "Skip"} onPress={finishSymptoms} />;
  } else if (step === 7) {
    body = reviewStep();
    footer = (
      <>
        {error ? <p role="alert" style={{ ...text("secondary", "caution"), fontWeight: 600, alignSelf: "stretch" }}>{error}</p> : null}
        <Button kind="primary" footer label="Save check-in" busy={submitting} busyLabel="Saving…" onPress={handleSubmit} />
      </>
    );
  } else if (step === 8) {
    body = (
      <div style={{ display: "flex", flexDirection: "column", gap: space[5], textAlign: "center", justifyContent: "center", minHeight: "60dvh" }}>
        {heading("title", affirmation.title)}
        <p style={text("secondary", "onBg2")}>{affirmation.message}</p>
      </div>
    );
    footer = <Button kind="primary" footer label="Done" onPress={() => onComplete()} />;
  }

  const toast = toastMessage ? (
    // A tap anywhere dismisses an ordinary toast at once; the automatic timing
    // is untouched for anyone who does nothing. The tap target is a real button
    // filling the toast, so the keyboard reaches it too. A toast carrying the
    // support link has no such button: it waits for Continue.
    <div
      ref={toastRef}
      role="status"
      style={{
        flex: 1, display: "flex", alignItems: "center", justifyContent: "center",
        opacity: toastVisible ? 1 : 0,
        transition: prefersReducedMotion() ? "none" : "opacity 0.5s",
      }}
    >
      {toastSupport ? (
        <Card style={{ width: "100%" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: space[5], textAlign: "center" }}>
            <p style={text("heading", "ink", { fontWeight: 600 })}>{toastMessage}</p>
            {/* a new tab, so an in-progress check-in is never lost */}
            <a
              href="/support"
              target="_blank"
              rel="noopener noreferrer"
              aria-label={SUPPORT_TOAST_LINK}
              style={{
                display: "flex", alignItems: "center", justifyContent: "center", height: size.button,
                borderRadius: radius.button, background: c("accentSoft"), color: c("accent"),
                fontSize: 16, fontWeight: 600, textDecoration: "none",
              }}
            >
              {SUPPORT_TOAST_LINK}
            </a>
            <Button kind="primary" fill label="Continue" accessibilityLabel="Continue the check-in" onPress={dismissToast} />
          </div>
        </Card>
      ) : (
        <button
          type="button"
          onClick={dismissToast}
          style={{ width: "100%", padding: 0, border: "none", background: "none", cursor: "pointer", font: "inherit", textAlign: "center" }}
        >
          <Card>
            <span style={text("heading", "ink", { fontWeight: 600, display: "block" })}>{toastMessage}</span>
          </Card>
        </button>
      )}
    </div>
  ) : null;

  return (
    <div
      ref={dialogRef}
      className="ui"
      role="dialog"
      aria-modal="true"
      aria-labelledby={toast ? undefined : headingId}
      aria-label={toast ? "Check-in" : undefined}
      tabIndex={-1}
      style={{
        position: "fixed", inset: 0, zIndex: 50, background: c("bg"),
        display: "flex", justifyContent: "center", overflow: "hidden", outline: "none",
      }}
    >
      {step === 8 && <LavenderConfetti />}

      <div
        style={{
          position: "relative", width: "100%", maxWidth: 480, height: "100dvh", boxSizing: "border-box",
          padding: `0 ${space.screen}px`, display: "flex", flexDirection: "column",
        }}
      >
        {toast ?? (
          <>
            {step !== 8 ? topBar : null}
            <div style={{ flex: "1 1 auto", minHeight: 0, overflowY: "auto", padding: `${step === 8 ? space[9] : 36}px 0 ${space[7]}px` }}>
              {body}
            </div>
            <div
              style={{
                flexShrink: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: space[1],
                paddingTop: space[3], paddingBottom: `calc(${space[7]}px + env(safe-area-inset-bottom))`,
              }}
            >
              {footer}
            </div>
          </>
        )}
      </div>

      {tips.show && <TipsOverlay screen="checkin" tipsSeen={tips.tipsSeen} onDone={tips.done} />}
    </div>
  );
}

export default CheckInModal;
