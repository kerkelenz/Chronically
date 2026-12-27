import { useState, useEffect, useRef } from "react";
import axios from "axios";
import { useAuth } from "../hooks/useAuth";
import FlaresModal from "../components/FlaresModal";
import {
  LineChart, Line, BarChart, Bar,
  XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine, CartesianGrid,
} from "recharts";
import { curveCatmullRom } from "d3-shape";
import { adherenceStats, describeChange } from "../utils/medicationHelpers";
import TrendsMetricsChart from "../components/TrendsMetricsChart";
import { CHART_METRICS } from "../lib/chartSeries";
import { formatFlareRange, localToday } from "../utils/flareHelpers";
import TipsOverlay from "../components/TipsOverlay";
import { useScreenTips } from "../lib/tipsStore";
import { useDoctorReport } from "../lib/useDoctorReport";
import ReportOptionsModal from "../components/ReportOptionsModal";
import {
  TREND_RANGES, DEFAULT_RANGE_DAYS, COMPARE_METRICS, rangeWindow, dayIndex, buildAnnotations, formatComparison,
  comparisonTitle, comparisonFootnote, emptyRangeText, COMPARISON_CAPTION, COMPARISON_NONE,
} from "../utils/trendHelpers";
import {
  Screen, LargeTitle, Card, ListGroup, ListRow, SectionHeading, SegmentedControl, Chip,
} from "../ui";
import { c, m, textStyle } from "../theme/applyTheme";
import { useScheme } from "../theme/scheme";
import { colors, space } from "../theme/tokens";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monDay = (ymd) => `${MONTHS[Number(ymd.slice(5, 7)) - 1]} ${Number(ymd.slice(8, 10))}`;
const NAMES = { energy: "Energy", mood: "Mood", pain: "Pain", anxiety: "Anxiety", appetite: "Appetite", sleep: "Sleep" };
const oneDp = (v) => (typeof v === "number" ? v.toFixed(1) : "—");
const plural = (n, word) => `${n} ${n === 1 ? word : `${word}s`}`;
const text = (name, color = "ink", extra) => ({ ...textStyle(name), color: c(color), margin: 0, ...extra });

// Recharts writes colours into SVG attributes; read the token values themselves
const tok = (name) => colors[document.documentElement.dataset.scheme || "light"][name];

/**
 * A pattern card's overline: its family in plain words, in the colour of the
 * one metric it concerns, or the accent. The family and id come from the
 * server (server/lib/insights.js) unchanged; a symptom card's id ends in the
 * metric it is about ("f1-fatigue-energy").
 */
function patternOverline(card) {
  switch (card.family) {
    case "symptom": {
      const metric = String(card.id || "").split("-").pop();
      return NAMES[metric] ? { label: NAMES[metric], color: m(metric) } : { label: "Symptoms", color: c("accent") };
    }
    case "sleep": return { label: "Sleep", color: m("sleep") };
    case "weekday": return { label: "Weekdays", color: c("accent") };
    case "adherence": return { label: "Medications", color: c("accent") };
    case "spoons": return { label: "Spoons", color: c("accent") };
    case "weather": return { label: "Weather", color: c("accent") };
    default: return null;
  }
}

