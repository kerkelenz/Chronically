import * as Notifications from "expo-notifications";
import { takeNotificationTarget, targetToPath } from "../lib/notificationRoute";
import { requestShortcut, shortcutFromUrl, takeLaunchAction } from "../lib/shortcuts";

const START = { checkin: "/?quick=checkin", dose: "/medications" };

/**
 * Every link that opens the app passes through here first, and so does a plain
 * launch.
 *
 * On a cold start, begin on the right screen. Starting on Home and moving is not
 * the same: Android's native tab bar keeps announcing its first tab while it
 * loads, and drags the app back to it.
 *
 * With the app running, a widget link is only noted; ShortcutRouter opens it when
 * nothing half-finished is on screen. Everything else goes to the router as is.
 */
export function redirectSystemPath({ path, initial }) {
  const shortcut = shortcutFromUrl(path);
  if (!initial) {
    if (!shortcut) return path;
    requestShortcut(shortcut);
    return null;
  }
  try {
    const launch = shortcut || takeLaunchAction();
    if (launch) return START[launch];
    const target = takeNotificationTarget(Notifications.getLastNotificationResponse?.());
    if (target) return targetToPath(target);
  } catch {
    // never let a shortcut stop the app from opening
  }
  return path;
}
