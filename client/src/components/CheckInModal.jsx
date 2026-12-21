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

// Mirrors NOTE_MAX in server/lib/checkInNote.js, which is the authority and has
// the test. Both maxLength counts and the server measure the same UTF-16 units,
// so the field cannot hold a note the API would then refuse.
const NOTE_MAX = 280;
// The counter stays hidden until the limit is close; shown from the first
// keystroke it would turn a note into a word budget.
const NOTE_COUNTER_FROM = 240;

const AFFIRMATIONS = [
  { title: "Well done 🌟", message: "You showed up today. That matters." },
  { title: "Check-in complete 🌿", message: "Tracking your health is an act of self-care. Keep going." },
  { title: "You did it ✨", message: "Living with chronic illness takes real strength. You have it." },
  { title: "That took courage 💜", message: "Even on the hard days, you checked in. That's resilience." },
  { title: "Proud of you 🌸", message: "You're paying attention to yourself. That's more powerful than it sounds." },
  { title: "One more day 🌙", message: "Small steps still count. You're here, and that's enough." },
  { title: "You're doing the work 💫", message: "Every check-in adds up. Your future self will thank you." },
  { title: "Be gentle with yourself 🤍", message: "Rest is productive too. You're allowed to take it slow." },
  { title: "You know your body 🌱", message: "This check-in helps you listen. Keep tuning in." },
  { title: "Progress is progress 🌈", message: "It looks different every day. Today's chapter is written." },
  { title: "Take a breath 🕊️", message: "You just took care of yourself. That's worth something." },
  { title: "You're not alone 🫂", message: "Millions of people live with chronic illness. You're tracking, and that's taking charge." },
];


// Only ever called from a handler, never during render. It closes over nothing,
// so module scope is where it belongs — and where the purity rule can see that.
const pickRandom = (arr) => arr[Math.floor(Math.random() * arr.length)];

const getTier = (level) => {
  if (level === 5) return "best";
  if (level === 4) return "highMid";
  if (level === 3) return "mid";
  if (level === 2) return "lowMid";
  return "worst";
};

