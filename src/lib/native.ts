/**
 * Native (Capacitor) helpers with web fallbacks.
 *
 * Loaded dynamically so the browser bundle never eagerly imports native
 * plugins. Every helper degrades to the standard web behavior when the app
 * is running in a browser.
 */

export function isNativeApp(): boolean {
  return (
    typeof window !== "undefined" &&
    (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor
      ?.isNativePlatform?.() === true
  );
}

/** Hide purchases inside the native shell (store policy + web checkout flow). */
export function shouldHideCheckout(): boolean {
  return isNativeApp();
}

export async function shareText(title: string, text: string): Promise<void> {
  if (isNativeApp()) {
    try {
      const { Share } = await import("@capacitor/share");
      await Share.share({ title, text });
      return;
    } catch {
      // Fall through to the web clipboard path.
    }
  }
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Clipboard unavailable; caller surfaces its own toast.
  }
}

export async function impactHaptic(): Promise<void> {
  if (!isNativeApp()) return;
  try {
    const { Haptics, ImpactStyle } = await import("@capacitor/haptics");
    await Haptics.impact({ style: ImpactStyle.Medium });
  } catch {
    // Haptics are best-effort.
  }
}

export async function configureNativeChrome(): Promise<void> {
  if (!isNativeApp()) return;
  try {
    const [{ StatusBar, Style }, { SplashScreen }] = await Promise.all([
      import("@capacitor/status-bar"),
      import("@capacitor/splash-screen"),
    ]);
    await StatusBar.setStyle({ style: Style.Dark });
    await StatusBar.setBackgroundColor({ color: "#0B1524" });
    await SplashScreen.hide();
  } catch {
    // Chrome setup is best-effort.
  }
}
