// Text and fields for the auth screens (docs/DESIGN.md, The front door keeps
// the original brand). No panels: everything sits directly on the gradient, so
// a text's colour depends on where it sits. .github/scripts/check-contrast.mjs
// reads these styles and holds each one to its place on the gradient. In-app
// colours are in tokens.js.
export const INK = "#1C1B22";
export const PLACEHOLDER = "#5E5A6B";

export const frontText = {
  // high on the screen, where small text passes in neither colour and white
  // fails even when large, once the light blob behind it is counted
  tagline: {
    fontFamily: "Lato_700Bold",
    fontSize: 18,
    lineHeight: 24,
    color: INK,
    textAlign: "center",
  },
  title: { fontFamily: "Lato_700Bold", fontSize: 15, color: INK },
  successTitle: { fontFamily: "PlayfairDisplay_500Medium", fontSize: 28, color: INK, textAlign: "center" },
  body: { fontFamily: "Lato_400Regular", fontSize: 13, color: INK },
  successBody: { fontFamily: "Lato_400Regular", fontSize: 15, lineHeight: 22, color: INK, textAlign: "center" },
  error: { fontFamily: "Lato_400Regular", fontSize: 14, color: INK, textAlign: "center" },
  link: { fontFamily: "Lato_400Regular", fontSize: 14, color: INK, textDecorationLine: "underline" },
  legal: { fontFamily: "Lato_400Regular", fontSize: 12, color: INK },
};
