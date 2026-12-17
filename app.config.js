import "dotenv/config";

const IS_DEV = process.env.APP_VARIANT === "development";

export default {
  expo: {
    owner: "leerobertdyers-team",
    name: IS_DEV ? "Nvelopes (Dev)" : "Nvelopes",
    slug: "nvelopes",
    scheme: IS_DEV ? "nvelopes-dev" : "nvelopes",
    version: "1.0.7",
    orientation: "portrait",
    icon: "./src/assets/icon.png",
    newArchEnabled: true,
    extra: {
      eas: {
        projectId: "6d8f4d0f-205e-484a-abe4-2c14916ed45e",
      },
    },
    ios: {
      associatedDomains: ["applinks:invite.nvelopes.app"],
      supportsTablet: false,
      buildReactNativeFromSource: true,
      usesAppleSignIn: true,
      bundleIdentifier: IS_DEV
        ? "com.ldyer.nvelopes.dev"
        : "com.ldyer.nvelopes",
      googleServicesFile:
        process.env.GOOGLE_SERVICE_INFO_PLIST ?? "./GoogleService-Info.plist",
    },
    android: {
      package: IS_DEV ? "com.ldyer.nvelopes.dev" : "com.ldyer.nvelopes",
      adaptiveIcon: {
        foregroundImage: "./src/assets/icon.png",
        backgroundColor: "#fff2d9",
      },
      intentFilters: [
        {
          action: "VIEW",
          autoVerify: true,
          data: [
            {
              scheme: "https",
              host: "invite.nvelopes.app",
              pathPrefix: "/invite",
            },
          ],
          category: ["BROWSABLE", "DEFAULT"],
        },
      ],
      edgeToEdgeEnabled: true,
      predictiveBackGestureEnabled: false,
      googleServicesFile:
        process.env.GOOGLE_SERVICE_JSON ?? "./GoogleService.json",
    },
    web: {
      favicon: "./src/assets/favicon.png",
      bundler: "metro",
    },
    plugins: [
      "./plugins/RNFBfix.js",
      "@react-native-firebase/app",
      "@react-native-firebase/auth",
      "@react-native-firebase/crashlytics",
      "expo-font",
      "expo-apple-authentication",
      ["expo-build-properties", { ios: { useFrameworks: "static" } }],
      [
        "@react-native-google-signin/google-signin",
        {
          iosUrlScheme: process.env.EXPO_PUBLIC_REVERSED_CLIENT_ID,
        },
      ],
      ["expo-splash-screen",
      {
        backgroundColor: "#fff2d9",
        image: "./src/assets/icon.png",
        dark: {
          image: "./src/assets/icon.png",
          backgroundColor: "#242424",
        },
        imageWidth: 200,
      },]
    ],
  },
};
