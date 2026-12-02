import React, { useEffect, useState } from 'react';
import {
  Image,
  Linking,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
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
import { deviceBridge } from '../native/device';
import { assess, Identity, validImei } from '../services/authenticity';
import { colors } from '../theme';
import { ReferencePhoto, referencePhoto } from '../services/referenceImages';

export function ReferenceArt({
  identity,
  onCompare,
}: {
  identity: Identity;
  onCompare?: () => void;
}) {
  const reference = assess(identity).reference;
  const [photo, setPhoto] = useState<{ name: string; value: ReferencePhoto }>();
  const [pending, setPending] = useState(false);
  const [open, setOpen] = useState(false);
  const name = reference?.name;
  const maker = reference?.maker;
  useEffect(() => {
    if (!name || !maker) return;
    const controller = new AbortController();
    let live = true;
    setPending(true);
    const timer = setTimeout(() => controller.abort(), 6000);
    referencePhoto(name, maker, controller.signal).then(value => {
      if (live) {
        setPhoto(value ? { name, value } : undefined);
        setPending(false);
      }
    });
    return () => {
      live = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [name, maker]);
  const image = photo?.name === name ? photo?.value : undefined;
  return (
    <Card tone="rose">
      {image ? (
        <>
          <Image
            source={{ uri: image.uri }}
            resizeMode="contain"
            style={local.image}
            onError={() => setPhoto(undefined)}
            accessibilityLabel={`${name} reference photo`}
          />
          <Text style={styles.body}>
            {image.credit} · {image.license}
          </Text>
          <Button
            secondary
            label="Enlarge reference photo"
            onPress={() => setOpen(true)}
          />
          <Button
            secondary
            label="Photo source and licence"
            onPress={() => Linking.openURL(image.source).catch(() => {})}
          />
          <Modal
            visible={open}
            onRequestClose={() => setOpen(false)}
            animationType="fade"
          >
            <View style={local.modal}>
              <Image
                source={{ uri: image.uri }}
                resizeMode="contain"
                style={local.large}
                accessibilityLabel={`Enlarged ${name} reference photo`}
              />
              <Button
                label="Close reference photo"
                onPress={() => setOpen(false)}
              />
            </View>
          </Modal>
        </>
      ) : (
        <>
          <Illustration />
          <Text style={styles.body}>
            {pending && name
              ? 'Looking for a licensed reference photo…'
              : 'Generic illustration · model reference photo unavailable'}
          </Text>
        </>
      )}
      {onCompare && (
        <Button
          secondary
          label="Reference and comparison guide"
          onPress={onCompare}
        />
      )}
    </Card>
  );
}

export function ImeiForm() {
  const [imei, setImei] = useState('');
  return (
    <Card>
      <Text style={styles.label}>Optional IMEI format check</Text>
      <Text style={styles.body}>
        Enter your IMEI manually. It stays in this screen and is excluded from
        saved reports.
      </Text>
      <TextInput
        accessibilityLabel="IMEI"
        value={imei}
        onChangeText={value => setImei(value.replace(/[^0-9]/g, ''))}
        keyboardType="number-pad"
        maxLength={15}
        style={local.input}
        placeholder="15 digits"
      />
      {!!imei && (
        <Text style={styles.body}>
          {validImei(imei)
            ? 'Format and checksum valid.'
            : 'Enter 15 digits with a valid checksum.'}
        </Text>
      )}
      <Text style={styles.body}>
        For Sri Lankan registration, follow the current instructions published
        by TRCSL. A valid checksum or registration does not establish
        authenticity.
      </Text>
      <Button
        secondary
        label="Open official TRCSL website"
        onPress={() =>
          Linking.openURL('https://www.trc.gov.lk/').catch(() => {})
        }
      />
    </Card>
  );
}

export function IdentityScreen({
  kind,
  initial,
  onScan,
  onCompare,
}: {
  kind: 'information' | 'authenticity' | 'reference';
  initial: Identity;
  onScan: (value: Identity) => void;
  onCompare?: () => void;
}) {
  const [identity, setIdentity] = useState(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [timestamp, setTimestamp] = useState<number>();
  const assessment = assess(identity);
  const scan = async () => {
    setBusy(true);
    try {
      const next: Identity = await deviceBridge().identify();
      setIdentity(next);
      onScan(next);
      setTimestamp(Date.now());
      setError('');
    } catch {
      setError('Device identity could not be read.');
    } finally {
      setBusy(false);
    }
  };
  const initialScan = React.useRef(scan);
  useEffect(() => {
    initialScan.current();
  }, []);
  const renderValue = (value: unknown) =>
    value === undefined || value === 'unknown'
      ? undefined
      : Array.isArray(value)
      ? value.join(', ') || 'None reported'
      : String(value);
  return (
    <Page bottom>
      <Heading
        title={
          kind === 'information'
            ? 'Device information'
            : kind === 'authenticity'
            ? 'SmartGuard Authenticity Check'
            : 'Reference comparison'
        }
        subtitle={
          assessment.reference?.name ??
          (identity.model
            ? `${identity.model} · commercial identity unverified`
            : 'Android identity unavailable')
        }
      />
      <ReferenceArt identity={identity} onCompare={onCompare} />
      <Button
        label={busy ? 'Reading Android identity…' : 'Rescan device'}
        onPress={() => {
          if (!busy) scan();
        }}
      />
      {!!error && <Text style={styles.body}>{error}</Text>}
      {kind === 'information' && (
        <Card>
          {(
            [
              'manufacturer',
              'brand',
              'model',
              'device',
              'product',
              'board',
              'hardware',
              'socManufacturer',
              'socModel',
              'abis',
              'cores',
              'ramTotal',
              'storageTotal',
              'width',
              'height',
              'density',
              'refreshRate',
              'android',
              'api',
              'fingerprint',
              'securityPatch',
              'buildTags',
              'features',
              'sensors',
              'cameras',
            ] as const
          ).map(key => (
            <Row key={key} label={key} value={renderValue(identity[key])} />
          ))}
        </Card>
      )}
      {kind === 'authenticity' && (
        <>
          <Card tone="cream">
            <Chip text={assessment.overall} />
            <Text style={styles.body}>
              Compare suspicious results with manufacturer documentation and
              inspect the physical device. Android strings can be changed or
              spoofed.
            </Text>
            <Row
              label="Scan time"
              value={
                timestamp ? new Date(timestamp).toLocaleString() : undefined
              }
            />
          </Card>
          {assessment.checks.map(check => (
            <Card key={check.label}>
              <Text style={styles.label}>{check.label}</Text>
              <Chip
                text={check.status}
                tone={check.status === 'Matched' ? 'green' : 'rose'}
              />
              <Row label="Observed" value={check.observed} />
              <Row label="Reference" value={check.expected} />
              <Text style={styles.body}>{check.reason}</Text>
            </Card>
          ))}
          <ImeiForm />
        </>
      )}
      {kind === 'reference' && (
        <Card>
          <Text style={styles.label}>Inspect the physical device</Text>
          <Text style={styles.body}>
            Compare camera layout, manufacturer logo, display shape, button
            positions, frame, and charging port with the manufacturer’s
            reference. Check multiple angles.
          </Text>
        </Card>
      )}
      {assessment.reference && (
        <Button
          secondary
          label="Open manufacturer specifications"
          onPress={() =>
            Linking.openURL(assessment.reference!.source).catch(() => {})
          }
        />
      )}
    </Page>
  );
}

const local = StyleSheet.create({
  image: { height: 220, width: '100%' },
  modal: { flex: 1, backgroundColor: colors.white, padding: 24 },
  large: { flex: 1, width: '100%' },
  input: { color: colors.ink, minHeight: 48 },
});
