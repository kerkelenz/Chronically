import { useState, useRef, useEffect, useCallback } from "react";
import {
  View,
  Text,
  Pressable,
  TextInput,
  Animated,
  AccessibilityInfo,
  BackHandler,
} from "react-native";
import { useRouter, useLocalSearchParams, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

// Mirrors NOTE_MAX in server/lib/checkInNote.js, which is the authority and has
// the test. RN's maxLength counts the same UTF-16 units the server measures, so
// the field cannot hold a note the API would then refuse.
const NOTE_MAX = 280;
// The counter stays hidden until the limit is close; shown from the first
// keystroke it would turn a note into a word budget.
const NOTE_COUNTER_FROM = 240;
import LavenderConfetti from "../components/LavenderConfetti";
import TipAnchor from "../components/TipAnchor";
import TipsOverlay from "../components/TipsOverlay";
import { Screen, Card, ListGroup, ListRow, Button, OptionList, Chip } from "../components/ui";
import { useScreenTips } from "../lib/tipsStore";
import { useTipScroll } from "../lib/tipAnchors";
import api from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { track } from "../lib/analytics";
import { consumeDeliberateOpen } from "../lib/checkinNav";
import { METRIC_LABELS } from "../theme/metrics";
import { COMMON_SYMPTOMS, COMMON_MENTAL_SYMPTOMS, SYMPTOM_CATALOG } from "../theme/symptomCatalog";
import {
  AFFIRMATIONS,
  getTier,
  getIndividualToast,
  getComboToast,
} from "../theme/checkinCopy";
import { SUPPORT_TOAST_LINK } from "../theme/supportResources";
import { useTheme, textStyle } from "../theme/useTheme";

// Steps are indexed in this order, so a metric's step === its index here.
// Step 6 is symptoms, 7 the review, 8 the celebration.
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
const FLARE_HELP = "It's marked from today. You can end it whenever it eases.";

// a metric's five answers, best (5) first; the level drives the bar glyph
const optionsFor = (key) => [5, 4, 3, 2, 1].map((v) => ({ value: v, label: METRIC_LABELS[key][v], level: v }));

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

// ── SymptomPicker ─────────────────────────────────────────────────────────────
// Personal symptom picker: the user's recents lead, then a condition-neutral
// default set, with search + add-your-own. Shared by the step-6 flow and the
// step-7 edit path (both route through step 6).

function SymptomPicker({ selected, onToggle, search, setSearch, recents, onAddCustom, onHide, trackingMode = "both" }) {
  const { c, radius, size, space, scheme } = useTheme();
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

  // resting view: the COMMON list; searching (2+ chars): the whole catalog
  const searchingCatalog = qLower.length >= SEARCH_MIN;
  // Resting view is mode-aware; searching always covers the whole catalog
  // whatever the mode — a mode changes what is offered first, never what exists.
  const showCommon = trackingMode !== "mental";
  const showMental = trackingMode !== "physical";
  const commonBase = searchingCatalog
    ? SYMPTOM_CATALOG.map((x) => x.name)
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
  const commonShownSet = new Set(commonShown.map((x) => x.toLowerCase()));
  const mentalShown =
    searchingCatalog || q || !showMental
      ? []
      : COMMON_MENTAL_SYMPTOMS.filter(
          (x) => !yourSet.has(x.toLowerCase()) && !commonShownSet.has(x.toLowerCase()),
        );

  const visible = [...yourShown, ...commonShown, ...mentalShown];
  const showAdd = qLower.length >= SEARCH_MIN && visible.length === 0;

  const renderChip = (s, removable) => (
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
  const section = (title, chips) => (
    <View style={{ gap: space[3] }}>
      <Text style={[textStyle("overline"), { color: c.onBg2 }]}>{title}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[3] }}>{chips}</View>
    </View>
  );

  return (
    <View style={{ gap: space[8] }}>
      <View style={{ gap: space[2] }}>
        <Text style={[textStyle("caption"), { color: c.onBg2 }]}>Search or add a symptom</Text>
        <TextInput
          keyboardAppearance={scheme}
          style={{
            minHeight: size.button,
            borderRadius: radius.button,
            borderWidth: 1,
            borderColor: c.control,
            backgroundColor: c.card,
            paddingHorizontal: space[6],
            color: c.ink,
            fontSize: 16,
          }}
          value={search}
          onChangeText={setSearch}
          placeholder="Search or add a symptom…" accessibilityLabel="Search or add a symptom"
          placeholderTextColor={c.ink2}
          autoCapitalize="none"
          returnKeyType="done"
        />
      </View>
      {searchingCatalog ? (
        visible.length > 0 && section("Results", [
          ...yourShown.map((s) => renderChip(s, recentSet.has(s.toLowerCase()))),
          ...commonShown.map((s) => renderChip(s, false)),
        ])
      ) : (
        <>
          {yourShown.length > 0 && section("Your symptoms", yourShown.map((s) => renderChip(s, recentSet.has(s.toLowerCase()))))}
          {commonShown.length > 0 && section("Common", commonShown.map((s) => renderChip(s, false)))}
          {mentalShown.length > 0 && section("Mood & mind", mentalShown.map((s) => renderChip(s, false)))}
        </>
      )}
      {truncatedFrom > 0 && (
        <Text style={[textStyle("caption"), { color: c.onBg2 }]}>
          Showing {commonShown.length} of {truncatedFrom} — keep typing to narrow
        </Text>
      )}
      {showAdd && <Button kind="soft" label={`+ Add "${q}"`} onPress={() => onAddCustom(q)} />}
    </View>
  );
}

