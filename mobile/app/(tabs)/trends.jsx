import { useCallback, useRef, useState } from "react";
import { View, Text, ActivityIndicator, RefreshControl, useWindowDimensions } from "react-native";
import { useFocusEffect } from "expo-router";
import MetricsLineChart, { CHART_METRICS } from "../../components/MetricsLineChart";
import AdherenceBars from "../../components/AdherenceBars";
import AdherenceLineChart from "../../components/AdherenceLineChart";
import api from "../../lib/api";
import FlaresSheet from "../../components/FlaresSheet";
import { adherenceStats, describeChange } from "../../theme/medications";
import { formatFlareRange, localToday } from "../../theme/flareHelpers";
import {
  TREND_RANGES, DEFAULT_RANGE_DAYS, COMPARE_METRICS, rangeWindow, buildAnnotations,
  dayIndex, formatComparison, comparisonTitle, comparisonFootnote, emptyRangeText,
  COMPARISON_CAPTION, COMPARISON_NONE,
} from "../../theme/trendHelpers";
import TipAnchor from "../../components/TipAnchor";
import TipsOverlay from "../../components/TipsOverlay";
import { useScreenTips } from "../../lib/tipsStore";
import { useAuth } from "../../context/AuthContext";
import { useDoctorReport } from "../../lib/useDoctorReport";
import ReportOptionsSheet from "../../components/ReportOptionsSheet";
import { useTipScroll } from "../../lib/tipAnchors";
import {
  Screen, LargeTitle, Card, ListGroup, ListRow, SectionHeading, Button, SegmentedControl, Chip,
} from "../../components/ui";
import { useTheme, textStyle } from "../../theme/useTheme";

