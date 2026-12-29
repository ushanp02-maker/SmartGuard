import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DefaultTheme,
  NavigationContainer,
  NavigatorScreenParams,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Icon } from '../components/Art';
import { Button, Card, styles } from '../components/UI';
import { AuthForm, AuthRoutes, Splash, Welcome } from '../screens/Auth';
import {
  Detail,
  DetailScreen,
  Home,
  Overview,
  titles,
} from '../screens/Monitoring';
import { Settings } from '../screens/Extras';
import { IdentityScreen, ReferenceArt } from '../screens/Identity';
import {
  BuySafe,
  Diagnostic,
  DiagnosticList,
  DiagnosticScreen,
  ReportScreen,
  SavedReports,
  diagnostics,
} from '../screens/BuySafe';
import { ChargeLab, CompareCharge, LiveCharge } from '../screens/ChargeLab';
import {
  MonitoringControls,
  RealHistory,
  RealNotifications,
  RuleInsights,
} from '../screens/RealHealth';
import { deviceBridge, Measurements } from '../native/device';
import { forecastHealth, timeLabel } from '../services/forecast';
import { assess, Identity } from '../services/authenticity';
import {
  DiagnosticResult,
  HealthAlert,
  records,
  Report,
  saveRecord,
} from '../services/investment';
import type { User } from '../services/contracts';
import { useMonitoring } from '../services/monitoring';
import { colors } from '../theme';
import { signOut } from '../services/cloud';
import { CloudControls } from '../screens/Cloud';

type TabRoutes = {
  Home: undefined;
  Monitor: undefined;
  'AI Insights': undefined;
  History: undefined;
  Settings: undefined;
};
type MainRoutes = {
  Tabs: NavigatorScreenParams<TabRoutes> | undefined;
  Notifications: undefined;
  'Device information': undefined;
  'Authenticity Check': undefined;
  'Reference comparison': undefined;
  BuySafe: undefined;
  'Hardware diagnostics': undefined;
  Diagnostic: { test: Diagnostic };
  'Inspection results': { value: Report; existing?: boolean };
  'Saved inspections': undefined;
  ChargeLab: undefined;
  'Live charging test': undefined;
  'Compare charging tests': undefined;
} & Record<Detail, undefined>;
const AuthStack = createNativeStackNavigator<AuthRoutes>();
const MainStack = createNativeStackNavigator<MainRoutes>();
const Tabs = createBottomTabNavigator<TabRoutes>();
const detailRoutes: Detail[] = [
  'Battery',
  'Charging',
  'Thermal',
  'Memory',
  'Storage',
];
const profileKey = 'smartguard.demo-profile';
const theme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.inkRed,
    background: colors.white,
    text: colors.ink,
    border: colors.border,
  },
};
const header = {
  headerShadowVisible: false,
  headerTintColor: colors.inkRed,
  headerStyle: { backgroundColor: colors.white },
};

function AuthFlow({
  onLogin,
}: {
  onLogin: (user: User, remember: boolean) => void;
}) {
  return (
    <AuthStack.Navigator screenOptions={header}>
      <AuthStack.Screen
        name="Splash"
        component={Splash}
        options={{ headerShown: false, statusBarStyle: 'light' }}
      />
      <AuthStack.Screen
        name="Welcome"
        component={Welcome}
        options={{ headerShown: false, statusBarStyle: 'light' }}
      />
      <AuthStack.Screen name="Login">
        {({ navigation }) => (
          <AuthForm
            register={false}
            onSubmit={onLogin}
            onSwitch={() => navigation.navigate('Registration')}
          />
        )}
      </AuthStack.Screen>
      <AuthStack.Screen name="Registration">
        {({ navigation }) => (
          <AuthForm
            register
            onSubmit={onLogin}
            onSwitch={() => navigation.goBack()}
          />
        )}
      </AuthStack.Screen>
    </AuthStack.Navigator>
  );
}

