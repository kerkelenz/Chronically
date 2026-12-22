/**
 * The iOS widget. @bacons/apple-targets adds it to the Xcode project during
 * prebuild; it needs no app group because it shows no data, only two doors in.
 * @type {import('@bacons/apple-targets/app.plugin').Config}
 */
module.exports = {
  type: "widget",
  name: "ChronicallyWidget",
  displayName: "Chronically",
  bundleIdentifier: ".widget",
  deploymentTarget: "16.0",
  colors: { $accent: "#7C6BAE", $widgetBackground: "#342656" },
};
