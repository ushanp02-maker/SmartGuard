import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import {
  assess,
  identifyReference,
  Identity,
  validImei,
} from '../services/authenticity';
import { colors } from '../theme';
import { fetchModelName, nameSource } from '../services/modelLookup';
import { ReferencePhoto, referencePhoto } from '../services/referenceImages';

export function ReferenceArt({
  identity,
  lookupName,
  onCompare,
}: {
  identity: Identity;
  lookupName?: string;
  onCompare?: () => void;
}) {
  const reference = identifyReference(identity);
  const name = reference?.name ?? lookupName;
  const maker = reference?.maker ?? identity.manufacturer;
  const imageSet = reference?.localImageSet;
  type ViewPhoto = {
    label: string;
    uri: string;
    credit: string;
    source: string;
  };
  const [photos, setPhotos] = useState<{ name: string; images: ViewPhoto[] }>();
  const [pending, setPending] = useState(false);
  const [selected, setSelected] = useState<ViewPhoto>();
  useEffect(() => {
    if (!name || !maker) return;
    let live = true;
    const controller = new AbortController();
    const finish = (images: ViewPhoto[]) => {
      if (live) {
        setPhotos({ name, images });
        setPending(false);
      }
    };
    setPending(true);
    setSelected(undefined);
    const timeout = setTimeout(() => controller.abort(), 6000);
    if (imageSet) {
      (async () => {
        const result: { view: string; uri: string }[] =
          await deviceBridge().bundledReferenceImages(imageSet);
        finish(
          result
            .filter(
              photo =>
                ['front', 'rear'].includes(photo.view) &&
                photo.uri.startsWith('data:image/jpeg;base64,'),
            )
            .map(photo => ({
              label: photo.view === 'front' ? 'Front view' : 'Rear view',
              uri: photo.uri,
              credit: maker,
              source: reference.source,
            })),
        );
      })().catch(() => finish([]));
    } else {
      referencePhoto(name, maker, controller.signal).then(
        (photo: ReferencePhoto | undefined) =>
          finish(
            photo
              ? [
                  {
                    label: 'Reference photo',
                    uri: photo.uri,
                    credit: `${photo.credit} · ${photo.license}`,
                    source: photo.source,
                  },
                ]
              : [],
          ),
      );
    }
    return () => {
      live = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [name, maker, imageSet, reference]);

  const visible = photos && photos.name === name ? photos.images : [];
  return (
    <Card tone="rose">
      {visible.length ? (
        <>
          <View style={local.imageRow}>
            {visible.map(photo => (
              <View key={photo.label} style={local.imageColumn}>
                <Text style={styles.label}>{photo.label}</Text>
                <Image
                  source={{ uri: photo.uri }}
                  resizeMode="contain"
                  style={local.image}
                  accessibilityLabel={`${name} ${photo.label}`}
                  onError={() =>
                    setPhotos(current =>
                      current && current.name === name
                        ? {
                            name: current.name,
                            images: current.images.filter(
                              item => item !== photo,
                            ),
                          }
                        : current,
                    )
                  }
                />
                <Button
                  secondary
                  label={`Enlarge ${photo.label.toLowerCase()}`}
                  onPress={() => setSelected(photo)}
                />
              </View>
            ))}
          </View>
          <Text style={styles.body}>{visible[0].credit}</Text>
          <Button
            secondary
            label="Open reference photo source"
            onPress={() => Linking.openURL(visible[0].source).catch(() => {})}
          />
        </>
      ) : (
        <>
          <Illustration />
          <Text style={styles.body}>
            {pending && name
              ? 'Loading reference photos…'
              : 'Generic illustration · reference photos unavailable'}
          </Text>
        </>
      )}
      {selected && (
        <Modal
          visible
          onRequestClose={() => setSelected(undefined)}
          animationType="fade"
        >
          <View style={local.modal}>
            <Image
              source={{ uri: selected.uri }}
              resizeMode="contain"
              style={local.large}
              accessibilityLabel={`Enlarged ${name} ${selected.label}`}
            />
            <Button
              label="Close reference photo"
              onPress={() => setSelected(undefined)}
            />
          </View>
        </Modal>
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
  const [external, setExternal] = useState<{
    model: string;
    manufacturer: string;
    name: string;
  }>();
  const [lookingUp, setLookingUp] = useState(false);
  const model = identity.model;
  const manufacturer = identity.manufacturer;
  const localReference = assessment.reference;
  useEffect(() => {
    if (localReference || !model || !manufacturer || !timestamp) {
      setLookingUp(false);
      return;
    }
    const controller = new AbortController();
    let live = true;
    setLookingUp(true);
    const timer = setTimeout(() => controller.abort(), 7000);
    fetchModelName(manufacturer, model, controller.signal).then(name => {
      if (live) {
        setExternal(name ? { model, manufacturer, name } : undefined);
        setLookingUp(false);
      }
    });
    return () => {
      live = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [localReference, model, manufacturer, timestamp]);
  const matchedExternal =
    external &&
    external.model === model &&
    external.manufacturer === manufacturer
      ? external.name
      : undefined;
  const pending = useRef(false);
  const active = useRef(false);
  const scan = useCallback(async () => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const next: Identity = await deviceBridge().identify();
      if (!active.current) return;
      setIdentity(next);
      onScan(next);
      setTimestamp(Date.now());
      setError('');
    } catch {
      if (active.current)
        setError(
          'Rescan failed. Any existing results are from the previous successful scan.',
        );
    } finally {
      pending.current = false;
      if (active.current) setBusy(false);
    }
  }, [onScan]);
  useEffect(() => {
    active.current = true;
    scan();
    return () => {
      active.current = false;
    };
  }, [scan]);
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
          assessment.verifiedName ??
          (matchedExternal
            ? `${matchedExternal} · Google Play name only`
            : lookingUp
            ? 'Looking up commercial device name…'
            : identity.model
            ? `${identity.model} · ${
                localReference
                  ? 'manufacturer needs verification'
                  : 'unsupported device model'
              }`
            : 'Android identity unavailable')
        }
      />
      <ReferenceArt
        identity={identity}
        lookupName={matchedExternal}
        onCompare={onCompare}
      />
      {matchedExternal && (
        <Button
          secondary
          label="Open Google Play device catalogue source"
          onPress={() => Linking.openURL(nameSource).catch(() => {})}
        />
      )}
      {identity.model && (
        <Row label="Android model number" value={identity.model} />
      )}
      <Button
        label={busy ? 'Reading Android identity…' : 'Rescan Device'}
        onPress={scan}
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
              'storageDeviceTotal',
              'displayModes',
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
              {assessment.matched} matched · {assessment.mismatches} mismatched.
              This compares reported specifications. Android values can be
              altered, so inspect the physical device before making a purchase.
            </Text>
            <Row
              label="Scan time"
              value={
                timestamp ? new Date(timestamp).toLocaleString() : undefined
              }
            />
          </Card>
          {assessment.checks
            .map(row =>
              row.label === 'Commercial model name' && matchedExternal
                ? {
                    ...row,
                    observed: matchedExternal,
                    reason:
                      'Google Play catalogue name only. A verified manufacturer hardware profile is unavailable.',
                  }
                : row,
            )
            .map(check => (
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
  image: { height: 185, width: '100%' },
  imageRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  imageColumn: { flex: 1, minWidth: 125, gap: 8 },
  modal: { flex: 1, backgroundColor: colors.white, padding: 24 },
  large: { flex: 1, width: '100%' },
  input: { color: colors.ink, minHeight: 48 },
});
