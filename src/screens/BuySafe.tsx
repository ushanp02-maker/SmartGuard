import React, { useCallback, useState } from 'react';
import {
  Alert,
  Image,
  NativeModules,
  Modal,
  PermissionsAndroid,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import {
  Button,
  Card,
  Chip,
  Heading,
  Metric,
  Page,
  Row,
  styles,
} from '../components/UI';
import { ImeiForm, ReferenceArt } from './Identity';
import { Identity, assess } from '../services/authenticity';
import {
  advisory,
  DiagnosticResult,
  DiagnosticStatus,
  records,
  Report,
  reportText,
} from '../services/investment';
import { bytes, deviceBridge, format, Measurements } from '../native/device';
import { colors } from '../theme';

export const diagnostics = [
  ['Touchscreen', 'touch'],
  ['Display', 'display'],
  ['Vibration', 'vibration'],
  ['Flashlight', 'flashlight'],
  ['Speaker', 'speaker'],
  ['Microphone', 'microphone'],
  ['Front camera', 'front'],
  ['Rear camera', 'rear'],
  ['Accelerometer', '1'],
  ['Gyroscope', '4'],
  ['Proximity', '8'],
  ['Ambient light', '5'],
  ['Magnetic field', '2'],
  ['Bluetooth', 'bluetooth'],
  ['Wi-Fi', 'wifi'],
  ['GPS', 'gps'],
  ['Charging connection', 'charging'],
  ['Storage availability', 'storage'],
  ['Battery and thermal', 'battery'],
] as const;
export type Diagnostic = (typeof diagnostics)[number][1];
const displayColors = ['#FF0000', '#00FF00', '#0000FF', '#FFFFFF', '#000000'];
const permissions = {
  microphone: PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
  bluetooth: PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
  gps: PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
};
const getDiagnostics = () => NativeModules.SmartGuardDiagnostics;
function checkStatus(result: DiagnosticResult | undefined) {
  return result?.status ?? 'Not tested';
}

export function BuySafe({
  identity,
  data,
  mode,
  choose,
  open,
  finish,
  saved,
  authenticity,
}: {
  identity: Identity;
  data: Measurements;
  mode?: string;
  choose: (mode: string) => void;
  open: () => void;
  finish: () => void;
  saved: () => void;
  authenticity: () => void;
}) {
  const reference = assess(identity);
  return (
    <Page bottom>
      <Heading
        title="SmartGuard BuySafe"
        subtitle="Buy Smart. Own Longer. Sell Confidently."
      />
      <ReferenceArt identity={identity} />
      <Card tone="cream">
        <Text style={styles.label}>
          {reference.reference?.name ??
            identity.model ??
            'Device identification unavailable'}
        </Text>
        <Chip text={reference.overall} />
        <Row label="Battery" value={format(data.batteryPercent, '%')} />
        <Row
          label="Battery temperature"
          value={format(data.temperature, ' °C')}
        />
        <Row label="Charging" value={data.chargingStatus} />
        <Row label="Android thermal status" value={data.thermal} />
        <Row label="Available RAM" value={bytes(data.ramAvailable)} />
        <Row label="Available storage" value={bytes(data.storageAvailable)} />
        <Button
          secondary
          label="Review authenticity checks"
          onPress={authenticity}
        />
      </Card>
      <Button
        label="Start brand-new phone inspection"
        onPress={() => choose('Brand-new smartphone')}
      />
      <Button
        label="Start second-hand phone inspection"
        onPress={() => choose('Second-hand smartphone')}
      />
      {mode && (
        <Card>
          <Text style={styles.label}>{mode} inspection in progress</Text>
          <Button secondary label="Continue hardware checks" onPress={open} />
          <Button label="Review inspection results" onPress={finish} />
        </Card>
      )}
      <ImeiForm />
      <Button secondary label="Saved inspections" onPress={saved} />
    </Page>
  );
}

export function DiagnosticList({
  results,
  open,
}: {
  results: Record<string, DiagnosticResult>;
  open: (test: Diagnostic) => void;
}) {
  return (
    <Page bottom>
      <Heading
        title="Hardware diagnostics"
        subtitle="Run each check and record the outcome you observed."
      />
      {diagnostics.map(([label, id]) => (
        <Metric
          key={id}
          name={label}
          value={checkStatus(results[id])}
          icon="Monitor"
          onPress={() => open(id)}
        />
      ))}
    </Page>
  );
}

export function DiagnosticScreen({
  test,
  data,
  save,
  previous,
}: {
  test: Diagnostic;
  data: Measurements;
  save: (value: DiagnosticResult) => Promise<void>;
  previous?: DiagnosticResult;
}) {
  const label = diagnostics.find(([, id]) => id === test)![0];
  const [touched, setTouched] = useState<number[]>([]);
  const [pattern, setPattern] = useState<number>();
  const [patternsInspected, setPatternsInspected] = useState(false);
  const [values, setValues] = useState<number[]>([]);
  const [detail, setDetail] = useState('');
  const [status, setStatus] = useState<DiagnosticStatus>();
  const [photo, setPhoto] = useState<string>();
  const [busy, setBusy] = useState(false);
  const sensorType = Number(test);
  useFocusEffect(
    useCallback(() => {
      const bridge = getDiagnostics();
      let live = true;
      let timer: ReturnType<typeof setInterval> | undefined;
      if (sensorType && bridge) {
        bridge
          .startSensor(sensorType)
          .then((supported: boolean) => {
            if (!live) return;
            if (!supported) {
              setStatus('Not supported');
              return;
            }
            timer = setInterval(async () => {
              try {
                const reading: number[] = await bridge.sensor(sensorType);
                if (live) setValues(reading);
              } catch {
                if (live) setStatus('Inconclusive');
              }
            }, 300);
          })
          .catch(() => {
            if (live) setStatus('Inconclusive');
          });
      }
      return () => {
        live = false;
        if (timer !== undefined) clearInterval(timer);
        bridge?.stop();
      };
    }, [sensorType]),
  );

  const store = async (result: DiagnosticStatus, message = detail) => {
    try {
      await save({
        label,
        status: result,
        detail: message || 'Result recorded from this test.',
      });
      setStatus(result);
    } catch {
      Alert.alert('Could not save the diagnostic result');
    }
  };
  const run = async () => {
    if (busy) return;
    setBusy(true);
    setStatus(undefined);
    setDetail('');
    try {
      const permission =
        test === 'microphone' || test === 'gps' || test === 'bluetooth'
          ? permissions[test]
          : undefined;
      if (
        permission &&
        !(test === 'bluetooth' && Number(Platform.Version) < 31)
      ) {
        const granted =
          test === 'gps'
            ? (
                await PermissionsAndroid.requestMultiple([
                  PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
                  PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
                ])
              )[permission]
            : await PermissionsAndroid.request(permission);
        if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
          await store(
            'Permission denied',
            'Android permission was not granted.',
          );
          return;
        }
      }
      if (test === 'front' || test === 'rear') {
        const uri = await getDiagnostics().capture(test === 'front');
        setPhoto(uri ?? undefined);
        setDetail(
          uri
            ? 'Confirm the intended lens was used and inspect the thumbnail.'
            : 'No thumbnail returned by the camera app.',
        );
        if (!uri) setStatus('Inconclusive');
        return;
      }
      if (test === 'charging' || test === 'storage' || test === 'battery') {
        const observation =
          test === 'charging'
            ? [data.chargingStatus, data.source].filter(Boolean).join(' · ')
            : test === 'storage'
            ? bytes(data.storageAvailable)
            : [
                data.batteryHealth,
                data.thermal,
                format(data.temperature, ' °C'),
              ]
                .filter(Boolean)
                .join(' · ');
        const valid =
          test === 'charging'
            ? !!data.chargingStatus && !!data.source
            : test === 'storage'
            ? data.storageAvailable !== undefined
            : !!data.batteryHealth &&
              !!data.thermal &&
              data.temperature !== undefined;
        const ok =
          test === 'charging'
            ? data.chargingStatus === 'Charging'
            : test === 'storage'
            ? (data.storageAvailable ?? 0) >= 1024 ** 3
            : data.batteryHealth === 'Good' &&
              (data.temperature ?? 0) < 43 &&
              ['None', 'Light'].includes(data.thermal ?? '');
        const warning = test === 'storage' || test === 'battery';
        await store(
          valid
            ? ok
              ? 'Passed'
              : warning
              ? 'Failed'
              : 'Inconclusive'
            : 'Inconclusive',
          observation || 'Reading unavailable.',
        );
        setDetail(observation);
        return;
      }
      const result = await getDiagnostics().action(test);
      if (!result) {
        setStatus('Inconclusive');
        return;
      }
      if (!result.supported) {
        await store(
          'Not supported',
          'Android did not report available hardware.',
        );
        return;
      }
      const message =
        test === 'microphone'
          ? `Peak input during sample: ${
              result.value ?? 'Unavailable'
            } (Android amplitude units).`
          : test === 'gps'
          ? `GPS ${result.on ? 'enabled' : 'disabled'}. ${
              result.value === undefined
                ? 'No recent satellite fix.'
                : `Satellite fix age: ${Math.round(result.value)} s.`
            }`
          : result.on === undefined
          ? 'Confirm that you noticed the test output.'
          : `Android reports ${result.on ? 'on' : 'off'}.`;
      setDetail(message);
      if (
        test === 'bluetooth' ||
        test === 'wifi' ||
        test === 'gps' ||
        test === 'microphone'
      ) {
        const passed =
          test === 'gps'
            ? result.on && result.value !== undefined && result.value <= 60
            : test === 'microphone'
            ? (result.value ?? 0) > 0
            : result.on;
        await store(passed ? 'Passed' : 'Inconclusive', message);
      }
    } catch (error) {
      const denied = (error as { code?: string })?.code === 'PERMISSION_DENIED';
      await store(
        denied ? 'Permission denied' : 'Inconclusive',
        denied
          ? 'Android reported denied access.'
          : 'Android could not complete the test.',
      );
    } finally {
      setBusy(false);
    }
  };
  if (pattern !== undefined) {
    return (
      <Modal
        visible
        onRequestClose={() => setPattern(undefined)}
        statusBarTranslucent
        navigationBarTranslucent
      >
        <Pressable
          accessibilityLabel="Next full screen test colour"
          accessibilityRole="button"
          style={[local.pattern, { backgroundColor: displayColors[pattern] }]}
          onPress={() => {
            if (pattern + 1 < displayColors.length) setPattern(pattern + 1);
            else {
              setPattern(undefined);
              setPatternsInspected(true);
            }
          }}
        />
      </Modal>
    );
  }
  const canConfirm =
    (test === 'display' && patternsInspected) ||
    test === 'touch' ||
    values.length > 0 ||
    !!photo ||
    (!!detail &&
      ['speaker', 'flashlight', 'vibration'].includes(test) &&
      !status);
  return (
    <Page bottom>
      <Heading
        title={label}
        subtitle={
          test === 'touch'
            ? 'Tap every tile. Remaining tiles show areas yet to be checked.'
            : test === 'display'
            ? 'Tap the test pattern to advance through five colours. Inspect for dead pixels, discoloration, or damage.'
            : sensorType
            ? 'Move the phone, cover the proximity sensor, or vary the light as appropriate. Observe whether readings respond.'
            : test === 'gps'
            ? 'Allow precise location and move outdoors if necessary. SmartGuard records fix age only, without storing coordinates.'
            : test === 'microphone'
            ? 'Speak during the 2.5-second sample. Temporary audio is deleted after the test.'
            : test === 'front' || test === 'rear'
            ? 'The system camera opens outside SmartGuard. Switch to the intended lens manually if needed.'
            : undefined
        }
      />
      <Chip text={status ?? checkStatus(previous)} />
      {!detail && previous && (
        <Text style={styles.body}>{previous.detail}</Text>
      )}
      {test === 'touch' ? (
        <>
          <View style={local.grid}>
            {Array.from({ length: 20 }, (_, i) => (
              <Pressable
                key={i}
                accessibilityRole="button"
                accessibilityLabel={`Touch tile ${i + 1}`}
                style={[local.tile, touched.includes(i) && local.filled]}
                onPress={() =>
                  setTouched(old => (old.includes(i) ? old : [...old, i]))
                }
              />
            ))}
          </View>
          <Text style={styles.body}>{touched.length} of 20 touched</Text>
          <Button
            secondary
            label="Reset touch grid"
            onPress={() => setTouched([])}
          />
          <Button
            label="Save grid result"
            onPress={() =>
              store(
                touched.length === 20 ? 'Passed' : 'Inconclusive',
                `${touched.length} of 20 regions touched.`,
              )
            }
          />
        </>
      ) : test === 'display' ? (
        <Button
          label="Show display patterns"
          onPress={() => {
            setPatternsInspected(false);
            setPattern(0);
          }}
        />
      ) : sensorType ? (
        <Card>
          <Text style={styles.label}>
            {values.length
              ? values.map(value => value.toFixed(2)).join(' · ')
              : 'Waiting for live readings'}
          </Text>
          <Text style={styles.body}>
            {test === '8'
              ? 'Distance in cm'
              : test === '5'
              ? 'Illuminance in lux'
              : test === '1'
              ? 'Acceleration in m/s²'
              : test === '4'
              ? 'Angular velocity in rad/s'
              : 'Magnetic field in µT'}
          </Text>
        </Card>
      ) : (
        <Button label={busy ? 'Testing…' : 'Run diagnostic'} onPress={run} />
      )}
      {!!detail && <Text style={styles.body}>{detail}</Text>}
      {photo && (
        <Image
          source={{ uri: photo }}
          style={local.photo}
          resizeMode="contain"
          accessibilityLabel="Local camera thumbnail"
        />
      )}
      {canConfirm && test !== 'touch' && (
        <>
          <Button
            secondary
            label="Confirm it worked"
            onPress={() => store('User-confirmed')}
          />
          <Button
            secondary
            label="Report a problem"
            onPress={() =>
              store(
                'Failed',
                'A problem was reported during this hardware test.',
              )
            }
          />
        </>
      )}
      {status === 'Not supported' && (
        <Button
          secondary
          label="Save unsupported result"
          onPress={() =>
            store('Not supported', 'Android did not expose this sensor.')
          }
        />
      )}
    </Page>
  );
}