function MainFlow({ user, logout }: { user: User; logout: () => void }) {
  const [automatic, setAutomatic] = useState(true);
  const [badges, setBadges] = useState(true);
  const [read, setRead] = useState<string[]>([]);
  const [alerts, setAlerts] = useState<HealthAlert[]>([]);
  const [identity, setIdentity] = useState<Identity>({});
  const [mode, setMode] = useState<string>();
  const [results, setResults] = useState<Record<string, DiagnosticResult>>({});
  const [draftReady, setDraftReady] = useState(false);
  const draftKey = 'smartguard.inspection-draft.' + user.email.toLowerCase();
  useEffect(() => {
    let live = true;
    AsyncStorage.getItem(draftKey)
      .then(value => {
        if (!live || !value) return;
        const draft = JSON.parse(value);
        if (
          typeof draft.mode === 'string' &&
          draft.results &&
          typeof draft.results === 'object'
        ) {
          setMode(draft.mode);
          setResults(draft.results);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (live) setDraftReady(true);
      });
    return () => {
      live = false;
    };
  }, [draftKey]);
  useEffect(() => {
    if (!draftReady) return;
    if (mode)
      AsyncStorage.setItem(draftKey, JSON.stringify({ mode, results })).catch(
        () => {},
      );
    else AsyncStorage.removeItem(draftKey).catch(() => {});
  }, [draftKey, draftReady, mode, results]);
  useEffect(() => {
    let active = true;
    (async () => {
      const bridge = deviceBridge();
      if (typeof bridge.identify === 'function') {
        const detected = await bridge.identify();
        if (active) setIdentity(detected);
      }
    })().catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const [session, setSession] = useState<number>();
  const monitor = useMonitoring(true, automatic);
  const status = monitor.data.chargingStatus;
  // Forecast on current data when the app is active, even outside the Predict tab.
  const forecastTick = Math.floor((monitor.data.timestamp ?? 0) / 60000);
  useEffect(() => {
    if (!forecastTick) return;
    let live = true;
    (async () => {
      const bridge = deviceBridge();
      if (typeof bridge.forecastAlert !== 'function') return;
      const [recent, longer] = await Promise.all([
        records<Measurements>('health_sample', Date.now() - 2 * 3600000, 3100),
        records<Measurements>(
          'health_sample',
          Date.now() - 30 * 86400000,
          120000,
        ),
      ]);
      if (!live) return;
      for (const item of forecastHealth([...longer, ...recent])) {
        if (!live) break;
        if (
          item.status === 'Risk forecast' &&
          item.etaHours !== undefined &&
          item.id !== 'charge' &&
          item.id !== 'battery'
        ) {
          await bridge.forecastAlert(
            item.title,
            `Advisory threshold may be reached in about ${timeLabel(
              item.etaHours,
            )} if the observed trend continues. Not a component failure date.`,
          );
        }
      }
    })().catch(() => {});
    return () => {
      live = false;
    };
  }, [forecastTick]);
  useEffect(() => {
    if (status === 'Charging') {
      const now = Date.now();
      setSession(previous => previous ?? now);
    } else {
      setSession(undefined);
    }
  }, [status]);
  useEffect(() => {
    let active = true;
    if (monitor.data.timestamp)
      records<HealthAlert>('health_anomaly', Date.now() - 35 * 86400000, 100)
        .then(values => {
          if (active) setAlerts(values);
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, [monitor.data.timestamp]);
  const unread = alerts.filter(
    item => !read.includes(`${item.timestamp}-${item.label}`),
  ).length;
  return (
    <MainStack.Navigator screenOptions={header}>
      <MainStack.Screen name="Tabs" options={{ headerShown: false }}>
        {({ navigation }) => (
          <Tabs.Navigator
            screenOptions={({ route }) => ({
              ...header,
              tabBarActiveTintColor: colors.inkRed,
              tabBarInactiveTintColor: colors.muted,
              tabBarStyle: { backgroundColor: colors.white },
              tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
              // React Navigation invokes this callback to render the tab icon.
              // eslint-disable-next-line react/no-unstable-nested-components
              tabBarIcon: ({ color, size }) => (
                <Icon name={route.name} color={color} size={size} />
              ),
            })}
          >
            <Tabs.Screen
              name="Home"
              options={{
                title: 'SmartGuard AI',
                tabBarLabel: 'Home',
                // React Navigation invokes this callback to render the header action.
                // eslint-disable-next-line react/no-unstable-nested-components
                headerRight: () => (
                  <Pressable
                    style={local.bell}
                    accessibilityRole="button"
                    accessibilityLabel={
                      badges && unread
                        ? `Notifications, ${unread} unread`
                        : 'Notifications'
                    }
                    onPress={() => navigation.navigate('Notifications')}
                  >
                    <Icon name="Bell" color={colors.inkRed} />
                    {badges && unread > 0 && (
                      <Text style={local.badge}>{unread}</Text>
                    )}
                  </Pressable>
                ),
              }}
            >
              {({ navigation: tabs }) => (
                <Home
                  monitor={monitor}
                  name={user.name}
                  open={route => navigation.navigate(route)}
                  insights={() => tabs.navigate('AI Insights')}
                  notifications={() => navigation.navigate('Notifications')}
                  deviceName={assess(identity).verifiedName}
                  protection={
                    <>
                      <ReferenceArt
                        identity={identity}
                        onCompare={() =>
                          navigation.navigate('Reference comparison')
                        }
                      />
                      <Card tone="cream">
                        <Text style={styles.label}>
                          Buy Smart. Own Longer. Sell Confidently.
                        </Text>
                        <Button
                          label="BuySafe"
                          onPress={() => navigation.navigate('BuySafe')}
                        />
                        <Button
                          secondary
                          label="Authenticity Check"
                          onPress={() =>
                            navigation.navigate('Authenticity Check')
                          }
                        />
                        <Button
                          secondary
                          label="Device information"
                          onPress={() =>
                            navigation.navigate('Device information')
                          }
                        />
                        <Button
                          secondary
                          label="Hardware diagnostics"
                          onPress={() =>
                            navigation.navigate('Hardware diagnostics')
                          }
                        />
                        <Button
                          secondary
                          label="ChargeLab"
                          onPress={() => navigation.navigate('ChargeLab')}
                        />
                        <Button
                          secondary
                          label="Health history"
                          onPress={() => tabs.navigate('History')}
                        />
                      </Card>
                    </>
                  }
                />
              )}
            </Tabs.Screen>
            <Tabs.Screen name="Monitor">
              {() => (
                <Overview
                  monitor={monitor}
                  open={route => navigation.navigate(route)}
                />
              )}
            </Tabs.Screen>
            <Tabs.Screen name="AI Insights">
              {() => <RuleInsights data={monitor.data} />}
            </Tabs.Screen>
            <Tabs.Screen name="History" component={RealHistory} />
            <Tabs.Screen name="Settings">
              {() => (
                <Settings
                  data={monitor.data}
                  auto={automatic}
                  updateAuto={setAutomatic}
                  alerts={badges}
                  updateAlerts={setBadges}
                  logout={logout}
                  controls={
                    <>
                      <MonitoringControls />
                      <CloudControls user={user} data={monitor.data} />
                    </>
                  }
                />
              )}
            </Tabs.Screen>
          </Tabs.Navigator>
        )}
      </MainStack.Screen>
      {detailRoutes.map(route => (
        <MainStack.Screen
          key={route}
          name={route}
          options={{ title: titles[route] }}
        >
          {() => (
            <DetailScreen kind={route} monitor={monitor} session={session} />
          )}
        </MainStack.Screen>
      ))}
      <MainStack.Screen name="Notifications">
        {() => <RealNotifications read={read} onRead={setRead} />}
      </MainStack.Screen>
      <MainStack.Screen name="Device information">
        {({ navigation }) => (
          <IdentityScreen
            kind="information"
            initial={identity}
            onScan={setIdentity}
            onCompare={() => navigation.navigate('Reference comparison')}
          />
        )}
      </MainStack.Screen>
      <MainStack.Screen name="Authenticity Check">
        {({ navigation }) => (
          <IdentityScreen
            kind="authenticity"
            initial={identity}
            onScan={setIdentity}
            onCompare={() => navigation.navigate('Reference comparison')}
          />
        )}
      </MainStack.Screen>
      <MainStack.Screen name="Reference comparison">
        {() => (
          <IdentityScreen
            kind="reference"
            initial={identity}
            onScan={setIdentity}
          />
        )}
      </MainStack.Screen>
      <MainStack.Screen name="BuySafe">
        {({ navigation }) => (
          <BuySafe
            mode={mode}
            identity={identity}
            data={monitor.data}
            choose={value => {
              setMode(value);
              setResults({});
              navigation.navigate('Hardware diagnostics');
            }}
            open={() => navigation.navigate('Hardware diagnostics')}
            saved={() => navigation.navigate('Saved inspections')}
            authenticity={() => navigation.navigate('Authenticity Check')}
            finish={() =>
              navigation.navigate('Inspection results', {
                value: {
                  mode: mode ?? 'Inspection',
                  timestamp: Date.now(),
                  identity,
                  health: monitor.data,
                  results: diagnostics.map(
                    ([label, id]) =>
                      results[id] ?? {
                        label,
                        status: 'Not tested',
                        detail: 'No test result recorded.',
                      },
                  ),
                },
              })
            }
          />
        )}
      </MainStack.Screen>
      <MainStack.Screen name="Hardware diagnostics">
        {({ navigation }) => (
          <DiagnosticList
            results={results}
            open={test => navigation.navigate('Diagnostic', { test })}
          />
        )}
      </MainStack.Screen>
      <MainStack.Screen name="Diagnostic">
        {({ route }) => (
          <DiagnosticScreen
            key={route.params.test}
            test={route.params.test}
            data={monitor.data}
            previous={results[route.params.test]}
            save={async value => {
              await saveRecord('diagnostic_result', {
                ...value,
                test: route.params.test,
                timestamp: Date.now(),
                mode,
              });
              setResults(previous => ({
                ...previous,
                [route.params.test]: value,
              }));
            }}
          />
        )}
      </MainStack.Screen>
      <MainStack.Screen name="Inspection results">
        {({ route }) => (
          <ReportScreen
            value={route.params.value}
            onSave={
              route.params.existing
                ? undefined
                : async () => {
                    await saveRecord('inspection_report', route.params.value);
                    setMode(undefined);
                  }
            }
          />
        )}
      </MainStack.Screen>
      <MainStack.Screen name="Saved inspections">
        {({ navigation }) => (
          <SavedReports
            open={value =>
              navigation.push('Inspection results', { value, existing: true })
            }
          />
        )}
      </MainStack.Screen>
      <MainStack.Screen name="ChargeLab">
        {({ navigation }) => (
          <ChargeLab
            start={() => navigation.navigate('Live charging test')}
            compare={() => navigation.navigate('Compare charging tests')}
          />
        )}
      </MainStack.Screen>
      <MainStack.Screen name="Live charging test">
        {({ navigation }) => (
          <LiveCharge
            done={() => navigation.replace('Compare charging tests')}
          />
        )}
      </MainStack.Screen>
      <MainStack.Screen
        name="Compare charging tests"
        component={CompareCharge}
      />
    </MainStack.Navigator>
  );
}

export default function Root() {
  const [user, setUser] = useState<User | null>();
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(profileKey)
      .then(value => {
        const parsed = value ? JSON.parse(value) : null;
        if (mounted) {
          setUser(
            typeof parsed?.name === 'string' &&
              typeof parsed?.email === 'string'
              ? { name: parsed.name, email: parsed.email }
              : null,
          );
        }
      })
      .catch(() => {
        if (mounted) {
          setUser(null);
        }
      });
    return () => {
      mounted = false;
    };
  }, []);

  const login = async (profile: User, remember: boolean) => {
    if (saving) {
      return;
    }
    setSaving(true);
    try {
      if (remember && !profile.cloud) {
        await AsyncStorage.setItem(profileKey, JSON.stringify(profile));
      } else {
        await AsyncStorage.removeItem(profileKey);
      }
      setUser(profile);
    } catch {
      Alert.alert(
        'Local storage unavailable',
        'Your offline profile could not be saved. Please try again.',
      );
    } finally {
      setSaving(false);
    }
  };

  const logout = async () => {
    try {
      if (user?.cloud) await signOut(user.cloud).catch(() => {});
      await AsyncStorage.removeItem(profileKey);
      setUser(null);
    } catch {
      Alert.alert(
        'Could not log out',
        'The remembered offline profile could not be cleared. Please try again.',
      );
    }
  };

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" />
      <NavigationContainer theme={theme}>
        {user === undefined ? (
          <View style={[styles.page, local.loading]}>
            <ActivityIndicator
              color={colors.red}
              accessibilityLabel="Loading SmartGuard AI"
            />
          </View>
        ) : user ? (
          <MainFlow user={user} logout={logout} />
        ) : (
          <AuthFlow onLogin={login} />
        )}
      </NavigationContainer>
    </SafeAreaProvider>
  );
}

const local = StyleSheet.create({
  bell: {
    minHeight: 48,
    minWidth: 48,
    marginRight: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 2,
    right: 2,
    paddingHorizontal: 5,
    borderRadius: 12,
    backgroundColor: colors.inkRed,
    color: colors.white,
    fontSize: 11,
    fontWeight: '800',
  },
  loading: { justifyContent: 'center', alignItems: 'center' },
});
