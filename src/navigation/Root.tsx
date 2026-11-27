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
import { styles } from '../components/UI';
import { AuthForm, AuthRoutes, Splash, Welcome } from '../screens/Auth';
import {
  Detail,
  DetailScreen,
  Home,
  Overview,
  titles,
} from '../screens/Monitoring';
import { History, Insights, Notifications, Settings } from '../screens/Extras';
import type { User } from '../services/contracts';
import { useMonitoring } from '../services/monitoring';
import { demoNotifications } from '../mocks/demo';
import { colors } from '../theme';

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
  const [read, setRead] = useState<number[]>([]);
  const [session, setSession] = useState<number>();
  const monitor = useMonitoring(true, automatic);
  const status = monitor.data.chargingStatus;
  useEffect(() => {
    if (status === 'Charging') {
      const now = Date.now();
      setSession(previous => previous ?? now);
    } else {
      setSession(undefined);
    }
  }, [status]);
  const unread = demoNotifications.length - read.length;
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
              {() => <Insights data={monitor.data} />}
            </Tabs.Screen>
            <Tabs.Screen name="History" component={History} />
            <Tabs.Screen name="Settings">
              {() => (
                <Settings
                  data={monitor.data}
                  auto={automatic}
                  updateAuto={setAutomatic}
                  alerts={badges}
                  updateAlerts={setBadges}
                  logout={logout}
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
        {() => <Notifications read={read} onRead={setRead} />}
      </MainStack.Screen>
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
              ? parsed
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
      if (remember) {
        await AsyncStorage.setItem(profileKey, JSON.stringify(profile));
      } else {
        await AsyncStorage.removeItem(profileKey);
      }
      setUser(profile);
    } catch {
      Alert.alert(
        'Local storage unavailable',
        'Your demo profile could not be saved. Please try again.',
      );
    } finally {
      setSaving(false);
    }
  };

  const logout = async () => {
    try {
      await AsyncStorage.removeItem(profileKey);
      setUser(null);
    } catch {
      Alert.alert(
        'Could not log out',
        'The remembered demo profile could not be cleared. Please try again.',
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