export function ReportScreen({
  value,
  onSave,
}: {
  value: Report;
  onSave?: () => Promise<void>;
}) {
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const content = reportText(value);
  return (
    <Page bottom>
      <Heading
        title="Inspection results"
        subtitle={new Date(value.timestamp).toLocaleString()}
      />
      <Card tone="cream">
        <Chip text={advisory(value)} />
      </Card>
      <Card>
        <Text selectable style={styles.body}>
          {content}
        </Text>
      </Card>
      <Button
        label="Share inspection summary"
        onPress={() =>
          Share.share({ title: 'SmartGuard BuySafe', message: content }).catch(
            () => Alert.alert('Sharing unavailable'),
          )
        }
      />
      <Button
        secondary
        label="Export PDF / print"
        onPress={() => {
          try {
            deviceBridge()
              .printReport(content)
              .catch(() => Alert.alert('PDF export unavailable'));
          } catch {
            Alert.alert('PDF export requires Android');
          }
        }}
      />
      {onSave && (
        <Button
          secondary
          label={
            saved
              ? 'Saved locally'
              : saving
              ? 'Saving…'
              : 'Save inspection locally'
          }
          onPress={async () => {
            if (saved || saving) return;
            setSaving(true);
            try {
              await onSave();
              setSaved(true);
            } catch {
              Alert.alert('Could not save the inspection');
            } finally {
              setSaving(false);
            }
          }}
        />
      )}
    </Page>
  );
}