const TOAST_MESSAGES = {
  best: [
    "That's a good sign. Hold onto this one.",
    "A bright spot in the data. You earned it.",
    "Good days matter. So does noticing them.",
    "This is what progress can look like.",
    "Your body gave you a good one today.",
    "Celebrate the small wins. This is one of them.",
    "Moments like this are worth tracking.",
    "A good reading on a hard journey. Take it in.",
    "This is what a better day feels like. Remember it.",
    "You're doing something right.",
    "Good numbers mean something. This one does too.",
    "Log it, feel it, keep going.",
  ],
  highMid: [
    "That's a solid reading. You're doing okay.",
    "Better than the middle — that counts.",
    "A good direction. Keep going.",
    "Not perfect, but genuinely good.",
    "This is a positive sign. Take it.",
    "Above the line today. That matters.",
    "You're trending in the right direction.",
    "A good reading for a hard journey.",
    "This is worth noticing.",
    "Not every day is great, but this one is pretty good.",
    "High-mid is still high. Take that.",
    "You're holding up well.",
  ],
  mid: [
    "Steady is its own kind of strength.",
    "You're in the middle and still moving. That counts.",
    "Holding the middle ground takes effort too.",
    "Not every day needs to be a high. Mid days matter.",
    "You're managing. That's real.",
    "Staying steady when things are hard is underrated.",
    "Mid readings mean you're still in the fight.",
    "You showed up for a mid day. That's something.",
    "Middle of the road is still moving forward.",
    "Consistent and present. That's worth something.",
    "You're here, you're tracking, you're managing.",
    "A steady day. Steady adds up.",
  ],
  lowMid: [
    "That's a harder reading. You're still tracking it.",
    "Not your best, but you're still here.",
    "Low-mid days are real. So is your resilience.",
    "A tougher reading today. Be kind to yourself.",
    "Harder days deserve acknowledgment. This is yours.",
    "This reading tells a story. You're still writing it.",
    "A difficult marker today. You logged it anyway.",
    "Not where you want to be, but still showing up.",
    "A low-mid day is still a day you're fighting through.",
    "Tough readings are part of the journey too.",
    "You're having a harder moment. That's okay to notice.",
  ],
  worst: {
    pain: [
      "Pain this intense is exhausting. You're still here. 💜",
      "That's a lot to carry. Logging it is an act of courage. 💜",
      "Severe pain days are their own kind of battle. You're fighting it. 💜",
      "Your body is working so hard. So are you. 💜",
      "Pain like this deserves to be acknowledged. We see you. 💜",
      "On days like this, just existing is enough. 💜",
      "This level of pain is real and it's hard. You showed up anyway. 💜",
      "Logging this on a day like today takes strength. 💜",
      "Pain doesn't get the last word. You do. 💜",
      "Even the hardest pain days pass. You'll get through this one. 💜",
      "Your pain is valid. Your strength is real. 💜",
      "You tracked it. That matters more than you know. 💜",
    ],
    mood: [
      "Low days are hard. You showed up anyway. 💜",
      "Even on your darkest days, you matter. 💜",
      "A low mood day doesn't define you. 💜",
      "Feeling this low is exhausting. Be gentle with yourself. 💜",
      "You don't have to feel okay to be worthy of care. 💜",
      "Tracking how you feel on hard days is brave. 💜",
      "Low mood and chronic illness is a heavy combination. You're carrying a lot. 💜",
      "Tomorrow can look different. For now, just breathe. 💜",
      "You noticed. You logged it. That's not nothing. 💜",
      "Hard emotional days deserve the same care as hard pain days. 💜",
      "Even when your mood is low, you're still showing up. 💜",
      "It's okay not to be okay. You're still here. 💜",
    ],
    energy: [
      "Running on empty is its own kind of hard. Rest when you can. 💜",
      "MS fatigue is real and it's brutal. Be gentle with yourself today. 💜",
      "Fatigue this deep isn't laziness. It's your body asking for care. 💜",
      "Low energy days are valid. You're doing your best. 💜",
      "Even exhausted, you checked in. That takes something. 💜",
      "Rest is not giving up. Rest is part of fighting. 💜",
      "Your energy is precious. Protect it today. 💜",
      "Drained days are hard to push through. You don't always have to. 💜",
      "This kind of exhaustion is invisible to most people. We see it. 💜",
      "Logging today even when you're this tired is a quiet kind of strength. 💜",
      "Fatigue is one of the hardest parts of this illness. You're not alone. 💜",
      "Low energy doesn't mean low worth. 💜",
    ],
    anxiety: [
      "Anxiety on top of everything else is a lot. You're handling it. 💜",
      "That level of anxiety is genuinely hard to sit with. You're not alone. 💜",
      "Anxiety and chronic illness feed each other. You're dealing with both. 💜",
      "High anxiety days are exhausting in a way most people don't understand. 💜",
      "You're tracking it. That's already more than most people would do. 💜",
      "Breathe. You're here. You're logging. That's enough for right now. 💜",
      "Anxiety doesn't mean weakness. It means your nervous system is overwhelmed. 💜",
      "You don't have to calm down. You just have to get through today. 💜",
      "High anxiety is hard to carry quietly. You don't have to. 💜",
      "Noticing your anxiety is the first step. You just did that. 💜",
      "This is hard. You're doing it anyway. 💜",
      "Anxiety at this level deserves acknowledgment. Consider this yours. 💜",
    ],
    appetite: [
      "Not being able to eat is its own kind of struggle. Take care of yourself. 💜",
      "A difficult appetite day. Small things still count. 💜",
      "When eating is hard, everything else feels harder too. 💜",
      "Poor appetite is a real symptom, not a choice. Be kind to yourself. 💜",
      "Eat what you can, when you can. No judgment here. 💜",
      "Your body is doing a lot right now. Nourish it however you're able. 💜",
      "Low appetite days are frustrating. You're not alone in that. 💜",
      "You noticed and you logged it. That's self-awareness worth having. 💜",
      "Appetite struggles are real and valid. So are you. 💜",
      "Even small amounts of food count. Every bit helps. 💜",
      "Hard appetite days don't last forever. This one will pass too. 💜",
      "Taking note of how your appetite feels is caring for yourself. 💜",
    ],
    sleep: [
      "Rough night. Be extra kind to yourself today. 💜",
      "Running on empty sleep is so hard. Small steps today. 💜",
      "A sleepless night takes a real toll. You showed up anyway. 💜",
      "Poor sleep makes everything heavier. Go gently today. 💜",
      "Your body missed the rest it needed. Give it grace. 💜",
      "Hard nights drain you in ways others don't see. We see it. 💜",
      "Rest whenever you can today. You've earned it. 💜",
      "A bad night doesn't have to mean a bad day. Take it slow. 💜",
      "Sleep this rough is exhausting. Be patient with yourself. 💜",
      "You made it through the night. That counts for something. 💜",
      "Low sleep on top of everything else is a lot to carry. 💜",
      "Tonight can be different. For now, rest however you can. 💜",
    ],
  },
};

