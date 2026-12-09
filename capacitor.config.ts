import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "tech.primaldirective.app",
  appName: "Primal Directive",
  webDir: "dist",
  server: {
    // The web app is server-rendered (TanStack Start), so the native shell
    // loads the live app and adds native chrome, sharing, and haptics.
    url: "https://primaldirective.tech",
    cleartext: false,
  },
  ios: {
    contentInset: "always",
  },
  android: {
    allowMixedContent: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 400,
      backgroundColor: "#0B1524",
      showSpinner: false,
    },
    StatusBar: {
      style: "DARK",
      backgroundColor: "#0B1524",
    },
  },
};

export default config;