export function SavedReports({ open }: { open: (report: Report) => void }) {
  const [list, setList] = useState<Report[]>([]);
  const [state, setState] = useState('Loading inspections…');
  useFocusEffect(
    useCallback(() => {
      let live = true;
      records<Report>('inspection_report')
        .then(items => {
          if (live) {
            setList(items);
            setState('No saved inspections.');
          }
        })
        .catch(() => {
          if (live) setState('Saved inspections could not be loaded.');
        });
      return () => {
        live = false;
      };
    }, []),
  );
  return (
    <Page bottom>
      <Heading title="Saved inspections" />
      {!list.length && <Text style={styles.body}>{state}</Text>}
      {list.map((item, index) => (
        <Metric
          key={index}
          name={`${item.identity.model ?? 'Android device'} · ${item.mode}`}
          value={new Date(item.timestamp).toLocaleString()}
          icon="History"
          onPress={() => open(item)}
        />
      ))}
    </Page>
  );
}

const local = StyleSheet.create({
  pattern: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  tile: {
    width: '23%',
    minHeight: 52,
    borderRadius: 8,
    backgroundColor: colors.rose,
    borderColor: colors.border,
    borderWidth: 1,
  },
  filled: { backgroundColor: colors.yellow },
  photo: { height: 240, width: '100%' },
});