const COMBINED_TOAST_MESSAGES = {
  twoOrMoreWorst: [
    "This is a hard check-in. You did it anyway. 💜",
    "Multiple difficult readings today. That's a lot to carry. 💜",
    "Hard days show up in the data too. This is one of them. 💜",
    "You logged a tough one. That takes something. 💜",
    "Rough check-ins are part of the journey. So is surviving them. 💜",
    "This is a hard day. You're allowed to feel that. 💜",
    "Two hard readings in one check-in. Be gentle with yourself today. 💜",
    "You're tracking even on the bad ones. That's brave. 💜",
    "Hard days logged are hard days witnessed. We see you. 💜",
    "This check-in shows a hard moment. You're still here for it. 💜",
    "When everything feels hard, just getting through counts. 💜",
    "A difficult check-in. Rest when you can. 💜",
  ],
  twoOrMoreLowMid: [
    "A harder check-in today. You tracked it anyway.",
    "Multiple difficult readings. That's a tough day.",
    "Low-mid across a few metrics — be gentle with yourself.",
    "A harder day showing up in the data. You're still here.",
    "Not your easiest check-in. You did it anyway.",
    "Tougher readings today. Rest when you can.",
    "A difficult check-in. You logged it. That matters.",
    "More than one hard reading today. Acknowledge that.",
    "Low-mid days are real and they're hard. So are you.",
    "A tough check-in. Tomorrow can look different.",
    "You're having a harder day. That's allowed.",
    "Multiple low readings today. Be kind to yourself.",
  ],
  threeMid: [
    "A steady check-in. Steady is underrated.",
    "Mid across the board — you're managing. Keep going.",
    "Not every day is a high or a low. This is a keep-going day.",
    "Consistent and steady. That's its own kind of strength.",
    "A middle-of-the-road day. Those count.",
    "Steady days build the foundation for better ones.",
    "You're maintaining. That's not nothing.",
    "Mid readings mean you're managing. Keep going.",
    "Not every day needs to be great. Today just needs to be today.",
    "Stable is a win when you're living with chronic illness.",
    "Holding steady. That takes more than people realize.",
    "A steady check-in. Steady adds up over time.",
  ],
  twoOrMoreHighMid: [
    "A solid check-in. More good than not.",
    "Multiple high readings. That's encouraging.",
    "You're trending well today.",
    "More good than difficult today. Take that.",
    "A positive check-in overall.",
    "High-mid across the board is a good day.",
    "You're doing better than you might think.",
    "Multiple solid readings. That's worth noticing.",
    "A good check-in on a hard journey.",
    "More highs than lows today. Remember that.",
    "You're holding up well across the board.",
    "A solid overall check-in. You're doing okay.",
  ],
  twoOrMoreBest: [
    "Two good ones. That's a genuinely good check-in.",
    "Look at that — multiple good readings. That matters.",
    "A good check-in day. These are worth celebrating.",
    "Your body is giving you good signals right now.",
    "This is what a better day looks like in the data.",
    "Two or more good readings — that's real progress.",
    "Hold onto this. You're doing well right now.",
    "Good check-ins like this are what the journey is for.",
    "Multiple good readings. Take a moment to feel that.",
    "A strong check-in. You deserve to notice it.",
    "Good days deserve to be marked. Consider this one marked.",
    "This is a good moment. You get to have those too.",
  ],
};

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

  const getIndividualToast = (tier, metric) => {
    if (tier === "worst") return pickRandom(TOAST_MESSAGES.worst[metric]);
    return pickRandom(TOAST_MESSAGES[tier]);
  };

  const getComboToast = (pain, mood, energy, anxiety, appetite, sleep) => {
    const tiers = [
      pain     ? getTier(pain)            : null,
      mood     ? getTier(mood)              : null,
      energy   ? getTier(energy)            : null,
      anxiety  ? getTier(anxiety)          : null,
      appetite ? getTier(appetite)          : null,
      sleep    ? getTier(sleep)             : null,
    ].filter(Boolean);

    const count = (t) => tiers.filter((x) => x === t).length;

    if (count("worst") >= 2)   return pickRandom(COMBINED_TOAST_MESSAGES.twoOrMoreWorst);
    if (count("lowMid") >= 2)  return pickRandom(COMBINED_TOAST_MESSAGES.twoOrMoreLowMid);
    if (count("mid") >= 3)     return pickRandom(COMBINED_TOAST_MESSAGES.threeMid);
    if (count("highMid") >= 2) return pickRandom(COMBINED_TOAST_MESSAGES.twoOrMoreHighMid);
    if (count("best") >= 2)    return pickRandom(COMBINED_TOAST_MESSAGES.twoOrMoreBest);
    return null;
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