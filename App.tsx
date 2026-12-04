import { AuthProvider } from "./src/context/AuthContext/AuthProvider";
import BudgetProvider from "./src/context/BudgetContext/BudgetProvider";
import DatabaseProvider from "./src/context/DatabaseContext/DatabaseProvider";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import Home from "./src/screens/Home";
import { SafeAreaProvider, SafeAreaView, initialWindowMetrics, useSafeAreaInsets } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import SettingsScreen from "./src/screens/Settings";
import "./global.css";
import Toast, { BaseToast, BaseToastProps } from "react-native-toast-message";
import Debt from "./src/screens/Debt";
import { NavigationContainer, createNavigationContainerRef } from "@react-navigation/native";
import TransactionProvider from "./src/context/TransactionContext/TransactionProvider";
import * as Linking from "expo-linking";
import AcceptInvite from "./src/screens/budgets/AcceptInvites";
import { ErrorBoundary } from "./src/components/ErrorBoundary";
import { configureReanimatedLogger, ReanimatedLogLevel } from "react-native-reanimated";
import { KeyboardProvider } from 'react-native-keyboard-controller';

// This is the default configuration
configureReanimatedLogger({
  level: ReanimatedLogLevel.error,
  strict: false, // Reanimated runs in strict mode by default
});

const linking = {
  // Prefixes the app will respond to
  prefixes: [Linking.createURL("/"), "https://invite.nvelopes.app"],

  // Map incoming URL paths to your screen names and extract params
  config: {
    screens: {
      // If the URL path is invite/XYZ, it maps to the AcceptInvite screen
      // and passes XYZ as the 'token' route parameter
      AcceptInvite: "i/:token",

      // Your other screens mapping:
      Home: "home",
      Login: "login",
    },
  },
};

export type RootStackParamList = {
  Home: undefined;
  Settings: { showEditMenu?: boolean };
  Debt: undefined;
  AcceptInvite: { token: string };
};

export const navigationRef = createNavigationContainerRef<RootStackParamList>();

const toastConfig = {
  success: (props: BaseToastProps) => (
    <BaseToast
      {...props}
      style={{
        borderLeftColor: "#076346",
        backgroundColor: "#FFF",
        borderLeftWidth: 16,
      }}
      contentContainerStyle={{ paddingHorizontal: 15 }}
      text1Style={{
        fontSize: 15,
        fontWeight: "600",
        color: "#121212",
        fontFamily: "myFont",
      }}
      text2Style={{ fontSize: 13 }}
    />
  ),
  error: (props: BaseToastProps) => (
    <BaseToast
      {...props}
      style={{ borderLeftColor: "#ad0241", backgroundColor: "FFF" }}
      text1Style={{
        fontSize: 15,
        fontWeight: "600",
        color: "#121212",
        fontFamily: "myFont",
      }}
    />
  ),
};

SplashScreen.preventAutoHideAsync(); // for fonts

const Stack = createNativeStackNavigator();

function RootStack() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: "#fff2d9" },
      }}
    >
      <Stack.Screen name="Home" component={Home} />
      <Stack.Screen name="Settings" component={SettingsScreen} />
      <Stack.Screen name="Debt" component={Debt} />
      <Stack.Screen name="AcceptInvite" component={AcceptInvite} />
    </Stack.Navigator>
  );
}

function GlobalLayout() {
  const [loaded, error] = useFonts({
    myFont: require("./src/assets/fonts/posten.ttf"),
  });

  useEffect(() => {
    if (loaded || error) {
      SplashScreen.hideAsync();
    }
  }, [loaded, error]);
  const insets = useSafeAreaInsets();

  if (!loaded && !error) return null;

  return (
    <SafeAreaView
      className="flex-1 bg-my-white-light"
      style={{
        paddingTop: insets.top,
        paddingBottom: insets.bottom,
        paddingLeft: insets.left,
        paddingRight: insets.right,
      }}
    >
      <NavigationContainer ref={navigationRef} linking={linking}>
        <ErrorBoundary>
          <KeyboardProvider>
            <RootStack />
          </KeyboardProvider>
        </ErrorBoundary>
        <Toast config={toastConfig} position="top" topOffset={60} />
      </NavigationContainer>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BudgetProvider>
        <DatabaseProvider>
          <TransactionProvider>
            {/* SafeAreaProvider stays at the root to calculate the measurements */}
            <SafeAreaProvider initialMetrics={initialWindowMetrics}>
              <GestureHandlerRootView style={{ flex: 1 }}>
                {/* GlobalLayout consumes those measurements and forces the whole app into the safe zone */}
                <GlobalLayout />
              </GestureHandlerRootView>
            </SafeAreaProvider>
          </TransactionProvider>
        </DatabaseProvider>
      </BudgetProvider>
    </AuthProvider>
  );
}