// ── TopBar ────────────────────────────────────────────────────────────────────
// Back (or a spacer), the progress segments on question steps, and Close.

function TopBar({ showBack, onBack, progress, onClose }) {
  const { c, size, space } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", minHeight: size.touch, gap: space[5] }}>
      {showBack ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous question"
          onPress={onBack}
          style={({ pressed }) => ({
            width: size.iconButton,
            height: size.iconButton,
            borderRadius: size.iconButton / 2,
            backgroundColor: c.card,
            alignItems: "center",
            justifyContent: "center",
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <Ionicons name="chevron-back" size={20} color={c.ink} />
        </Pressable>
      ) : (
        <View style={{ width: size.iconButton, height: size.iconButton }} />
      )}
      <View style={{ flex: 1 }}>
        {progress ? (
          // one segment per question asked; the bar reads as one sentence
          <View
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={`Question ${progress.now} of ${progress.total}`}
            accessibilityValue={{ min: 1, max: progress.total, now: progress.now }}
            style={{ flexDirection: "row", gap: 5 }}
          >
            {Array.from({ length: progress.total }, (_, i) => (
              <View
                key={i}
                style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i < progress.now ? c.accent : c.track }}
              />
            ))}
          </View>
        ) : null}
      </View>
      <TipAnchor id="checkin.cancel">
        <Button kind="text" tone="onBackground" label="Close" onPress={onClose} />
      </TipAnchor>
    </View>
  );
}

// ── CheckInScreen ─────────────────────────────────────────────────────────────

