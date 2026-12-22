import { useCallback, useEffect, useRef, useState } from "react";
import {
  View, ScrollView, TextInput, Keyboard, Platform, AccessibilityInfo, useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TrueSheet } from "@lodev09/react-native-true-sheet";
import { useRegisterOverlay } from "../lib/overlayStack";
import { isExpoGo } from "../lib/runtime";
import { revealOffset } from "../lib/sheetScroll";
import BottomSheetJs from "./BottomSheetJs";

const MAX_FRACTION = 0.88;
const android = Platform.OS === "android";
const TOP_GAP = 16; // never closer to the status bar than this with a keyboard up

/**
 * The app's bottom sheet: the phone's own sheet (UISheetPresentationController
 * on iOS, Material on Android) in the app's frosted plum. Swipe down, the scrim
 * and Android's back button all close it, and each one arrives as `onClose`.
 *
 *  - `header` and `footer` stay put; `children` scroll between them once the
 *    sheet reaches its height limit. Short sheets hug their content.
 *  - `dialog`: a ConfirmDialog this sheet can raise. It has to live inside the
 *    sheet: iOS won't present a dialog from a screen that is already showing a
 *    sheet, so one rendered beside it would never appear.
 *  - `bodyStyle` replaces the scrolling body's padding.
 *
 * Expo Go has no native sheet, so it gets BottomSheetJs, with the same props.
 */
export default function BottomSheet(props) {
  return isExpoGo ? <BottomSheetJs {...props} /> : <NativeSheet {...props} />;
}

function useKeyboardHeight() {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const ios = Platform.OS === "ios";
    const show = Keyboard.addListener(ios ? "keyboardWillShow" : "keyboardDidShow", (e) =>
      setHeight(e?.endCoordinates?.height || 0));
    const hide = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", () => setHeight(0));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return height;
}

function NativeSheet({ visible, onClose, children, header, footer, dialog, bodyStyle }) {
  const insets = useSafeAreaInsets();
  const { height: winHeight } = useWindowDimensions();
  const keyboard = useKeyboardHeight();

  const sheet = useRef(null);
  const wanted = useRef(false); // what the screen is asking for
  const up = useRef(false); // what the native sheet is doing
  const gone = useRef(null); // resolves a present() cut short by a dismissal
  const closing = useRef(false); // we asked for this dismissal; the person didn't
  const queue = useRef(Promise.resolve());
  const reduceMotion = useRef(false);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });

  // while open, and until it has finished leaving, first-visit tips wait
  const [showing, setShowing] = useState(false);
  useRegisterOverlay(!!visible || showing);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((v) => { if (active) reduceMotion.current = !!v; })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.("reduceMotionChanged", (v) => { reduceMotion.current = !!v; });
    return () => { active = false; sub?.remove?.(); };
  }, []);

  // Presenting and dismissing are native and take time. Queue them, and look at
  // what is wanted when each one's turn comes, so a quick open-then-close can't
  // leave the sheet and the screen disagreeing.
  const settle = useCallback(() => {
    queue.current = queue.current.then(async () => {
      const node = sheet.current;
      if (!node || wanted.current === up.current) return;
      if (wanted.current) {
        up.current = true;
        try {
          // Android never settles present() if the sheet is dismissed while it
          // is still rising, which would hold up every later opening
          await Promise.race([
            node.present(0, !reduceMotion.current),
            new Promise((resolve) => { gone.current = resolve; }),
          ]);
        } catch {
          // it never appeared: tell the screen, or its button would stop working
          up.current = false;
          if (wanted.current) {
            wanted.current = false;
            onCloseRef.current?.();
          }
        }
      } else {
        closing.current = true;
        try {
          await node.dismiss(!reduceMotion.current);
        } catch {
          closing.current = false;
        }
        up.current = false;
      }
    });
  }, []);

  useEffect(() => {
    wanted.current = !!visible;
    settle();
  }, [visible, settle]);

  const handleDismissed = () => {
    setShowing(false);
    gone.current?.();
    if (closing.current) {
      closing.current = false;
      return;
    }
    // swiped down, tapped outside, or Android back
    up.current = false;
    if (wanted.current) {
      wanted.current = false;
      onCloseRef.current?.();
    }
  };

  // The keyboard lifts the sheet, which leaves less room above it: shrink the
  // body to fit, then bring the field being typed in back into view.
  const maxHeight = Math.min(
    winHeight * MAX_FRACTION,
    // Android's keyboard height leaves out the navigation bar beneath it
    winHeight - keyboard - insets.top - TOP_GAP - (keyboard && android ? insets.bottom : 0),
  );
  const scroller = useRef(null);
  const content = useRef(null);
  const offset = useRef(0);
  const viewport = useRef(0);
  useEffect(() => {
    if (!keyboard) return undefined;
    const t = setTimeout(() => {
      const input = TextInput.State.currentlyFocusedInput?.();
      if (!input?.measureLayout || !content.current) return;
      input.measureLayout(content.current, (_x, y, _w, h) => {
        const to = revealOffset({ y, height: h, offset: offset.current, viewport: viewport.current });
        if (to !== null) scroller.current?.scrollTo?.({ y: to, animated: !reduceMotion.current });
      }, () => {});
    }, 80);
    return () => clearTimeout(t);
  }, [keyboard]);

  return (
    <TrueSheet
      ref={sheet}
      detents={["auto"]}
      insetAdjustment="never"
      backgroundColor="rgba(52,38,86,0.98)"
      cornerRadius={24}
      grabberOptions={{ color: "rgba(255,255,255,0.6)", adaptive: false }}
      onWillPresent={() => setShowing(true)}
      onDidDismiss={handleDismissed}
    >
      <View style={{ maxHeight, paddingBottom: keyboard && android ? 4 : insets.bottom + 12 }}>
        {header ? <View style={{ paddingTop: 6 }}>{header}</View> : null}
        <ScrollView
          ref={scroller}
          style={{ flexGrow: 0, flexShrink: 1 }}
          onScroll={(e) => { offset.current = e.nativeEvent.contentOffset.y; }}
          onLayout={(e) => { viewport.current = e.nativeEvent.layout.height; }}
          scrollEventThrottle={16}
          nestedScrollEnabled
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View
            ref={content}
            collapsable={false}
            style={bodyStyle ?? { paddingHorizontal: 20, paddingTop: header ? 0 : 28, paddingBottom: 12 }}
          >
            {children}
          </View>
        </ScrollView>
        {footer ?? null}
        {dialog ?? null}
      </View>
    </TrueSheet>
  );
}
