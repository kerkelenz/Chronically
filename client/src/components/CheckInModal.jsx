import { useState, useRef, useEffect } from "react";
import axios from "axios";
import { useAuth } from "../hooks/useAuth";
import { track } from "../lib/analytics";
import LavenderConfetti from "./LavenderConfetti";
import { FiEdit2 } from "react-icons/fi";
import { COMMON_SYMPTOMS, COMMON_MENTAL_SYMPTOMS, SYMPTOM_CATALOG } from "../utils/symptomCatalog";
import { SymptomIcon } from "./SymptomIcon";
import { SUPPORT_TOAST_LINK } from "../utils/supportResources";
import { METRIC_LABELS } from "../utils/metricLabels";
import TipsOverlay from "./TipsOverlay";
import { useScreenTips } from "../lib/tipsStore";
import { AFFIRMATIONS, getTier, getIndividualToast, getComboToast } from "../utils/checkinCopy";

// Mirrors NOTE_MAX in server/lib/checkInNote.js, which is the authority and has
// the test. Both maxLength counts and the server measure the same UTF-16 units,
// so the field cannot hold a note the API would then refuse.
const NOTE_MAX = 280;
// The counter stays hidden until the limit is close; shown from the first
// keystroke it would turn a note into a word budget.
const NOTE_COUNTER_FROM = 240;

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

// Personal symptom picker: the user's recents lead, then a condition-neutral
// default set, with search + add-your-own. Shared by the step-6 flow and the
// step-7 edit path (both route through step 6).
function SymptomPicker({ selected, onToggle, search, setSearch, recents, onAddCustom, onHide, trackingMode = "both" }) {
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

  const chip = (s, removable) => {
    const active = selected.includes(s);
    const color = active ? "#7C6BAE" : "white";
    return (
      <span
        key={s}
        className="inline-flex items-center rounded-full text-sm font-medium"
        style={{
          background: active ? "white" : "rgba(255,255,255,0.18)",
          color,
          border: "1px solid rgba(255,255,255,0.35)",
        }}
      >
        <button
          onClick={() => onToggle(s)}
          className="flex items-center gap-1.5 py-2 hover:opacity-80 transition-opacity"
          style={{ color, paddingLeft: 16, paddingRight: removable ? 6 : 16 }}
        >
          <SymptomIcon name={s} size={16} color={color} />
          {s}
        </button>
        {removable && (
          <button
            onClick={() => onHide(s)}
            aria-label={`Remove ${s} from your symptoms`}
            className="py-2 text-base leading-none hover:opacity-70 transition-opacity"
            style={{ color, paddingLeft: 2, paddingRight: 12 }}
          >
            ×
          </button>
        )}
      </span>
    );
  };

  return (
    <div className="flex flex-col gap-4 w-full">
      <input
        type="text"
        value={search}
        onChange={(e) => setSearch(e.target.value)} aria-label="Search or add a symptom"
        placeholder="Search or add a symptom…"
        className="w-full px-4 py-2.5 rounded-xl text-sm outline-none placeholder-white/40"
        style={{ background: "rgba(255,255,255,0.15)", border: "1px solid rgba(255,255,255,0.3)", color: "white" }}
      />
      {searchingCatalog ? (
        visible.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-center" style={{ color: "rgba(255,255,255,0.6)" }}>
              Results
            </p>
            <div className="flex flex-wrap gap-2 justify-center">
              {yourShown.map((s) => chip(s, recentSet.has(s.toLowerCase())))}
              {commonShown.map((s) => chip(s, false))}
            </div>
          </div>
        )
      ) : (
        <>
          {yourShown.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-center" style={{ color: "rgba(255,255,255,0.6)" }}>
                Your symptoms
              </p>
              <div className="flex flex-wrap gap-2 justify-center">
                {yourShown.map((s) => chip(s, recentSet.has(s.toLowerCase())))}
              </div>
            </div>
          )}
          {commonShown.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-center" style={{ color: "rgba(255,255,255,0.6)" }}>
                Common
              </p>
              <div className="flex flex-wrap gap-2 justify-center">
                {commonShown.map((s) => chip(s, false))}
              </div>
            </div>
          )}
          {mentalShown.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-center" style={{ color: "rgba(255,255,255,0.6)" }}>
                Mood &amp; mind
              </p>
              <div className="flex flex-wrap gap-2 justify-center">
                {mentalShown.map((s) => chip(s, false))}
              </div>
            </div>
          )}
        </>
      )}
      {truncatedFrom > 0 && (
        <p className="text-xs text-center" style={{ color: "rgba(255,255,255,0.55)" }}>
          Showing {commonShown.length} of {truncatedFrom} — keep typing to narrow
        </p>
      )}
      {showAdd && (
        <button
          onClick={() => onAddCustom(q)}
          className="self-center px-4 py-2 rounded-full text-sm font-bold transition-all duration-200 hover:scale-105"
          style={{ background: "rgba(255,255,255,0.18)", color: "white", border: "1px dashed rgba(255,255,255,0.5)" }}
        >
          + Add "{q}"
        </button>
      )}
    </div>
  );
}

