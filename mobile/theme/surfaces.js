// Text and fields for the auth screens (docs/DESIGN.md, The front door keeps
// the original brand). No panels: everything sits directly on the gradient.
// Text there is white by the owner's decision. It does not meet 4.5:1
// everywhere, so it is always heavy, never smaller than 15, and has a soft
// shadow. .github/scripts/check-contrast.mjs reads these styles. In-app colours
// are in tokens.js.
export const INK = "#1C1B22"; // inside the white fields
export const PLACEHOLDER = "#5E5A6B";

const onGradient = {
  color: "#FFFFFF",
  textShadowColor: "rgba(40,28,72,0.35)",
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 3,
};

export const frontText = {
  // reaches 12 into each side of the screen's padding: the line is 272.3 wide,
  // and a 320-wide phone has 272 between the paddings
  tagline: { ...onGradient, fontFamily: "Lato_700Bold", fontSize: 15, lineHeight: 21, textAlign: "center", alignSelf: "stretch", marginHorizontal: -12 },
  title: { ...onGradient, fontFamily: "Lato_700Bold", fontSize: 20 },
  successTitle: { ...onGradient, fontFamily: "PlayfairDisplay_600SemiBold", fontSize: 28, textAlign: "center" },
  body: { ...onGradient, fontFamily: "Lato_700Bold", fontSize: 15, lineHeight: 21 },
  link: { ...onGradient, fontFamily: "Lato_700Bold", fontSize: 15, textDecorationLine: "underline" },
};
