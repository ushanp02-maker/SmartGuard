import React, { useState } from 'react';
import { Alert, Text } from 'react-native';
import { Button, Card, Row, styles } from '../components/UI';
import type { User } from '../services/contracts';
import {
  CloudDevice,
  cloudDevices,
  cloudSamples,
  deleteCloudDevice,
  syncHealth,
} from '../services/cloud';
import type { Measurements } from '../native/device';
import { forecastHealth, timeLabel } from '../services/forecast';

export function CloudControls({
  user,
  data,
}: {
  user: User;
  data: Measurements;
}) {
  const [devices, setDevices] = useState<CloudDevice[]>([]);
  const [history, setHistory] = useState<Measurements[]>([]);
  const [selected, setSelected] = useState<string>();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const cloud = user.cloud;
  const execute = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      await work();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Server unavailable.');
    } finally {
      setBusy(false);
    }
  };
  if (!cloud)
    return (
      <Card>
        <Text style={styles.label}>Cloud account</Text>
        <Text style={styles.body}>
          Offline guest mode. Sign out and connect to your team’s SmartGuard
          HTTPS server to use account-based device backup.
        </Text>
      </Card>
    );
  return (
    <Card>
      <Text style={styles.label}>Account and device backup</Text>
      <Row label="Signed in as" value={user.email} />
      <Text style={styles.body}>
        Sync uploads up to 30 days of locally recorded health readings to this
        account. Do not sync a shared phone without permission. IMEI, inspection
        photos and location are not uploaded.
      </Text>
      <Button
        label={busy ? 'Working…' : 'Sync this phone'}
        onPress={() =>
          Alert.alert(
            'Upload health history?',
            'This sends the phone’s recorded measurements to your configured server.',
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Sync',
                onPress: () =>
                  execute(async () => {
                    const count = await syncHealth(
                      cloud,
                      [data.manufacturer, data.model]
                        .filter(Boolean)
                        .join(' ') || 'Android phone',
                    );
                    setMessage(`Synced ${count} sampled readings.`);
                    setDevices(await cloudDevices(cloud));
                  }),
              },
            ],
          )
        }
      />
      <Button
        secondary
        label="Refresh backed-up devices"
        onPress={() =>
          execute(async () => {
            setDevices(await cloudDevices(cloud));
            setMessage('Device list refreshed.');
          })
        }
      />
      {devices.map(device => (
        <Card key={device.id}>
          <Row
            label={device.label}
            value={new Date(device.updated).toLocaleDateString()}
          />
          <Button
            secondary
            label="View backed-up history"
            onPress={() =>
              execute(async () => {
                setHistory(await cloudSamples(cloud, device.id));
                setSelected(device.id);
              })
            }
          />
          <Button
            secondary
            label="Delete server backup"
            onPress={() =>
              Alert.alert('Delete server backup?', device.label, [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Delete',
                  style: 'destructive',
                  onPress: () =>
                    execute(async () => {
                      await deleteCloudDevice(cloud, device.id);
                      setDevices(await cloudDevices(cloud));
                      setHistory([]);
                      setSelected(undefined);
                    }),
                },
              ])
            }
          />
        </Card>
      ))}
      {selected && (
        <>
          <Row label="Backed-up sample count" value={String(history.length)} />
          {history.length > 0 && (
            <Row
              label="Latest reading"
              value={new Date(history[0].timestamp ?? 0).toLocaleString()}
            />
          )}
          {forecastHealth(history).map(f => (
            <Row
              key={f.id}
              label={f.title}
              value={
                f.etaHours === undefined ? f.status : timeLabel(f.etaHours)
              }
            />
          ))}
        </>
      )}
      {!!message && <Text style={styles.body}>{message}</Text>}
    </Card>
  );
}