// Adherence via the shared computed-missed engine math, so the charts, the
// cabinet dots, and the doctor report can never disagree. Follows the range.
function getAdherenceView(medications, medLogs, win) {
  const todayStr = localToday();
  const stats = adherenceStats(medications, medLogs, win.startDate, win.endDate, todayStr);
  const medAdherence = stats.perMed
    .filter((m) => m.expected > 0)
    .map((m) => ({ name: m.name, adherence: m.pct, taken: m.taken, scheduled: m.expected }));
  const dailyAdherence = stats.perDay
    .filter((d) => d.expected > 0)
    .map((d) => ({
      date: d.date,
      percentage: Math.round((d.taken / d.expected) * 100),
      taken: d.taken,
      scheduled: d.expected,
    }));
  return { medAdherence, dailyAdherence };
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const oneDp = (v) => (typeof v === "number" ? v.toFixed(1) : "—");
const plural = (n, word) => `${n} ${n === 1 ? word : `${word}s`}`;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// "Nov 27", split from the string itself (never new Date(ymd), which reads UTC)
const monDay = (ymd) => {
  const [, m, d] = String(ymd).split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}`;
};
const rangeTitle = (win) => (win.days === 365 ? "Last 12 months" : `${monDay(win.startDate)} to ${monDay(win.endDate)}`);

// A pattern card's family, in plain words, and the metric it concerns when it
// concerns one (that metric's colour; otherwise the accent). From what the
// server sends; the cards themselves are unchanged.
const FAMILY_WORDS = { weekday: "Weekdays", adherence: "Medications", spoons: "Spoons", weather: "Weather", sleep: "Sleep" };
function patternFamily(card) {
  if (card.family === "symptom") {
    const metric = String(card.id || "").split("-").pop();
    if (CHART_METRICS.includes(metric)) return { word: cap(metric), metric };
    return { word: "Symptoms", metric: null };
  }
  if (card.family === "sleep") return { word: "Sleep", metric: "sleep" };
  return { word: FAMILY_WORDS[card.family] || null, metric: null };
}

// ── Screen ────────────────────────────────────────────────────────────────────

export default function TrendsScreen() {
  const { width } = useWindowDimensions();
  const { user } = useAuth();
  const { c, m, space } = useTheme();
  // the doctor report, the same export as Appointments
  const {
    exporting, exportError, customizeOpen, openCustomize, closeCustomize, customizeKey, reportPrefs, exportWith,
  } = useDoctorReport({ username: user?.username });
  // "Your flares" lists every flare, whatever the range; the chart's bands come
  // from the ranged fetch in load().
  const [flares, setFlares] = useState([]);
  const [showFlares, setShowFlares] = useState(false);
  const [medications, setMedications] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [rangeDays, setRangeDays] = useState(DEFAULT_RANGE_DAYS);
  // everything that belongs to one window, replaced together so the chart
  // never mixes one range's rows with another's annotations
  const [view, setView] = useState(null);
  const [loading, setLoading] = useState(true);
  const [switching, setSwitching] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [insights, setInsights] = useState(null);
  // the chart shows every metric by default; at least one stays on
  const [selected, setSelected] = useState(CHART_METRICS);
  const requestId = useRef(0);
  const rangeRef = useRef(DEFAULT_RANGE_DAYS);
  const hasViewRef = useRef(false);
  const tipScroll = useTipScroll();
  const tips = useScreenTips("trends", { blocked: loading || showFlares || customizeOpen });

  async function fetchFlares() {
    try {
      const r = await api.get("/api/flares");
      setFlares(r.data.flares || []);
    } catch {
      // a bonus list; never turn the screen into an error state over it
    }
  }

  /**
   * The one loader — focus, pull-to-refresh and every range change. One window
   * drives every ranged fetch; a response that lands after a newer request is
   * dropped, so 7 → 365 → 7 ends on 7. A failed summary keeps the last view;
   * the annotation fetches fail silently.
   */
  async function load(days, { withStatic = false } = {}) {
    const id = ++requestId.current;
    const win = rangeWindow(localToday(), days);
    const q = `startDate=${win.startDate}&endDate=${win.endDate}`;
    if (withStatic) {
      // Insights fetch is independent + silent-fail: on error the section hides
      api.get("/api/insights").then((r) => setInsights(r.data)).catch(() => setInsights(null));
      api.get("/api/medications").then((r) => setMedications(r.data.medications || [])).catch(() => {});
      api.get("/api/appointments").then((r) => setAppointments(r.data.appointments || [])).catch(() => {});
      // every flare, for "Your flares" and its count this year
      fetchFlares();
    }
    const [summary, rangeFlares, changes, logs] = await Promise.all([
      api.get(`/api/trends/summary?${q}`).then((r) => r.data).catch(() => null),
      api.get(`/api/flares?${q}`).then((r) => r.data.flares || []).catch(() => []),
      api.get(`/api/medications/changes?${q}`).then((r) => r.data.changes || []).catch(() => []),
      api.get(`/api/medications/logs?${q}`).then((r) => r.data.logs || []).catch(() => null),
    ]);
    if (id !== requestId.current) return;
    if (summary) {
      hasViewRef.current = true;
      setView({ win, summary, rangeFlares, changes, logs });
      setError(null);
    } else if (!hasViewRef.current) {
      // only when there is nothing to show; a failed switch keeps the last view
      setError("Could not load your data. Pull down to try again.");
    }
    setLoading(false);
    setSwitching(false);
  }

  useFocusEffect(
    useCallback(() => {
      load(rangeRef.current, { withStatic: true });
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])
  );

  async function onRefresh() {
    setRefreshing(true);
    await load(rangeRef.current, { withStatic: true });
    setRefreshing(false);
  }

  const chooseRange = (days) => {
    if (days === rangeDays) return;
    rangeRef.current = days;
    setRangeDays(days);
    setSwitching(true);
    load(days);
  };

  // ── Derived ───────────────────────────────────────────────────────────────

  // screen padding × 2 + card padding × 2 = 32 + 32
  const chartWidth = width - 64;
  const hasActiveMeds = medications.some((med) => med.active);
  const win = view?.win;
  const summary = view?.summary;
  const rows = summary ? summary.days.map((d) => ({ ...d, x: dayIndex(win.startDate, d.date) })) : [];
  const annotations = view
    ? buildAnnotations({
      window: win,
      flares: view.rangeFlares,
      changes: view.changes,
      appointments,
      describeChange,
      formatFlareRange,
      todayYmd: localToday(),
    })
    : { bands: [], markers: [] };
  const comparable = summary ? COMPARE_METRICS.filter((k) => summary.comparison[k]?.comparable) : [];
  const notComparable = summary ? COMPARE_METRICS.filter((k) => !summary.comparison[k]?.comparable) : [];
  const adherence = view && view.logs ? getAdherenceView(medications, view.logs, win) : null;

  // a day counts when it has any answer at all
  const daysWithCheckIns = rows.filter((r) => CHART_METRICS.some((k) => r[k] != null)).length;
  // a toggle only for a metric with something to draw in this range
  const withData = CHART_METRICS.filter((k) => rows.some((r) => r[k] != null));
  const shownRaw = selected.filter((k) => withData.includes(k));
  // a new range may not have what was left switched on: show everything it has
  const shown = shownRaw.length ? shownRaw : withData;
  const toggleMetric = (k) => {
    if (shown.includes(k)) {
      if (shown.length === 1) return; // the last one stays on
      setSelected(shown.filter((x) => x !== k));
    } else {
      setSelected(CHART_METRICS.filter((x) => x === k || shown.includes(x)));
    }
  };

  const thisYear = localToday().slice(0, 4);
  const flaresThisYear = flares.filter((f) => String(f.startDate).slice(0, 4) === thisYear).length;
  const topSymptoms = summary?.topSymptoms || [];

  const footnote = (text) => (
    <Text style={[textStyle("footnote"), { color: c.ink2 }]}>{text}</Text>
  );
  // a footnote sitting directly on the screen background, not in a card (docs/DESIGN.md)
  const bgFootnote = (text) => (
    <Text style={[textStyle("footnote"), { color: c.onBg2 }]}>{text}</Text>
  );
  const dot = (metric) => (
    <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: metric ? m[metric] : c.accent }} />
  );

  // ── Loading ───────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <Screen scroll={false} wash>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: space[5] }}>
          <ActivityIndicator size="large" color={c.onBgLink} />
          <Text style={[textStyle("body"), { color: c.ink }]}>Loading your trends…</Text>
          <Text style={[textStyle("footnote"), { color: c.onBg2, textAlign: "center" }]}>
            The server may take a moment to wake up.
          </Text>
        </View>
      </Screen>
    );
  }

  // ── Main ──────────────────────────────────────────────────────────────────

  return (
    <>
      <Screen
        wash
        scrollRef={tipScroll.scrollRef}
        onScroll={tipScroll.onScroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.onBgLink} colors={[c.onBgLink]} />}
      >
        <LargeTitle title="Trends" />

        <TipAnchor id="trends.range">
          <SegmentedControl
            label="Time range"
            options={TREND_RANGES.map((r) => ({ value: r.days, label: r.label }))}
            value={rangeDays}
            onChange={chooseRange}
          />
        </TipAnchor>

        {error ? (
          <Card>
            <Text style={[textStyle("secondary"), { color: c.ink3, marginBottom: space[5] }]}>{error}</Text>
            <Button kind="soft" label="Retry" onPress={onRefresh} />
          </Card>
        ) : null}

        {/* ── Chart, then the comparison — dimmed together while switching ── */}
        {summary && !summary.everLogged ? (
          <Card>
            <Text style={[textStyle("secondary"), { color: c.ink2 }]}>
              Nothing to chart yet. Your trends appear here after your first check-in.
            </Text>
          </Card>
        ) : summary ? (
          <View style={{ opacity: switching ? 0.55 : 1, gap: space.gap }}>
            <TipAnchor id="trends.chart">
              <Card>
                <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: space[5], flexWrap: "wrap" }}>
                  <Text style={[textStyle("cardTitle"), { color: c.ink }]}>{rangeTitle(win)}</Text>
                  {footnote(`${plural(daysWithCheckIns, "day")} with check-ins`)}
                </View>
                {rows.length === 0 ? (
                  <Text style={[textStyle("secondary"), { color: c.ink2, marginTop: space[5] }]}>{emptyRangeText(win.days)}</Text>
                ) : (
                  <>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[3], marginVertical: space[5] }}>
                      {withData.map((k) => (
                        <Chip
                          key={k}
                          variant="metric"
                          label={cap(k)}
                          swatchColor={m[k]}
                          selected={shown.includes(k)}
                          onPress={() => toggleMetric(k)}
                        />
                      ))}
                    </View>
                    <MetricsLineChart
                      data={rows}
                      width={chartWidth}
                      win={win}
                      bands={annotations.bands}
                      markers={annotations.markers}
                      shown={shown}
                    />
                    <View style={{ marginTop: space[3] }}>
                      {footnote("Higher on the chart is a better day, for every measure.")}
                    </View>
                  </>
                )}
              </Card>
            </TipAnchor>

            {/* ── Period comparison — numbers and day counts only ─────────── */}
            {rows.length > 0 ? (
              <ListGroup>
                <View style={{ paddingHorizontal: space[7], paddingTop: space[6], paddingBottom: space[3] }}>
                  <Text accessibilityRole="header" style={[textStyle("cardTitle"), { color: c.ink }]}>{comparisonTitle(win.days)}</Text>
                  {footnote(COMPARISON_CAPTION)}
                </View>
                {comparable.length === 0 ? (
                  <View style={{ paddingHorizontal: space[7], paddingBottom: space[6] }}>
                    <Text style={[textStyle("secondary"), { color: c.ink3 }]}>{COMPARISON_NONE}</Text>
                  </View>
                ) : (
                  <>
                    {comparable.map((k) => {
                      const row = summary.comparison[k];
                      return (
                        <ListRow
                          key={k}
                          leading={dot(k)}
                          label={cap(k)}
                          accessibilityLabel={formatComparison(cap(k), row, win.days)}
                          trailing={
                            <View style={{ alignItems: "flex-end" }}>
                              <Text style={[textStyle("secondary"), { color: c.ink, fontWeight: "600" }]}>
                                {`${oneDp(row.current.mean)} vs ${oneDp(row.previous.mean)}`}
                              </Text>
                              {footnote(`${row.current.days} vs ${row.previous.days} days logged`)}
                            </View>
                          }
                        />
                      );
                    })}
                    {notComparable.length > 0 ? (
                      <View style={{ paddingHorizontal: space[7], paddingVertical: space[5], borderTopWidth: 1, borderTopColor: c.line }}>
                        {footnote(comparisonFootnote(notComparable))}
                      </View>
                    ) : null}
                  </>
                )}
              </ListGroup>
            ) : null}
          </View>
        ) : null}

        {/* ── Flares and the doctor report ───────────────────────────────── */}
        <View style={{ gap: space[2] }}>
          <ListGroup>
            <TipAnchor id="trends.flares">
              <ListRow
                first
                label="Your flares"
                value={flaresThisYear > 0 ? `${flaresThisYear} this year` : undefined}
                chevron
                accessibilityLabel={flaresThisYear > 0 ? `Your flares, ${flaresThisYear} this year` : "Your flares"}
                onPress={() => { fetchFlares(); setShowFlares(true); }}
              />
            </TipAnchor>
            <ListRow
              label="Doctor report"
              value={exporting ? "Preparing…" : undefined}
              chevron
              accessibilityLabel={exporting ? "Doctor report, preparing" : "Doctor report"}
              onPress={exporting ? undefined : openCustomize}
            />
          </ListGroup>
          {exportError ? (
            <Text style={[textStyle("caption"), { color: c.caution, fontWeight: "600", paddingHorizontal: space[7] }]} accessibilityLiveRegion="polite">
              Failed to prepare report. Please try again.
            </Text>
          ) : null}
        </View>

        {/* ── Patterns ───────────────────────────────────────────────────── */}
        {insights ? (
          <TipAnchor id="trends.insights">
            <View style={{ gap: space.gap }}>
              <SectionHeading title="Patterns" />
              {insights.cards.length > 0 ? (
                insights.cards.map((card, i) => {
                  const fam = patternFamily(card);
                  return (
                    <TipAnchor key={card.id} id={i === 0 ? "trends.insightCard" : null}>
                      <Card>
                        {fam.word ? (
                          <Text style={[textStyle("overline"), { color: fam.metric ? m[fam.metric] : c.accent }]}>{fam.word}</Text>
                        ) : null}
                        <Text style={[textStyle("cardTitle"), { color: c.ink, marginTop: space[1] }]}>{card.headline}</Text>
                        <Text style={[textStyle("secondary"), { color: c.ink3, marginTop: space[2] }]}>{card.body}</Text>
                        <Text style={[textStyle("caption"), { color: c.ink2, marginTop: space[3] }]}>{card.evidence}</Text>
                      </Card>
                    </TipAnchor>
                  );
                })
              ) : (
                <Card>
                  <Text style={[textStyle("secondary"), { color: c.ink3 }]}>{insights.meta.message}</Text>
                </Card>
              )}
              {insights.cards.length > 0 ? bgFootnote("Patterns from your own check-ins, not medical advice.") : null}
              {insights.meta.sleepHint ? bgFootnote("Answering the sleep question unlocks sleep insights.") : null}
            </View>
          </TipAnchor>
        ) : null}

        {/* ── Most logged symptoms, in the selected range ────────────────── */}
        {topSymptoms.length > 0 ? (
          <View style={{ gap: space.gap, opacity: switching ? 0.55 : 1 }}>
            <SectionHeading title="Most logged symptoms" />
            <View style={{ gap: space[2] }}>
              <ListGroup>
                {topSymptoms.map((s, i) => (
                  <ListRow key={s.name} first={i === 0} label={s.name} value={`on ${plural(s.days, "day")}`} />
                ))}
              </ListGroup>
              <View style={{ paddingHorizontal: space[7] }}>
                {bgFootnote("Counted once per day, in the selected range.")}
              </View>
            </View>
          </View>
        ) : null}

        {/* ── Medications — follows the range, no markers ────────────────── */}
        {adherence && hasActiveMeds ? (
          <View style={{ gap: space.gap, opacity: switching ? 0.55 : 1 }}>
            <SectionHeading title="Medications" />
            {adherence.medAdherence.length === 0 ? (
              <Card>
                <Text style={[textStyle("secondary"), { color: c.ink2 }]}>No medication data for this period.</Text>
              </Card>
            ) : (
              <>
                <Card>
                  <Text style={[textStyle("cardTitle"), { color: c.ink, marginBottom: space[6] }]}>Adherence by medication</Text>
                  <AdherenceBars data={adherence.medAdherence} />
                </Card>
                {adherence.dailyAdherence.length > 1 ? (
                  <Card>
                    <Text style={[textStyle("cardTitle"), { color: c.ink, marginBottom: space[6] }]}>Daily adherence trend</Text>
                    <AdherenceLineChart data={adherence.dailyAdherence} width={chartWidth} />
                  </Card>
                ) : null}
              </>
            )}
          </View>
        ) : null}
      </Screen>

      {tips.show && (
        <TipsOverlay screen="trends" tipsSeen={tips.tipsSeen} onDone={tips.done} scroll={tipScroll} />
      )}

      <ReportOptionsSheet
        key={customizeKey}
        visible={customizeOpen}
        prefs={reportPrefs}
        onClose={closeCustomize}
        onExport={(options) => {
          closeCustomize();
          exportWith(options);
        }}
      />

      {showFlares ? (
        <FlaresSheet
          visible
          mode="list"
          flares={flares}
          onClose={() => setShowFlares(false)}
          onChanged={() => { fetchFlares(); load(rangeRef.current); }}
        />
      ) : null}
    </>
  );
}