export default function CheckInScreen() {
  const router = useRouter();
  const { c, m, radius, size, space, scheme } = useTheme();

  // Sleep is asked only on the first check-in of the day. The launcher passes
  // askSleep=false for a later same-day check-in; default true (skip is always
  // available as the safety valve). Params arrive as strings.
  const { askSleep: askSleepParam, prefill: prefillParam } = useLocalSearchParams();
  const { user } = useAuth();
  const askSleep = askSleepParam !== "false";
  // Pain is skipped entirely for someone tracking their mind — not hidden,
  // just not asked. Profile -> Tracking focus brings it back.
  const trackingMode = user?.trackingMode || "both";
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

  // "Same as last time": the launcher hands us the previous check-in's answers
  // and we open straight on the review step. Sleep is deliberately NOT copied.
  const prefill = (() => {
    if (!prefillParam) return null;
    try { return JSON.parse(prefillParam); } catch { return null; }
  })();
  const prefilled = !!prefill;

  function dismiss() {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)");
  }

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
  // Today's note belongs to today, so it is never copied from the prefill — the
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
  const [submitting, setSubmitting] = useState(false);
  // a second press can land before the busy state renders; only one save goes out
  const submittingRef = useRef(false);
  const [toastMessage, setToastMessage] = useState("");
  // Shown only when the user themselves answered mood or anxiety at its lowest.
  // This responds to an explicit choice — the app never infers a state.
  const [toastSupport, setToastSupport] = useState(false);

  const [affirmation] = useState(
    () => AFFIRMATIONS[Math.floor(Math.random() * AFFIRMATIONS.length)],
  );

  const toastOpacity = useRef(new Animated.Value(0)).current;

  // first-visit tips: a fresh check-in only, on its first question, never
  // under a toast or the confetti — and never over "Same as last time"
  const tipScroll = useTipScroll();
  const tips = useScreenTips("checkin", {
    blocked: prefilled || step !== firstStep || !!toastMessage || step === 8 || submitting,
  });
  const toastTimerRef = useRef(null);
  const toastAnimRef = useRef(null);
  // someone who asked for reduced motion gets no fade: the toast is removed at once
  const reduceMotionRef = useRef(false);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => {
      if (mounted) reduceMotionRef.current = !!v;
    });
    const sub = AccessibilityInfo.addEventListener?.("reduceMotionChanged", (v) => {
      reduceMotionRef.current = !!v;
    });
    return () => {
      mounted = false;
      sub?.remove?.();
    };
  }, []);

  useEffect(() => {
    if (!consumeDeliberateOpen()) {
      router.replace("/(tabs)");
    }
  }, []);

  // is a flare already going? only a clear "no" offers to start one
  useEffect(() => {
    let active = true;
    api
      .get("/api/flares")
      .then((res) => {
        if (active) setCanStartFlare(!(res.data?.flares || []).some((f) => !f.endDate));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // fetch the user's personal recent symptoms; silent-fail to none
  useEffect(() => {
    let active = true;
    api
      .get("/api/checkins/symptoms")
      .then((res) => {
        if (active) setRecentSymptoms((res.data || []).map((r) => r.name));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (toastAnimRef.current) toastAnimRef.current.stop();
    };
  }, []);

  // fade the toast out, then remove it (instantly with reduced motion)
  function hideToast() {
    if (reduceMotionRef.current) {
      toastOpacity.setValue(0);
      setToastMessage("");
      setToastSupport(false);
      return;
    }
    toastAnimRef.current = Animated.timing(toastOpacity, {
      toValue: 0,
      duration: 500,
      useNativeDriver: true,
    });
    toastAnimRef.current.start(({ finished }) => {
      if (finished) {
        setToastMessage("");
        setToastSupport(false);
      }
    });
  }

  function showToast(message, withSupport = false) {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    if (toastAnimRef.current) toastAnimRef.current.stop();

    // Appear instantly (matches web's same-render opacity:1 behavior)
    toastOpacity.setValue(1);
    setToastMessage(message);
    setToastSupport(withSupport);

    // A toast carrying the support link waits for the user instead of expiring.
    // Someone who just reported their lowest mood should not have a lifeline
    // flash past them in two seconds. Every other toast is untouched below.
    if (withSupport) return;

    // After 1500ms, fade out over 500ms then clear — matching web timing exactly
    toastTimerRef.current = setTimeout(hideToast, 1500);
  }

  // Dismissing a toast: the Continue button on a support toast, or a tap on any
  // other. The step underneath has already advanced — the toast is only a
  // curtain — so this just draws it back.
  function dismissToast() {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    if (toastAnimRef.current) toastAnimRef.current.stop();
    hideToast();
  }

  // ── Answer helpers ──────────────────────────────────────────────────────────
  const SETTERS = {
    sleep: setSleepLevel, pain: setPainLevel, mood: setMoodLevel,
    energy: setEnergyLevel, anxiety: setAnxietyLevel, appetite: setAppetiteLevel,
  };
  const VALUES = {
    sleep: sleepLevel, pain: painLevel, mood: moodLevel,
    energy: energyLevel, anxiety: anxietyLevel, appetite: appetiteLevel,
  };

  // Picking a value sets that one answer, shows its toast and moves on — to the
  // review when this was an edit from there, otherwise to the next question.
  // Answers given later in the flow are never touched.
  function chooseMetric(key, level) {
    SETTERS[key](level);
    // the user picked the lowest value for mood or anxiety — offer the door,
    // without changing the toast's copy or its timing
    const offerSupport = level === 1 && (key === "mood" || key === "anxiety");
    showToast(getIndividualToast(getTier(level), key), offerSupport);
    if (returnToReview) {
      setReturnToReview(false);
      setStep(7);
      return;
    }
    setStep(nextStep(ORDER.indexOf(key) + 1));
  }

  // Continue on a step that already holds an answer (came back to it, or from
  // the review): the value stays, no toast, and on to where an answer would go.
  function continueMetric(key) {
    if (returnToReview) {
      setReturnToReview(false);
      setStep(7);
      return;
    }
    setStep(nextStep(ORDER.indexOf(key) + 1));
  }

  // "No pain" is an answer, and the best one there is: it gets the toast a best
  // answer gets. It is stored as null, because the scale stops at "Very Light".
  function chooseNoPain() {
    setPainLevel(null);
    showToast(getIndividualToast("best", "pain"));
    if (returnToReview) {
      setReturnToReview(false);
      setStep(7);
      return;
    }
    setStep(2);
  }

  // Skip on the sleep step behaves like any other answer, minus a value.
  // Nothing else is cleared.
  function skipSleepStep() {
    setSleepLevel(null);
    setSleepSkipped(true);
    if (returnToReview) {
      setReturnToReview(false);
      setStep(7);
      return;
    }
    setStep(nextStep(1));
  }

  // Skip on energy, anxiety or appetite: the answer is null (not asked), with no
  // toast. Mood has no skip — it is the one required answer.
  function skipMetricStep(key) {
    SETTERS[key](null);
    if (returnToReview) {
      setReturnToReview(false);
      setStep(7);
      return;
    }
    setStep(nextStep(ORDER.indexOf(key) + 1));
  }

  const SKIPS = {
    sleep: skipSleepStep,
    pain: chooseNoPain,
    energy: () => skipMetricStep("energy"),
    anxiety: () => skipMetricStep("anxiety"),
    appetite: () => skipMetricStep("appetite"),
  };

  // "Skip the rest and review": once mood is answered, straight to the review.
  // Unanswered metrics stay null, symptoms stay as they are, and no toast.
  function skipToReview() {
    setStep(7);
  }

  // Review-row edit: open that one question, keep every other answer, and come
  // back to the review once it's answered or skipped.
  function onEditMetric(key) {
    return () => {
      setReturnToReview(true);
      setStep(ORDER.indexOf(key));
    };
  }

  function toggleSymptom(s) {
    setSymptoms((prev) =>
      prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s],
    );
  }

  function addCustomSymptom(text) {
    let v = text.trim();
    if (!v) return;
    v = (v.charAt(0).toUpperCase() + v.slice(1)).slice(0, 40);
    setSymptoms((prev) =>
      prev.some((s) => s.toLowerCase() === v.toLowerCase()) ? prev : [...prev, v],
    );
    setSymptomSearch("");
  }

  async function handleHideSymptom(name) {
    const prev = recentSymptoms;
    // optimistic: drop from suggestions + deselect if picked
    setRecentSymptoms((r) => r.filter((x) => x.toLowerCase() !== name.toLowerCase()));
    setSymptoms((sel) => sel.filter((x) => x.toLowerCase() !== name.toLowerCase()));
    try {
      await api.post("/api/checkins/symptoms/hide", { name });
    } catch {
      setRecentSymptoms(prev); // restore on error
    }
  }

  // Leaving the symptoms step: back to the review from an edit, otherwise on to
  // it with the combined toast when the answers earn one.
  function finishSymptoms() {
    if (returnToReview) {
      setReturnToReview(false);
      setStep(7);
      return;
    }
    // "No pain" counts as a best answer here too, when pain was asked
    const painReading = askPain && painLevel === null ? 5 : painLevel;
    const combo = getComboToast(
      painReading,
      moodLevel,
      energyLevel,
      anxietyLevel,
      appetiteLevel,
      sleepLevel,
    );
    if (combo) showToast(combo);
    setStep(7);
  }

  async function handleSubmit() {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setError("");
    setSubmitting(true);
    try {
      const today = new Date().toLocaleDateString("en-CA");
      await api.post("/api/checkins", {
        painLevel,
        moodLevel,
        energyLevel,
        anxietyLevel,
        appetiteLevel,
        sleepLevel,
        symptoms: symptoms.length > 0 ? symptoms : null,
        date: today,
        note: note.trim() || null,
      });
      // The check-in is saved. Starting the flare is a second, separate step:
      // if it fails (or one was started elsewhere meanwhile, a 409) the
      // check-in still stands and the user sees nothing about it.
      if (canStartFlare && startsFlare) {
        try {
          await api.post("/api/flares", { startDate: today });
        } catch (flareErr) {
          console.warn("Couldn't start the flare from the check-in:", flareErr?.response?.status || flareErr?.message);
        }
      }
      track("checkin_completed");
      setStep(8);
    } catch (err) {
      setError(
        err.response?.data?.error || "Something went wrong. Please try again.",
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  // Android hardware back steps back one question instead of leaving the screen:
  // it dismisses an ordinary toast first, then returns to the review from an
  // edit, then goes to the previous question actually shown. Anywhere else (the
  // first question, a pre-filled review, the celebration) the default happens.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        if (toastMessage && !toastSupport) {
          dismissToast();
          return true;
        }
        if (returnToReview) {
          setReturnToReview(false);
          setStep(7);
          return true;
        }
        if (step > firstStep && step < 8 && !prefilled) {
          setStep(prevStep(step));
          return true;
        }
        return false;
      });
      return () => sub.remove();
      // dismissToast/prevStep read only refs and values already listed
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [toastMessage, toastSupport, returnToReview, step, firstStep, prefilled, askPain]),
  );

  // ── Render ──────────────────────────────────────────────────────────────────

  // the back control shows exactly where the old "back" link did
  const showBack = step !== 8 && (returnToReview || (!prefilled && step > firstStep));
  function goBack() {
    if (returnToReview) {
      setReturnToReview(false);
      setStep(7);
    } else setStep(prevStep(step));
  }

  // the question steps this check-in asks, in order: sleep and pain only when
  // asked (or, from a review edit, when the one being changed is among them)
  const askedSteps = [...(askSleep ? [0] : []), ...(askPain ? [1] : []), 2, 3, 4, 5, 6];
  if (step <= 6 && !askedSteps.includes(step)) askedSteps.push(step);
  askedSteps.sort((a, b) => a - b);
  const progress = step <= 6 ? { now: askedSteps.indexOf(step) + 1, total: askedSteps.length } : null;

  const topBar = <TopBar showBack={showBack} onBack={goBack} progress={progress} onClose={dismiss} />;

  const questionBlock = (overline, overlineColor, question) => (
    <View style={{ marginTop: 36 - space.gap, gap: space[2] }}>
      <Text style={[textStyle("overline"), { color: overlineColor }]}>{overline}</Text>
      <Text accessibilityRole="header" style={[textStyle("title"), { color: c.ink }]}>{question}</Text>
    </View>
  );

  let content;
  let footer = null;

  if (step <= 5) {
    const key = ORDER[step];
    const value = VALUES[key];
    content = (
      <>
        {topBar}
        {questionBlock(NAMES[key], m[key], QUESTIONS[key])}
        <TipAnchor id="checkin.levels">
          <OptionList
            label={QUESTIONS[key]}
            options={optionsFor(key)}
            value={value}
            onChange={(level) => chooseMetric(key, level)}
          />
        </TipAnchor>
        {key === "mood" ? (
          <Text style={[textStyle("caption"), { color: c.onBg2 }]}>{MOOD_NOTE}</Text>
        ) : null}
      </>
    );
    // pain's best answer is "Very Light", so a pain-free moment is "No pain" (null), not a skip
    const skip = key !== "mood" ? (
      <Button
        kind="text"
        tone="onBackground"
        fill
        label={key === "pain" ? "No pain" : "Skip"}
        accessibilityLabel={key === "pain" ? "No pain" : `Skip ${key}`}
        onPress={SKIPS[key]}
      />
    ) : null;
    const showSkipRest = moodLevel != null && step > 2 && !prefilled && !returnToReview;
    footer = (
      <>
        {value != null ? (
          <Button kind="primary" footer label="Continue" onPress={() => continueMetric(key)} />
        ) : null}
        {skip && key === "sleep" ? <TipAnchor id="checkin.skip">{skip}</TipAnchor> : skip}
        {showSkipRest ? (
          <Button kind="text" tone="onBackground" fill label="Skip the rest and review" onPress={skipToReview} />
        ) : null}
      </>
    );
  } else if (step === 6) {
    content = (
      <>
        {topBar}
        {questionBlock("Symptoms", c.accent, "Any symptoms right now?")}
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
      </>
    );
    footer = (
      <Button kind="primary" footer label={symptoms.length > 0 ? "Continue" : "Skip"} onPress={finishSymptoms} />
    );
  } else if (step === 7) {
    // one row per metric asked; null is "Skipped" (pain: "No pain"), never a value, never a zero
    const reviewKeys = [
      // sleep when answered, or asked and skipped (a prefilled review asks it inline first)
      ...(sleepLevel !== null || (askSleep && (!prefilled || sleepSkipped)) ? ["sleep"] : []),
      ...(askPain || painLevel !== null ? ["pain"] : []),
      "mood", "energy", "anxiety", "appetite",
    ];
    content = (
      <>
        {topBar}
        <View style={{ marginTop: 36 - space.gap, gap: space[2] }}>
          <Text accessibilityRole="header" style={[textStyle("title"), { color: c.ink }]}>Does this look right?</Text>
          <Text style={[textStyle("secondary"), { color: c.onBg2 }]}>
            {prefilled
              ? "Copied from your last check-in — change anything that's different."
              : "Tap any line to change it."}
          </Text>
        </View>

        {/* Sleep isn't copied. On the day's first check-in, ask it right here
            as one optional question instead of reopening the flow. */}
        {prefilled && askSleep && sleepLevel === null && !sleepSkipped && (
          <Card style={{ gap: space[5] }}>
            <Text style={[textStyle("cardTitle"), { color: c.ink }]}>How did you sleep?</Text>
            <TipAnchor id="checkin.levels">
              <OptionList
                label="How did you sleep?"
                options={optionsFor("sleep")}
                value={sleepLevel}
                onChange={(level) => setSleepLevel(level)}
              />
            </TipAnchor>
            <Button kind="text" fill label="Skip" accessibilityLabel="Skip sleep" onPress={() => setSleepSkipped(true)} />
          </Card>
        )}

        <ListGroup>
          {reviewKeys.map((key, i) => {
            const v = VALUES[key];
            const word = v == null ? null : METRIC_LABELS[key][v];
            return (
              <ListRow
                key={key}
                first={i === 0}
                label={NAMES[key]}
                leading={<View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: m[key] }} />}
                trailing={
                  <Text
                    style={[
                      textStyle("secondary"),
                      word || key === "pain" ? { color: c.ink, fontWeight: "600" } : { color: c.ink2, fontWeight: "400" },
                    ]}
                  >
                    {word ?? (key === "pain" ? "No pain" : "Skipped")}
                  </Text>
                }
                chevron
                accessibilityLabel={`${NAMES[key]}, ${word ? word.toLowerCase() : key === "pain" ? "no pain" : "skipped"}. Change`}
                onPress={onEditMetric(key)}
              />
            );
          })}
        </ListGroup>

        <Card style={{ gap: space[5] }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text accessibilityRole="header" style={[textStyle("cardTitle"), { color: c.ink }]}>Symptoms</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Edit symptoms"
              onPress={() => {
                // the chosen symptoms stay; the picker opens on them and
                // returns to the review
                setReturnToReview(true);
                setStep(6);
              }}
              style={{ minHeight: size.touch, minWidth: size.touch, justifyContent: "center", alignItems: "flex-end" }}
            >
              <Text style={[textStyle("secondary"), { color: c.accent, fontWeight: "600" }]}>Edit</Text>
            </Pressable>
          </View>
          {symptoms.length > 0 ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[3] }}>
              {symptoms.map((s) => <Chip key={s} label={s} />)}
            </View>
          ) : (
            <Text style={[textStyle("secondary"), { color: c.ink2 }]}>None</Text>
          )}
        </Card>

        {/* Optional note. Collapsed until asked for — nothing here should read
            as a prompt to explain yourself. */}
        <ListGroup>
          {noteExpanded ? (
            <View style={{ padding: space[7], gap: space[3] }}>
              <Text style={[textStyle("caption"), { color: c.ink2 }]}>Anything else about today?</Text>
              <TextInput
                keyboardAppearance={scheme}
                style={{
                  minHeight: 88,
                  borderRadius: radius.button,
                  borderWidth: 1,
                  borderColor: c.control,
                  backgroundColor: c.bg,
                  paddingHorizontal: space[6],
                  paddingVertical: space[5],
                  color: c.ink,
                  fontSize: 16,
                  textAlignVertical: "top",
                }}
                value={note}
                onChangeText={setNote}
                multiline
                maxLength={NOTE_MAX}
                blurOnSubmit
                returnKeyType="done"
                autoFocus
                placeholder="A few words, if you like"
                placeholderTextColor={c.ink2}
                accessibilityLabel="Anything else about today?"
              />
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <Pressable
                  onPress={() => { setNote(""); setNoteOpen(false); }}
                  accessibilityRole="button"
                  accessibilityLabel="Remove note"
                  style={{ minHeight: size.touch, justifyContent: "center" }}
                >
                  <Text style={[textStyle("secondary"), { color: c.accent, fontWeight: "600" }]}>Remove</Text>
                </Pressable>
                {/* only once the limit is near — a counter from the first
                    keystroke would turn a note into a budget */}
                {note.length >= NOTE_COUNTER_FROM ? (
                  <Text style={[textStyle("caption"), { color: c.ink2 }]} accessibilityLiveRegion="polite">
                    {note.length}/{NOTE_MAX}
                  </Text>
                ) : null}
              </View>
            </View>
          ) : (
            <Pressable
              onPress={() => setNoteOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Add a note to this check-in"
              style={({ pressed }) => ({
                minHeight: size.row,
                justifyContent: "center",
                paddingHorizontal: space[7],
                backgroundColor: pressed ? c.bg : "transparent",
              })}
            >
              <Text style={[textStyle("body"), { color: c.accent }]}>Add a note</Text>
            </Pressable>
          )}

          {canStartFlare ? (
            <Pressable
              onPress={() => setStartsFlare((v) => !v)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: startsFlare }}
              accessibilityLabel="This is the start of a flare"
              accessibilityHint={FLARE_HELP}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: space[5],
                minHeight: size.rowTwoLine,
                paddingVertical: space[3],
                paddingHorizontal: space[7],
                borderTopWidth: 1,
                borderTopColor: c.line,
                backgroundColor: pressed ? c.bg : "transparent",
              })}
            >
              <View style={{ flex: 1 }}>
                <Text style={[textStyle("body"), { color: c.ink }]}>This is the start of a flare</Text>
                <Text style={[textStyle("caption"), { color: c.ink2 }]}>{FLARE_HELP}</Text>
              </View>
              <View
                style={{
                  width: size.radio,
                  height: size.radio,
                  borderRadius: 6,
                  borderWidth: startsFlare ? 0 : 2,
                  borderColor: c.control,
                  backgroundColor: startsFlare ? c.accent : "transparent",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {startsFlare ? <Ionicons name="checkmark" size={16} color={c.onAccent} /> : null}
              </View>
            </Pressable>
          ) : null}
        </ListGroup>
      </>
    );
    footer = (
      <>
        {error ? (
          <Text accessibilityRole="alert" style={[textStyle("secondary"), { color: c.caution, fontWeight: "600" }]}>
            {error}
          </Text>
        ) : null}
        <Button kind="primary" footer label="Save check-in" busy={submitting} busyLabel="Saving…" onPress={handleSubmit} />
      </>
    );
  } else {
    // step 8: the celebration
    content = (
      <View style={{ flex: 1, justifyContent: "center", gap: space[5] }}>
        <Text accessibilityRole="header" style={[textStyle("title"), { color: c.ink, textAlign: "center" }]}>
          {affirmation.title}
        </Text>
        <Text style={[textStyle("secondary"), { color: c.onBg2, textAlign: "center" }]}>{affirmation.message}</Text>
      </View>
    );
    footer = <Button kind="primary" footer label="Done" onPress={dismiss} />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {toastMessage ? (
        // The toast replaces the step content. A tap anywhere dismisses an
        // ordinary toast at once; the automatic timing is untouched for anyone
        // who does nothing. A toast carrying the support link ignores taps on
        // the background and waits for Continue.
        <Screen scroll={false}>
          <Pressable
            style={{ flex: 1 }}
            onPress={toastSupport ? undefined : dismissToast}
            disabled={toastSupport}
            accessible={!toastSupport}
            accessibilityLiveRegion="polite"
            accessibilityHint={toastSupport ? undefined : "Tap to continue"}
          >
            <Animated.View style={{ flex: 1, justifyContent: "center", opacity: toastOpacity }}>
              <Card style={{ gap: space[7] }}>
                <Text style={[textStyle("heading"), { color: c.ink, fontWeight: "600", textAlign: "center" }]}>
                  {toastMessage}
                </Text>
                {toastSupport ? (
                  <View style={{ gap: space[3] }}>
                    <Button
                      kind="soft"
                      fill
                      label={SUPPORT_TOAST_LINK}
                      accessibilityRole="link"
                      onPress={() => router.push("/support")}
                    />
                    <Button
                      kind="primary"
                      fill
                      label="Continue"
                      accessibilityLabel="Continue the check-in"
                      onPress={dismissToast}
                    />
                  </View>
                ) : null}
              </Card>
            </Animated.View>
          </Pressable>
        </Screen>
      ) : (
        <Screen scrollRef={tipScroll.scrollRef} onScroll={tipScroll.onScroll} footer={footer}>
          {content}
        </Screen>
      )}
      {step === 8 && <LavenderConfetti />}
      {tips.show && (
        <TipsOverlay screen="checkin" tipsSeen={tips.tipsSeen} onDone={tips.done} scroll={tipScroll} bottomInset={0} />
      )}
    </View>
  );
}
