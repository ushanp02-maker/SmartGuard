import React from 'react';
import { Alert, Switch, Text, View } from 'react-native';
import { Button, Card, Heading, Page, Row, styles } from '../components/UI';
import { Shield } from '../components/Art';
import type { Measurements } from '../native/device';
import { colors } from '../theme';

export function Settings({
  data,
  auto,
  updateAuto,
  alerts,
  updateAlerts,
  logout,
  controls,
}: {
  data: Measurements;
  auto: boolean;
  updateAuto: (value: boolean) => void;
  alerts: boolean;
  updateAlerts: (value: boolean) => void;
  logout: () => void;
  controls?: React.ReactNode;
}) {
  return (
    <Page>
      <Heading
        title="Settings"
        subtitle="Choose how SmartGuard works on this device."
      />
      <Card>
        <Text style={styles.label}>Monitoring</Text>
        <View style={styles.row}>
          <Text style={[styles.body, styles.flex]}>
            Refresh automatically in the foreground
          </Text>
          <Switch
            accessibilityLabel="Refresh automatically in the foreground"
            value={auto}
            onValueChange={updateAuto}
            trackColor={{ true: colors.inkRed }}
          />
        </View>
      </Card>
      <Card>
        <Text style={styles.label}>Notifications</Text>
        <View style={styles.row}>
          <Text style={[styles.body, styles.flex]}>
            Show unread health alert count
          </Text>
          <Switch
            accessibilityLabel="Show unread health alert count"
            value={alerts}
            onValueChange={updateAlerts}
            trackColor={{ true: colors.inkRed }}
          />
        </View>
        <Text style={styles.body}>
          Health alerts can be read here even when Android notifications are
          disabled.
        </Text>
      </Card>
      <Card>
        <Text style={styles.label}>Appearance</Text>
        <Row label="Theme" value="SmartGuard light" />
        <Text style={styles.body}>Additional themes are coming soon.</Text>
      </Card>
      <Card>
        <Text style={styles.label}>Data and privacy</Text>
        <Text style={styles.body}>
          Measurements are saved locally. Cloud uploads occur only when you
          explicitly sync while signed in. Local health history belongs to this
          installation, not an individual account.
        </Text>
      </Card>
      <Card>
        <Text style={styles.label}>Device information</Text>
        <Row label="Manufacturer" value={data.manufacturer} />
        <Row label="Model" value={data.model} />
        <Row label="Android" value={data.android} />
      </Card>
      <Card tone="rose">
        <Shield size={40} />
        <Text style={styles.label}>About SmartGuard AI</Text>
        <Text style={styles.body}>
          HDSE final project · final development branch
        </Text>
      </Card>
      {controls}
      <Button
        label="Log out"
        onPress={() =>
          Alert.alert(
            'Log out?',
            'Your session and remembered offline profile will be cleared.',
            [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Log out', onPress: logout },
            ],
          )
        }
      />
    </Page>
  );
}
