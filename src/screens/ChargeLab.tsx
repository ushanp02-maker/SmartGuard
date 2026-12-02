import React, { useCallback, useEffect, useState } from 'react';
import { Alert, AppState, StyleSheet, Text, TextInput } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import {
  Button,
  Card,
  Chip,
  Heading,
  Page,
  Row,
  styles,
} from '../components/UI';
import { Illustration } from '../components/Art';
import { format, Measurements, readDevice } from '../native/device';
import {
  ChargeTest,
  chargingPower,
  chargeStats,
  records,
  saveRecord,
} from '../services/investment';
import { colors } from '../theme';

function units(value?: number, suffix = '') {
  return value === undefined ? 'Unavailable' : `${value.toFixed(2)}${suffix}`;
}
function Results({ item }: { item: ChargeTest }) {
  const { stats } = item;
  return (
    <Card>
      <Text style={styles.label}>
        {item.charger} · {item.cable}
      </Text>
      <Text style={styles.body}>
        {new Date(item.timestamp).toLocaleString()}
      </Text>
      <Chip text={stats.recommendation} tone="cream" />
      <Row
        label="Samples with valid power"
        value={`${stats.validPower} / ${stats.samples}`}
      />
      <Row
        label="Average battery current"
        value={units(stats.current, ' mA')}
      />
      <Row
        label="Average battery-side power"
        value={units(stats.average, ' W')}
      />
      <Row label="Peak battery-side power" value={units(stats.peak, ' W')} />
      <Row
        label="Power standard deviation"
        value={units(stats.variability, ' W')}
      />
      <Row
        label="Temperature change"
        value={units(stats.temperatureChange, ' °C')}
      />
      <Row label="Charge change" value={units(stats.percentageChange, ' pp')} />
      <Row label="Observed interruptions" value={String(stats.interruptions)} />
      <Row
        label="Observed duration"
        value={units(
          stats.duration === undefined ? undefined : stats.duration / 1000,
          ' s',
        )}
      />
    </Card>
  );
}
export function ChargeLab({
  start,
  compare,
}: {
  start: () => void;
  compare: () => void;
}) {
  return (
    <Page bottom>
      <Heading
        title="SmartGuard ChargeLab"
        subtitle="Compare charger and cable combinations on this phone."
      />
      <Illustration kind="charging" />
      <Card tone="cream">
        <Text style={styles.body}>
          Use comparable starting charge and temperature. Keep screen use and
          background activity consistent. Charging tapers near full and depends
          on phone and battery limits. Reported power estimates battery-side
          input only.
        </Text>
      </Card>
      <Button label="Start a charging test" onPress={start} />
      <Button secondary label="Saved tests and comparison" onPress={compare} />
    </Page>
  );
}
export function LiveCharge({ done }: { done: () => void }) {
  const [charger, setCharger] = useState('');
  const [cable, setCable] = useState('');
  const [started, setStarted] = useState<number>();
  const [elapsed, setElapsed] = useState(0);
  const [samples, setSamples] = useState<Measurements[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const latest = samples[samples.length - 1];
  const stats = chargeStats(samples);
  useEffect(() => {
    if (started === undefined) return;
    let live = true;
    let pending = false;
    const tick = async () => {
      setElapsed(Date.now() - started);
      if (pending || AppState.currentState !== 'active') return;
      pending = true;
      try {
        const sample = await readDevice();
        if (live) {
          setSamples(old => [...old.slice(-1799), sample]);
          setError('');
        }
      } catch {
        if (live) setError('Live readings could not be retrieved.');
      } finally {
        pending = false;
      }
    };
    tick();
    const timer = setInterval(tick, 2000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [started]);
  const stop = async () => {
    if (started === undefined || saving || !samples.length) return;
    setSaving(true);
    const item = {
      charger: charger.trim(),
      cable: cable.trim(),
      timestamp: started,
      stats,
    };
    try {
      await saveRecord('charge_test', item);
      setStarted(undefined);
      done();
    } catch {
      Alert.alert('Could not save the charging test');
    } finally {
      setSaving(false);
    }
  };
  return (
    <Page bottom>
      <Heading title="Live charging test" />
      <TextInput
        accessibilityLabel="Charger name"
        placeholder="Charger name"
        value={charger}
        editable={started === undefined}
        onChangeText={setCharger}
        maxLength={80}
        style={local.input}
      />
      <TextInput
        accessibilityLabel="Cable name"
        placeholder="Cable name"
        value={cable}
        editable={started === undefined}
        onChangeText={setCable}
        maxLength={80}
        style={local.input}
      />
      {started === undefined ? (
        <Button
          label="Begin test"
          onPress={() => {
            if (!charger.trim() || !cable.trim()) {
              Alert.alert('Enter a charger and cable name');
              return;
            }
            setSamples([]);
            setElapsed(0);
            setStarted(Date.now());
          }}
        />
      ) : (
        <>
          <Card tone="rose">
            <Row label="Elapsed" value={`${Math.floor(elapsed / 1000)} s`} />
            <Row label="Charging status" value={latest?.chargingStatus} />
            <Row label="Source" value={latest?.source} />
            <Row label="Charge" value={format(latest?.batteryPercent, '%')} />
            <Row
              label="Temperature"
              value={format(latest?.temperature, ' °C')}
            />
            <Row label="Voltage" value={format(latest?.voltage, ' V')} />
            <Row
              label="Reported current"
              value={units(
                latest?.currentUa === undefined
                  ? undefined
                  : latest.currentUa / 1000,
                ' mA',
              )}
            />
            <Row
              label="Reported average current"
              value={units(
                latest?.averageCurrentUa === undefined
                  ? undefined
                  : latest.averageCurrentUa / 1000,
                ' mA',
              )}
            />
            <Row
              label="Charge counter"
              value={format(latest?.chargeCounterUah, ' µAh')}
            />
            <Row
              label="Estimated battery power"
              value={units(latest && chargingPower(latest), ' W')}
            />
          </Card>
          <Text style={styles.body}>
            Positive charging current is required for power. Unsupported, zero
            or inverted current can leave power unavailable.
          </Text>
          <Results item={{ charger, cable, timestamp: started, stats }} />
          {!!error && <Text style={styles.body}>{error}</Text>}
          <Button
            label={saving ? 'Saving…' : 'Stop and save test'}
            onPress={stop}
          />
          <Button
            secondary
            label="Discard test"
            onPress={() => setStarted(undefined)}
          />
        </>
      )}
    </Page>
  );
}
export function CompareCharge() {
  const [list, setList] = useState<ChargeTest[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [message, setMessage] = useState('Loading charging tests…');
  useFocusEffect(
    useCallback(() => {
      let live = true;
      records<ChargeTest>('charge_test')
        .then(items => {
          if (live) {
            setList(items);
            setSelected([]);
            setMessage('No saved charging tests.');
          }
        })
        .catch(() => {
          if (live) setMessage('Saved tests could not be loaded.');
        });
      return () => {
        live = false;
      };
    }, []),
  );
  return (
    <Page bottom>
      <Heading
        title="Compare charging tests"
        subtitle="Select up to two saved runs. Compare only similar starting conditions."
      />
      {!list.length && <Text style={styles.body}>{message}</Text>}
      {list.map((item, index) => (
        <Button
          key={index}
          secondary
          label={`${selected.includes(index) ? 'Selected · ' : ''}${
            item.charger
          } / ${item.cable} · ${new Date(item.timestamp).toLocaleString()}`}
          onPress={() =>
            setSelected(old =>
              old.includes(index)
                ? old.filter(entry => entry !== index)
                : [...old.slice(-1), index],
            )
          }
        />
      ))}
      {selected.map(index => (
        <Results key={index} item={list[index]} />
      ))}
    </Page>
  );
}

const local = StyleSheet.create({
  input: { minHeight: 48, color: colors.ink },
});