function LevelButtons({ labels, selected, onSelect }) {
  return (
    <div className="grid grid-cols-2 gap-3 w-full" data-tip="checkin.levels">
      {[1, 2, 3, 4].map((level) => (
        <button
          key={level}
          onClick={() => onSelect(level)}
          className="py-4 rounded-2xl text-white font-medium transition-all duration-200 hover:scale-105"
          style={{
            background: selected === level ? "white" : "rgba(255,255,255,0.18)",
            color: selected === level ? "#7C6BAE" : "white",
            border: "1px solid rgba(255,255,255,0.35)",
          }}
        >
          {labels[level]}
        </button>
      ))}
      <button
        onClick={() => onSelect(5)}
        className="col-span-2 py-4 rounded-2xl text-white font-medium transition-all duration-200 hover:scale-105"
        style={{
          background: selected === 5 ? "white" : "rgba(255,255,255,0.18)",
          color: selected === 5 ? "#7C6BAE" : "white",
          border: "1px solid rgba(255,255,255,0.35)",
        }}
      >
        {labels[5]}
      </button>
    </div>
  );
}

function ReviewRow({ label, value, labels, onEdit, emptyLabel = "Skipped" }) {
  return (
    <div
      className="w-full p-3 rounded-2xl text-center relative"
      style={{ background: "rgba(255,255,255,0.15)", border: "1px solid rgba(255,255,255,0.3)" }}
    >
      <p className="text-white/60 text-xs mb-1">{label}</p>
      {/* null means not asked or skipped — never a value, never a zero. Pain
          words it as "No pain" so the review echoes the button that set it. */}
      <p className="text-white font-medium">{value == null ? emptyLabel : labels[value]}</p>
      <button aria-label={`Edit ${label}`}
        onClick={onEdit}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-white/50 hover:text-white transition-colors"
      >
        <FiEdit2 size={14} />
      </button>
    </div>
  );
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
  // Steps are indexed in this order, so a metric's step === its index here.
  const ORDER = ["sleep", "pain", "mood", "energy", "anxiety", "appetite"];
  const SETTERS = {
    sleep: setSleepLevel, pain: setPainLevel, mood: setMoodLevel,
    energy: setEnergyLevel, anxiety: setAnxietyLevel, appetite: setAppetiteLevel,
  };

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

  // Skip on the pain step behaves like sleep's: an answer, minus a value.
  // Nothing else is cleared.
  const skipPainStep = () => {
    setPainLevel(null);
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

  // Review-row edit: open that one question, keep every other answer, and come
  // back to the review once it's answered or skipped.
  const onEditMetric = (key) => () => {
    setReturnToReview(true);
    setStep(ORDER.indexOf(key));
  };

  const toggleSymptom = (s) =>
    setSymptoms((prev) => prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]);

  const addCustomSymptom = (text) => {
    let v = text.trim();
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

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden"
      style={{ background: "linear-gradient(160deg, #7C6BAE 0%, #9B8EC4 55%, #C4A8C0 100%)" }}
    >
      <div className="absolute rounded-full opacity-30" style={{ width: "200px", height: "200px", background: "#5C4E8A", filter: "blur(60px)", top: "-50px", left: "-50px" }} />
      <div className="absolute rounded-full opacity-30" style={{ width: "150px", height: "150px", background: "#DEC8DA", filter: "blur(50px)", top: "50px", right: "-30px" }} />
      <div className="absolute rounded-full opacity-30" style={{ width: "180px", height: "180px", background: "#9B8EC4", filter: "blur(55px)", bottom: "80px", left: "20px" }} />
      <div className="absolute rounded-full opacity-30" style={{ width: "130px", height: "130px", background: "#C4A8C0", filter: "blur(45px)", bottom: "-20px", right: "40px" }} />

      {step === 8 && <LavenderConfetti />}

      {tips.show && <TipsOverlay screen="checkin" tipsSeen={tips.tipsSeen} onDone={tips.done} />}

      <div
        className="relative z-10 flex flex-col items-center gap-6 w-full max-w-md px-6"
        style={{ maxHeight: "90vh" }}
      >

        {toastMessage && (
          // A tap anywhere dismisses an ordinary toast at once; the automatic
          // timing is untouched for anyone who does nothing. The tap target is a
          // real button filling the toast, so the keyboard reaches it too. A
          // toast carrying the support link has no such button: it ignores taps
          // on the background and waits for Continue.
          <div
            role="status"
            className="flex items-center justify-center w-full text-center"
            style={{
              opacity: toastVisible ? 1 : 0,
              transition: prefersReducedMotion() ? "none" : "opacity 0.5s",
              minHeight: "260px",
            }}
          >
            <div
              className={toastSupport ? "flex flex-col items-center gap-4 px-2" : "contents"}
            >
              {toastSupport ? (
                <p className="text-white text-base leading-relaxed">{toastMessage}</p>
              ) : (
                <button
                  type="button"
                  onClick={dismissToast}
                  className="flex items-center justify-center w-full self-stretch px-2 cursor-pointer"
                >
                  <span className="text-white text-base leading-relaxed">{toastMessage}</span>
                </button>
              )}
              {toastSupport && (
                /* a new tab, so an in-progress check-in is never lost */
                <a
                  href="/support"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={SUPPORT_TOAST_LINK}
                  className="underline transition-opacity hover:opacity-80"
                  style={{ color: "rgba(255,255,255,0.75)", fontSize: 15, padding: "8px 12px" }}
                >
                  {SUPPORT_TOAST_LINK}
                </a>
              )}
              {toastSupport && (
                <button
                  type="button"
                  onClick={dismissToast}
                  aria-label="Continue the check-in"
                  className="transition-opacity hover:opacity-80"
                  style={{ color: "rgba(255,255,255,0.6)", fontSize: 15, fontWeight: 700, padding: "10px 24px" }}
                >
                  Continue
                </button>
              )}
            </div>
          </div>
        )}

        {!toastMessage && <>

        <div
          className="w-full overflow-y-auto px-3 py-2"
          style={{ flex: "1 1 auto", minHeight: 0 }}
        >

        {/* Step 0 — Sleep (first check-in of the day only) */}
        {step === 0 && (
          <div className="flex flex-col items-center gap-6 w-full">
            <p className="text-white text-2xl font-medium text-center" style={{ fontFamily: "Playfair Display, Georgia, serif" }}>
              How did you sleep?
            </p>
            <LevelButtons
              labels={METRIC_LABELS.sleep}
              selected={sleepLevel}
              onSelect={(level) => chooseMetric("sleep", level)}
            />
            <button
              data-tip="checkin.skip"
              onClick={skipSleepStep}
              className="text-white/50 text-xs hover:text-white/80 transition-colors"
            >
              Skip
            </button>
          </div>
        )}

        {/* Step 1 — Pain */}
        {step === 1 && (
          <div className="flex flex-col items-center gap-6 w-full">
            <p className="text-white text-2xl font-medium text-center" style={{ fontFamily: "Playfair Display, Georgia, serif" }}>
              How is your pain right now?
            </p>
            <LevelButtons
              labels={METRIC_LABELS.pain}
              selected={painLevel}
              onSelect={(level) => chooseMetric("pain", level)}
            />
            <button
              onClick={skipPainStep}
              className="text-white/50 text-xs hover:text-white/80 transition-colors"
            >
              No pain
            </button>
          </div>
        )}

        {/* Step 2 — Mood */}
        {step === 2 && (
          <div className="flex flex-col items-center gap-6 w-full">
            <p className="text-white text-2xl font-medium text-center" style={{ fontFamily: "Playfair Display, Georgia, serif" }}>
              How is your mood right now?
            </p>
            <LevelButtons
              labels={METRIC_LABELS.mood}
              selected={moodLevel}
              onSelect={(level) => chooseMetric("mood", level)}
            />
          </div>
        )}

        {/* Step 3 — Energy */}
        {step === 3 && (
          <div className="flex flex-col items-center gap-6 w-full">
            <p className="text-white text-2xl font-medium text-center" style={{ fontFamily: "Playfair Display, Georgia, serif" }}>
              How is your energy right now?
            </p>
            <LevelButtons
              labels={METRIC_LABELS.energy}
              selected={energyLevel}
              onSelect={(level) => chooseMetric("energy", level)}
            />
            <button
              onClick={() => skipMetricStep("energy")}
              aria-label="Skip energy"
              className="text-white/50 text-xs hover:text-white/80 transition-colors min-h-[44px] px-4"
            >
              Skip
            </button>
          </div>
        )}

        {/* Step 4 — Anxiety */}
        {step === 4 && (
          <div className="flex flex-col items-center gap-6 w-full">
            <p className="text-white text-2xl font-medium text-center" style={{ fontFamily: "Playfair Display, Georgia, serif" }}>
              How is your anxiety right now?
            </p>
            <LevelButtons
              labels={METRIC_LABELS.anxiety}
              selected={anxietyLevel}
              onSelect={(level) => chooseMetric("anxiety", level)}
            />
            <button
              onClick={() => skipMetricStep("anxiety")}
              aria-label="Skip anxiety"
              className="text-white/50 text-xs hover:text-white/80 transition-colors min-h-[44px] px-4"
            >
              Skip
            </button>
          </div>
        )}

        {/* Step 5 — Appetite */}
        {step === 5 && (
          <div className="flex flex-col items-center gap-6 w-full">
            <p className="text-white text-2xl font-medium text-center" style={{ fontFamily: "Playfair Display, Georgia, serif" }}>
              How is your appetite right now?
            </p>
            <LevelButtons
              labels={METRIC_LABELS.appetite}
              selected={appetiteLevel}
              onSelect={(level) => chooseMetric("appetite", level)}
            />
            <button
              onClick={() => skipMetricStep("appetite")}
              aria-label="Skip appetite"
              className="text-white/50 text-xs hover:text-white/80 transition-colors min-h-[44px] px-4"
            >
              Skip
            </button>
          </div>
        )}

        {/* Step 6 — Symptoms */}
        {step === 6 && (
          <div className="flex flex-col items-center gap-6 w-full">
            <p className="text-white text-2xl font-medium text-center" style={{ fontFamily: "Playfair Display, Georgia, serif" }}>
              Any symptoms right now?
            </p>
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
            <button
              onClick={() => {
                if (returnToReview) { setReturnToReview(false); setStep(7); return; }
                const combo = getComboToast(painLevel, moodLevel, energyLevel, anxietyLevel, appetiteLevel, sleepLevel);
                if (combo) showToast(combo);
                setStep(7);
              }}
              className="w-full py-3 rounded-full bg-white font-medium hover:scale-105 transition-all duration-200 shockwave-btn"
              style={{ color: "#7C6BAE" }}
            >
              {symptoms.length > 0 ? "Continue" : "Skip"}
            </button>
          </div>
        )}

        {/* Step 7 — Review & Submit */}
        {step === 7 && (
          <div className="flex flex-col gap-3 w-full">
            {prefilled && (
              <p className="text-white/60 text-xs text-center">
                Copied from your last check-in — change anything that's different.
              </p>
            )}
            {/* Sleep isn't copied. On the day's first check-in, ask it right here
                as one optional row instead of reopening the whole flow. */}
            {prefilled && askSleep && sleepLevel === null && !sleepSkipped && (
              <div
                className="w-full p-3 rounded-2xl flex flex-col gap-3"
                style={{ background: "rgba(255,255,255,0.15)", border: "1px solid rgba(255,255,255,0.3)" }}
              >
                <p className="text-white/60 text-xs">How did you sleep?</p>
                <LevelButtons labels={METRIC_LABELS.sleep} selected={sleepLevel} onSelect={(level) => setSleepLevel(level)} />
                <button
                  onClick={() => setSleepSkipped(true)}
                  className="text-white/50 text-xs hover:text-white/80 transition-colors"
                >
                  Skip
                </button>
              </div>
            )}
            {sleepLevel !== null && (
              <ReviewRow label="Sleep" value={sleepLevel} labels={METRIC_LABELS.sleep} onEdit={onEditMetric("sleep")} />
            )}
            {(askPain || painLevel !== null) && (
              <ReviewRow label="Pain level"     value={painLevel}     labels={METRIC_LABELS.pain}     onEdit={onEditMetric("pain")} emptyLabel="No pain" />
            )}
            <ReviewRow label="Mood level"     value={moodLevel}     labels={METRIC_LABELS.mood}     onEdit={onEditMetric("mood")} />
            <ReviewRow label="Energy level"   value={energyLevel}   labels={METRIC_LABELS.energy}   onEdit={onEditMetric("energy")} />
            <ReviewRow label="Anxiety level"  value={anxietyLevel}  labels={METRIC_LABELS.anxiety}  onEdit={onEditMetric("anxiety")} />
            <ReviewRow label="Appetite level" value={appetiteLevel} labels={METRIC_LABELS.appetite} onEdit={onEditMetric("appetite")} />
            {symptoms.length > 0 ? (
              <div
                className="w-full p-3 rounded-2xl relative"
                style={{ background: "rgba(255,255,255,0.15)", border: "1px solid rgba(255,255,255,0.3)" }}
              >
                <p className="text-white/60 text-xs mb-2">Symptoms</p>
                <div className="flex flex-wrap gap-1">
                  {symptoms.map((s) => (
                    <span key={s} className="flex items-center gap-1 text-xs px-2 py-1 rounded-full text-white" style={{ background: "rgba(255,255,255,0.25)" }}>
                      <SymptomIcon name={s} size={13} color="white" />
                      {s}
                    </span>
                  ))}
                </div>
                <button aria-label="Edit symptoms"
                  onClick={() => {
                    // the chosen symptoms stay; the picker opens on them and
                    // returns to the review
                    setReturnToReview(true);
                    setStep(6);
                  }}
                  className="absolute right-3 top-3 text-white/50 hover:text-white transition-colors"
                >
                  <FiEdit2 size={14} />
                </button>
              </div>
            ) : (
              <button
                onClick={() => { if (prefilled) setReturnToReview(true); setStep(6); }}
                className="text-white/50 text-xs hover:text-white/80 transition-colors text-center"
              >
                + add symptoms
              </button>
            )}

            {/* Optional note. Collapsed until asked for — nothing here should
                read as a prompt to explain yourself. */}
            {noteExpanded ? (
              <div
                className="w-full p-3 rounded-2xl flex flex-col gap-2"
                style={{ background: "rgba(255,255,255,0.15)", border: "1px solid rgba(255,255,255,0.3)" }}
              >
                <label htmlFor="checkin-note" className="text-white/60 text-xs">
                  Anything else about today?
                </label>
                <textarea
                  id="checkin-note"
                  rows={2}
                  maxLength={NOTE_MAX}
                  value={note}
                  autoFocus
                  onChange={(e) => setNote(e.target.value)}
                  // one line: Enter must neither break the line nor submit the check-in
                  onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
                  placeholder="A few words, if you like"
                  className="w-full px-3 py-2 rounded-lg text-sm outline-none resize-none placeholder-white/40"
                  style={{ background: "rgba(255,255,255,0.12)", border: "1px solid rgba(255,255,255,0.25)", color: "white", fontFamily: "Lato, sans-serif" }}
                />
                <div className="flex items-center justify-between">
                  <button
                    onClick={() => { setNote(""); setNoteOpen(false); }}
                    aria-label="Remove note"
                    className="text-white/50 text-xs hover:text-white/80 transition-colors min-h-[44px] px-3 -ml-3 text-left"
                  >
                    Remove
                  </button>
                  {/* only once the limit is near — a counter from the first
                      keystroke would turn a note into a word budget */}
                  {note.length >= NOTE_COUNTER_FROM && (
                    <span className="text-white/60 text-[11px]" aria-live="polite">
                      {note.length}/{NOTE_MAX}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <button
                onClick={() => setNoteOpen(true)}
                aria-label="Add a note to this check-in"
                className="text-white/50 text-xs hover:text-white/80 transition-colors text-center min-h-[44px] px-3"
              >
                + add a note
              </button>
            )}

            {canStartFlare && (
              <div className="w-full text-left">
                <label
                  htmlFor="checkin-starts-flare"
                  className="flex items-center gap-2.5 cursor-pointer"
                  style={{ minHeight: 44 }}
                >
                  <input
                    id="checkin-starts-flare"
                    type="checkbox"
                    checked={startsFlare}
                    onChange={(e) => setStartsFlare(e.target.checked)}
                    aria-describedby="checkin-starts-flare-help"
                    className="w-4 h-4 flex-shrink-0 accent-white cursor-pointer"
                  />
                  <span className="text-sm text-white/85">This is the start of a flare</span>
                </label>
                <p id="checkin-starts-flare-help" className="text-xs text-white/60 -mt-2 pl-[26px]">
                  I'll mark it from today. You can end it whenever it eases.
                </p>
              </div>
            )}

            <button
              onClick={handleSubmit}
              disabled={submitting}
              aria-busy={submitting}
              className="w-full py-3 rounded-full bg-white font-medium hover:scale-105 transition-all duration-200 shockwave-btn disabled:opacity-60 disabled:hover:scale-100"
              style={{ color: "#7C6BAE" }}
            >
              {submitting ? "Saving…" : "Submit Check-in"}
            </button>
            {error && <p className="text-white/85 text-xs text-center">{error}</p>}
          </div>
        )}

        {/* Step 8 — Celebration */}
        {step === 8 && (
          <div className="flex flex-col items-center gap-6 text-center">
            <p className="text-white text-3xl font-medium" style={{ fontFamily: "Playfair Display, Georgia, serif" }}>
              {affirmation.title}
            </p>
            <p className="text-white/80 text-sm">{affirmation.message}</p>
            <button
              onClick={() => onComplete()}
              className="px-8 py-3 rounded-full bg-white font-medium hover:scale-105 transition-all duration-200"
              style={{ color: "#7C6BAE" }}
            >
              Back to Dashboard
            </button>
          </div>
        )}

        </div>

        {step !== 8 && (
          <div className="flex items-center gap-5">
            {(returnToReview || (!prefilled && step > firstStep)) && (
              <button
                onClick={() => {
                  if (returnToReview) { setReturnToReview(false); setStep(7); }
                  else setStep(prevStep(step));
                }}
                className="text-white/50 text-xs hover:text-white/80 transition-colors"
              >
                back
              </button>
            )}
            <button
              data-tip="checkin.cancel"
              onClick={onClose}
              className="text-white/50 text-xs hover:text-white/80 transition-colors"
            >
              cancel
            </button>
          </div>
        )}

        </>}
      </div>
    </div>
  );
}

export default CheckInModal;