// Where a tapped notification goes. Shared by the cold start, which opens the
// app straight there (app/+native-intent.js), and by NotificationRouter, which
// handles taps while it's running. Both can see the same tap, so each is used
// up once, by id.
const handled = new Set();

/** { pathname, params } for a kind that leads somewhere; null just opens the app. */
export function notificationTarget(data = {}) {
  const { kind, logId, medicationId, appointmentId } = data || {};
  if (kind === "prn_followup" && logId != null) {
    return { pathname: "/(tabs)/medications", params: { helpedLogId: String(logId) } };
  }
  if (kind === "refill" && medicationId != null) {
    return { pathname: "/(tabs)/medications", params: { medId: String(medicationId) } };
  }
  if (kind === "appt_reminder" && appointmentId != null) {
    return { pathname: "/(tabs)/appointments", params: { prepApptId: String(appointmentId) } };
  }
  if (kind === "appt_followup" && appointmentId != null) {
    return { pathname: "/(tabs)/appointments", params: { outcomeApptId: String(appointmentId) } };
  }
  return null;
}

/** The target for a tap nobody has used yet, marking it used; otherwise null. */
export function takeNotificationTarget(response) {
  if (!response) return null;
  const id = response.notification?.request?.identifier;
  if (id) {
    if (handled.has(id)) return null;
    handled.add(id);
  }
  return notificationTarget(response.notification?.request?.content?.data);
}

/** The same target as a path the router can start on. */
export function targetToPath({ pathname, params }) {
  return `${pathname.replace("/(tabs)", "") || "/"}?${new URLSearchParams(params).toString()}`;
}