function TrendsPage() {
  useScheme(); // the charts read their colours from the page, so a change has to redraw
  const { token, user } = useAuth();
  const hdrs = { Authorization: `Bearer ${token}` };
  const api = (path) => axios.get(`${import.meta.env.VITE_API_URL}${path}`, { headers: hdrs });

  // "Your flares" lists every flare, whatever the range; the chart's bands
  // come from a ranged fetch below.
  const [flares, setFlares] = useState([]);
  const [showFlares, setShowFlares] = useState(false);
  const [medications, setMedications] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [rangeDays, setRangeDays] = useState(DEFAULT_RANGE_DAYS);
  // everything that belongs to one window, replaced together so the chart
  // never mixes one range's rows with another's annotations
  const [view, setView] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [reload, setReload] = useState(0);
  const [insights, setInsights] = useState(null);
  // the series turned off with the metric toggles; everything shows by default
  const [hidden, setHidden] = useState(() => new Set());
  const requestId = useRef(0);
  // the doctor report, the same export as Dashboard and Appointments
  const { exporting, exportError, customizeOpen, openCustomize, closeCustomize, customizeKey, exportWith } =
    useDoctorReport({ token, username: user?.username });
  const tips = useScreenTips("trends", { blocked: loading || showFlares || customizeOpen });

  const fetchFlares = async () => {
    try {
      const res = await api("/api/flares");
      setFlares(res.data.flares || []);
    } catch (err) {
      console.error("Failed to fetch flares:", err);
    }
  };

  useEffect(() => {
    if (token) fetchFlares();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // Insights are fetched independently and silent-fail: on error the section
  // simply doesn't render.
  useEffect(() => {
    if (!token) return;
    api("/api/insights")
      .then((res) => setInsights(res.data))
      .catch(() => setInsights(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // once per page load: what the adherence and appointment markers read
  useEffect(() => {
    if (!token) return;
    api("/api/medications").then((r) => setMedications(r.data.medications || [])).catch(() => {});
    api("/api/appointments").then((r) => setAppointments(r.data.appointments || [])).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // Every range change: one window drives every fetch. A response that comes
  // back after a newer request is dropped, so 7 → 365 → 7 ends on 7. If the
  // summary fails the last view stays; the annotation fetches fail silently.
  useEffect(() => {
    if (!token) return;
    const id = ++requestId.current;
    const win = rangeWindow(localToday(), rangeDays);
    const q = `startDate=${win.startDate}&endDate=${win.endDate}`;
    Promise.all([
      api(`/api/trends/summary?${q}`).then((r) => r.data).catch(() => null),
      api(`/api/flares?${q}`).then((r) => r.data.flares || []).catch(() => []),
      api(`/api/medications/changes?${q}`).then((r) => r.data.changes || []).catch(() => []),
      api(`/api/medications/logs?${q}`).then((r) => r.data.logs || []).catch(() => null),
    ]).then(([summary, rangeFlares, changes, logs]) => {
      if (id !== requestId.current) return;
      if (summary) setView({ win, summary, rangeFlares, changes, logs });
      setLoading(false);
      setRefreshing(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, rangeDays, reload]);

  const chooseRange = (days) => {
    if (days === rangeDays) return;
    setRefreshing(true);
    setRangeDays(days);
  };

  // Adherence via the shared computed-missed engine math, so the charts, the
  // cabinet dots, and the doctor report can never disagree.
  const getAdherenceView = (win, logs) => {
    const todayStr = localToday();
    const stats = adherenceStats(medications, logs, win.startDate, win.endDate, todayStr);
    const medAdherence = stats.perMed
      .filter((x) => x.expected > 0)
      .map((x) => ({ name: x.name, adherence: x.pct, taken: x.taken, scheduled: x.expected }));
    const dailyAdherence = stats.perDay
      .filter((d) => d.expected > 0)
      .map((d) => ({
        date: new Date(d.date + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        percentage: Math.round((d.taken / d.expected) * 100),
        taken: d.taken,
        scheduled: d.expected,
      }));
    return { medAdherence, dailyAdherence };
  };

  const win = view?.win;
  const summary = view?.summary;
  const rows = summary
    ? summary.days.map((d) => ({ ...d, x: dayIndex(win.startDate, d.date), label: monDay(d.date) }))
    : [];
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
  const comparable = summary
    ? COMPARE_METRICS.filter((k) => summary.comparison[k]?.comparable)
    : [];
  const notComparable = summary
    ? COMPARE_METRICS.filter((k) => !summary.comparison[k]?.comparable)
    : [];

  // the chart card's header: the dates the range covers, and how many of its days have a check-in
  const rangeTitle = win ? (win.days === 365 ? "Last 12 months" : `${monDay(win.startDate)} to ${monDay(win.endDate)}`) : "";
  const daysWithCheckIns = rows.filter((r) => CHART_METRICS.some((k) => r[k] != null)).length;

  // a toggle for every metric with data in the range; at least one stays on
  const withData = CHART_METRICS.filter((k) => rows.some((r) => r[k] != null));
  const selected = withData.filter((k) => !hidden.has(k));
  const toggleMetric = (key) => {
    const on = selected.includes(key);
    if (on && selected.length === 1) return;
    setHidden((prev) => {
      const next = new Set(prev);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });
  };

  const thisYear = String(new Date().getFullYear());
  const flaresThisYear = flares.filter((f) => String(f.startDate || "").slice(0, 4) === thisYear).length;
  const topSymptoms = summary?.topSymptoms || [];
  const dim = { opacity: refreshing ? 0.55 : 1, transition: "opacity 150ms" };

  return (
    <Screen wash>
      <LargeTitle title="Trends" />

      {loading ? (
        <Card>
          <p style={text("secondary", "ink2")}>Loading...</p>
        </Card>
      ) : (
        <>
          {summary?.everLogged ? (
            <div data-tip="trends.range">
              <SegmentedControl
                label="Time range"
                options={TREND_RANGES.map((r) => ({ value: r.days, label: r.label }))}
                value={rangeDays}
                onChange={chooseRange}
              />
            </div>
          ) : null}

          {/* the chart */}
          {!summary || !summary.everLogged ? (
            <Card>
              <p style={text("secondary", "ink2")}>
                Nothing to chart yet. Your trends appear here after your first check-in.
              </p>
            </Card>
          ) : (
            <div data-tip="trends.chart" style={dim} aria-busy={refreshing}>
              <Card>
                <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: space[5], flexWrap: "wrap" }}>
                  <h2 style={text("cardTitle")}>{rangeTitle}</h2>
                  <p style={text("footnote", "ink2")}>{plural(daysWithCheckIns, "day")} with check-ins</p>
                </div>
                {rows.length === 0 ? (
                  <p style={text("secondary", "ink2", { marginTop: space[5] })}>{emptyRangeText(win.days)}</p>
                ) : (
                  <>
                    <div role="group" aria-label="Measures on the chart" style={{ display: "flex", flexWrap: "wrap", columnGap: space[3], marginTop: space[3] }}>
                      {withData.map((k) => (
                        <Chip
                          key={k}
                          variant="metric"
                          label={NAMES[k]}
                          swatchColor={m(k)}
                          selected={selected.includes(k)}
                          onPress={() => toggleMetric(k)}
                        />
                      ))}
                    </div>
                    <div style={{ marginTop: space[3] }}>
                      <TrendsMetricsChart rows={rows} win={win} annotations={annotations} metrics={selected} />
                    </div>
                    <p style={text("footnote", "ink2", { marginTop: space[3] })}>
                      Higher on the chart is a better day, for every measure.
                    </p>
                  </>
                )}
              </Card>
            </div>
          )}

          {/* period comparison — numbers and day counts only */}
          {summary?.everLogged && rows.length > 0 ? (
            <div style={dim}>
              <ListGroup>
                <div style={{ padding: `${space[6]}px ${space[7]}px ${space[3]}px` }}>
                  <h2 style={text("cardTitle")}>{comparisonTitle(win.days)}</h2>
                  <p style={text("footnote", "ink2", { marginTop: space[1] })}>{COMPARISON_CAPTION}</p>
                </div>
                {comparable.length === 0 ? (
                  <p style={text("secondary", "ink3", { padding: `${space[3]}px ${space[7]}px ${space[6]}px`, borderTop: `1px solid ${c("line")}` })}>
                    {COMPARISON_NONE}
                  </p>
                ) : (
                  comparable.map((k) => {
                    const row = summary.comparison[k];
                    return (
                      <div
                        key={k}
                        role="group"
                        aria-label={formatComparison(NAMES[k], row, win.days)}
                        style={{
                          display: "flex", alignItems: "center", gap: space[5], minHeight: 60,
                          padding: `${space[3]}px ${space[7]}px`, borderTop: `1px solid ${c("line")}`,
                        }}
                      >
                        <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 5, background: m(k), flexShrink: 0 }} />
                        <span aria-hidden="true" style={{ ...text("body"), flex: 1 }}>{NAMES[k]}</span>
                        <span aria-hidden="true" style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
                          <span style={text("secondary", "ink", { fontWeight: 600 })}>
                            {oneDp(row.current.mean)} vs {oneDp(row.previous.mean)}
                          </span>
                          <span style={text("footnote", "ink2")}>
                            {row.current.days} vs {row.previous.days} days logged
                          </span>
                        </span>
                      </div>
                    );
                  })
                )}
              </ListGroup>
              {comparable.length > 0 && notComparable.length > 0 ? (
                <p style={text("footnote", "onBg2", { marginTop: space[3], paddingInline: space[7] })}>
                  {comparisonFootnote(notComparable)}
                </p>
              ) : null}
            </div>
          ) : null}

          {/* flares and the doctor report */}
          <div>
            <ListGroup>
              <div data-tip="trends.flares">
                <ListRow
                  first
                  label="Your flares"
                  value={flaresThisYear > 0 ? `${flaresThisYear} this year` : undefined}
                  accessibilityLabel={flaresThisYear > 0 ? `Your flares, ${flaresThisYear} this year` : undefined}
                  chevron
                  onPress={() => setShowFlares(true)}
                />
              </div>
              <ListRow
                label="Doctor report"
                value={exporting ? "Preparing…" : undefined}
                accessibilityLabel={exporting ? "Doctor report, preparing…" : undefined}
                chevron
                disabled={exporting}
                onPress={openCustomize}
              />
            </ListGroup>
            {exportError ? (
              <p role="status" style={text("footnote", "caution", { fontWeight: 600, marginTop: space[3], paddingInline: space[7] })}>
                Failed to prepare report. Please try again.
              </p>
            ) : null}
          </div>

          {/* patterns */}
          {insights ? (
            <section data-tip="trends.insights" style={{ display: "flex", flexDirection: "column", gap: space.gap }}>
              <SectionHeading title="Patterns" />
              {insights.cards.length > 0 ? (
                insights.cards.map((card, i) => {
                  const over = patternOverline(card);
                  return (
                    <div key={card.id} data-tip={i === 0 ? "trends.insightCard" : undefined}>
                      <Card>
                        {over ? (
                          <p style={{ ...text("overline"), color: over.color }}>{over.label}</p>
                        ) : null}
                        <h3 style={text("cardTitle", "ink", { marginTop: space[1] })}>{card.headline}</h3>
                        <p style={text("secondary", "ink3", { marginTop: space[2] })}>{card.body}</p>
                        {/* the sample counts are always shown */}
                        <p style={text("caption", "ink2", { marginTop: space[3] })}>{card.evidence}</p>
                      </Card>
                    </div>
                  );
                })
              ) : (
                <Card>
                  <p style={text("secondary", "ink3")}>{insights.meta.message}</p>
                </Card>
              )}
              {insights.cards.length > 0 ? (
                <p style={text("footnote", "onBg2", { paddingInline: space[7] })}>
                  Patterns from your own check-ins, not medical advice.
                </p>
              ) : null}
              {insights.meta.sleepHint ? (
                <p style={text("footnote", "onBg2", { paddingInline: space[7] })}>
                  Answering the sleep question unlocks sleep insights.
                </p>
              ) : null}
            </section>
          ) : null}

          {/* most logged symptoms, in the range */}
          {topSymptoms.length > 0 ? (
            <section style={{ ...dim, display: "flex", flexDirection: "column", gap: space.gap }}>
              <SectionHeading title="Most logged symptoms" />
              <ListGroup>
                {topSymptoms.map((s, i) => (
                  <ListRow key={s.name} first={i === 0} label={s.name} value={`on ${plural(s.days, "day")}`} />
                ))}
              </ListGroup>
              <p style={text("footnote", "onBg2", { paddingInline: space[7] })}>
                Counted once per day, in the selected range.
              </p>
            </section>
          ) : null}

          {/* medication adherence — follows the range, no markers */}
          {view && view.logs && medications.some((x) => x.active) && (() => {
            const { medAdherence, dailyAdherence } = getAdherenceView(view.win, view.logs);
            const barHeight = Math.max(120, medAdherence.length * 44);
            const axisTick = { fontSize: 12, fill: tok("ink2") };

            return (
              <section style={{ ...dim, display: "flex", flexDirection: "column", gap: space.gap }}>
                <SectionHeading title="Medications" />

                {medAdherence.length === 0 ? (
                  <Card>
                    <p style={text("secondary", "ink2")}>No medication data for this period</p>
                  </Card>
                ) : (
                  <>
                    {/* per-medication bars, the percentage beside each */}
                    <Card>
                      <h3 style={text("cardTitle", "ink", { marginBottom: space[7] })}>Adherence by medication</h3>
                      <ResponsiveContainer width="100%" height={barHeight}>
                        <BarChart
                          layout="vertical"
                          data={medAdherence}
                          margin={{ top: 0, right: 44, left: 0, bottom: 0 }}
                        >
                          <XAxis
                            type="number"
                            domain={[0, 100]}
                            tick={axisTick}
                            stroke={tok("line")}
                            tickFormatter={(v) => `${v}%`}
                          />
                          <YAxis
                            type="category"
                            dataKey="name"
                            width={110}
                            tick={axisTick}
                            stroke={tok("line")}
                          />
                          <Tooltip
                            formatter={(value, _name, props) => {
                              const { taken, scheduled } = props.payload;
                              return [`${taken} of ${scheduled} ${scheduled === 1 ? "dose" : "doses"} taken (${value}%)`, "Adherence"];
                            }}
                          />
                          <Bar
                            dataKey="adherence"
                            fill={tok("accent")}
                            background={{ fill: tok("track"), radius: 4 }}
                            radius={[0, 4, 4, 0]}
                            label={{ position: "right", formatter: (v) => `${v}%`, fontSize: 12, fill: tok("ink") }}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </Card>

                    {/* daily adherence trend (only meaningful with 2+ days) */}
                    {dailyAdherence.length > 1 && (
                      <Card>
                        <h3 style={text("cardTitle", "ink", { marginBottom: space[7] })}>Daily adherence trend</h3>
                        <ResponsiveContainer width="100%" height={200}>
                          <LineChart
                            data={dailyAdherence}
                            margin={{ top: 5, right: 32, left: 0, bottom: 0 }}
                          >
                            <CartesianGrid vertical={false} stroke={tok("line")} />
                            <XAxis dataKey="date" tick={axisTick} stroke={tok("line")} />
                            <YAxis
                              domain={[0, 100]}
                              width={36}
                              tick={axisTick}
                              stroke={tok("line")}
                              tickFormatter={(v) => `${v}%`}
                            />
                            <Tooltip
                              formatter={(value, _name, props) => {
                                const { taken, scheduled } = props.payload;
                                return [`${value}% adherence (${taken} of ${scheduled} ${scheduled === 1 ? "dose" : "doses"})`, ""];
                              }}
                            />
                            {/* the same two reference levels, in one neutral colour: no grading */}
                            <ReferenceLine
                              y={75}
                              stroke={tok("control")}
                              strokeDasharray="3 3"
                              label={{ value: "75%", position: "right", fontSize: 12, fill: tok("ink2") }}
                            />
                            <ReferenceLine
                              y={90}
                              stroke={tok("control")}
                              strokeDasharray="3 3"
                              label={{ value: "90%", position: "right", fontSize: 12, fill: tok("ink2") }}
                            />
                            <Line
                              type={curveCatmullRom.alpha(0.5)}
                              dataKey="percentage"
                              stroke={tok("accent")}
                              strokeWidth={2}
                              // a year of dots is a smear; past a month the line speaks alone
                              dot={dailyAdherence.length > 31 ? false : { r: 3, fill: tok("accent"), strokeWidth: 0 }}
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      </Card>
                    )}
                  </>
                )}
              </section>
            );
          })()}
        </>
      )}

      {tips.show && <TipsOverlay screen="trends" tipsSeen={tips.tipsSeen} onDone={tips.done} />}

      <ReportOptionsModal
        key={customizeKey}
        open={customizeOpen}
        onClose={closeCustomize}
        onExport={(options) => {
          closeCustomize();
          exportWith(options);
        }}
      />

      {showFlares && (
        <FlaresModal
          open
          mode="list"
          flares={flares}
          token={token}
          onClose={() => setShowFlares(false)}
          onChanged={() => { fetchFlares(); setReload((n) => n + 1); }}
        />
      )}
    </Screen>
  );
}

export default TrendsPage;
