import { authenticate } from '../services/cloud';
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Illustration, Shield, Wave } from '../components/Art';
import { Button, Heading, Page, styles } from '../components/UI';
import { colors } from '../theme';
import type { User } from '../services/contracts';

export type AuthRoutes = {
  Splash: undefined;
  Welcome: undefined;
  Login: undefined;
  Registration: undefined;
};

export function Splash({
  navigation,
}: NativeStackScreenProps<AuthRoutes, 'Splash'>) {
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const animation = Animated.timing(opacity, {
      toValue: 1,
      duration: 450,
      useNativeDriver: true,
    });
    animation.start();
    const timer = setTimeout(() => navigation.replace('Welcome'), 1100);
    return () => {
      clearTimeout(timer);
      animation.stop();
    };
  }, [navigation, opacity]);
  return (
    <View style={screen.splash}>
      <Animated.View style={[screen.splashBrand, { opacity }]}>
        <Shield size={105} light />
        <Text style={screen.brand}>SmartGuard AI</Text>
        <Text style={screen.tagline}>A little care for your phone.</Text>
      </Animated.View>
    </View>
  );
}

export function Welcome({
  navigation,
}: NativeStackScreenProps<AuthRoutes, 'Welcome'>) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.page}>
      <View style={screen.wave}>
        <Wave />
      </View>
      <Page bottom top transparent>
        <View style={screen.welcomeBrand}>
          <Shield light size={44} />
          <Text style={screen.welcomeName}>SmartGuard AI</Text>
        </View>
        <View
          style={[
            screen.welcomeArt,
            { marginTop: Math.max(18, 76 - insets.top) },
          ]}
        >
          <Illustration />
        </View>
        <Heading
          title="Give your phone a little care."
          subtitle="See how your phone is doing, spot changes, and build healthier charging habits."
        />
        <View style={screen.welcomeActions}>
          <Button
            label="Get Started"
            onPress={() => navigation.navigate('Login')}
          />
        </View>
      </Page>
    </View>
  );
}

export function validateForm(
  email: string,
  password: string,
  registration?: { name: string; confirmation: string },
) {
  if (registration && !registration.name.trim()) {
    return 'Enter your name.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return 'Enter a valid email address.';
  }
  if (password.length < 8) {
    return 'Use at least 8 characters for your password.';
  }
  if (registration && password !== registration.confirmation) {
    return 'The passwords must match.';
  }
  return '';
}

export function AuthForm({
  register,
  onSubmit,
  onSwitch,
}: {
  register: boolean;
  onSubmit: (user: User, remember: boolean) => void;
  onSwitch: () => void;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [visible, setVisible] = useState(false);
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState('');
  const [server, setServer] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (busy) return;
    const message = validateForm(
      email,
      password,
      register ? { name, confirmation } : undefined,
    );
    setError(message);
    if (!message) {
      setBusy(true);
      try {
        const profile = await authenticate(
          server,
          register,
          name.trim(),
          email.trim(),
          password,
        );
        setPassword('');
        setConfirmation('');
        onSubmit(profile, false);
      } catch (failure) {
        setError(
          failure instanceof Error
            ? failure.message
            : 'Could not connect to SmartGuard server.',
        );
      } finally {
        setBusy(false);
      }
    }
  };
  return (
    <Page bottom>
      <Shield />
      <Heading
        title={register ? 'Create your account' : 'Welcome back'}
        subtitle="Sign in using your team’s HTTPS SmartGuard server, or continue privately in offline guest mode."
      />
      <Field
        label="SmartGuard server URL"
        value={server}
        onChangeText={setServer}
        autoCapitalize="none"
        keyboardType="url"
        placeholder="https://your-server.example"
      />
      {register && <Field label="Name" value={name} onChangeText={setName} />}
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
      />
      <Field
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry={!visible}
        autoCapitalize="none"
      />
      {register && (
        <Field
          label="Confirm password"
          value={confirmation}
          onChangeText={setConfirmation}
          secureTextEntry={!visible}
          autoCapitalize="none"
        />
      )}
      <Pressable
        style={screen.link}
        accessibilityRole="button"
        onPress={() => setVisible(!visible)}
      >
        <Text style={screen.linkText}>
          {visible ? 'Hide password' : 'Show password'}
        </Text>
      </Pressable>
      {!register && (
        <View style={styles.row}>
          <Text style={styles.label}>Remember offline guest profile</Text>
          <Switch
            accessibilityLabel="Remember offline guest profile"
            value={remember}
            onValueChange={setRemember}
            trackColor={{ true: colors.inkRed }}
          />
        </View>
      )}
      {!!error && (
        <Text accessibilityLiveRegion="polite" style={screen.linkText}>
          {error}
        </Text>
      )}
      <Button
        label={busy ? 'Connecting…' : register ? 'Create account' : 'Sign in'}
        onPress={submit}
      />
      {!register && (
        <Button
          secondary
          label="Continue offline as guest"
          onPress={() =>
            onSubmit({ name: 'Guest', email: 'guest@local.invalid' }, remember)
          }
        />
      )}
      <Button
        secondary
        label={register ? 'Back to login' : 'Create an account'}
        onPress={onSwitch}
      />
    </Page>
  );
}

function Field({
  label,
  ...input
}: React.ComponentProps<typeof TextInput> & { label: string }) {
  return (
    <View style={styles.heading}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        {...input}
        accessibilityLabel={label}
        autoCorrect={false}
        selectionColor={colors.inkRed}
        style={screen.input}
      />
    </View>
  );
}

const screen = StyleSheet.create({
  splash: {
    flex: 1,
    backgroundColor: colors.inkRed,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  splashBrand: { alignItems: 'center', gap: 10 },
  brand: {
    color: colors.white,
    fontWeight: '800',
    fontSize: 36,
    textAlign: 'center',
  },
  tagline: { color: colors.white, fontSize: 16, textAlign: 'center' },
  wave: { position: 'absolute', left: 0, right: 0, top: 0 },
  welcomeBrand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  welcomeName: {
    fontSize: 22,
    color: colors.ink,
    backgroundColor: colors.white,
    paddingHorizontal: 8,
    borderRadius: 10,
    fontWeight: '800',
  },
  welcomeArt: { marginBottom: 16 },
  welcomeActions: { marginTop: 18 },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { color: colors.inkRed, fontWeight: '700', fontSize: 15 },
  input: {
    minHeight: 52,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.rose,
    paddingHorizontal: 16,
    color: colors.ink,
    fontSize: 16,
  },
});
