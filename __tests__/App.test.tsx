import React from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { AppState, NativeModules, Text, TextInput } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import App from '../App';
import { IdentityScreen } from '../src/screens/Identity';
import { AuthForm, validateForm } from '../src/screens/Auth';
import { Button, Metric } from '../src/components/UI';
import {
  SafeAreaProvider,
  initialWindowMetrics,
} from 'react-native-safe-area-context';

test('renders the splash after checking for a remembered profile', async () => {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<App />);
  });
  expect(
    tree.root
      .findAllByType(Text)
      .some(text => text.props.children === 'SmartGuard AI'),
  ).toBe(true);
  await act(async () => tree.unmount());
});

test('validates registration confirmation and email', () => {
  expect(validateForm('bad', 'testtest')).toMatch(/valid email/);
  expect(
    validateForm('a@example.com', 'testtest', {
      name: 'A',
      confirmation: 'wrong',
    }),
  ).toMatch(/match/);
  expect(
    validateForm('a@example.com', 'testtest', {
      name: 'A',
      confirmation: 'testtest',
    }),
  ).toBe('');
});

test('the demo login submits only the profile and remember preference', async () => {
  const submit = jest.fn();
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <AuthForm register={false} onSubmit={submit} onSwitch={jest.fn()} />
      </SafeAreaProvider>,
    );
  });
  const [email, password] = tree.root.findAllByType(TextInput);
  await act(async () => {
    email.props.onChangeText('viva@example.com');
    password.props.onChangeText('test-password');
  });
  await act(async () => tree.root.findAllByType(Button)[0].props.onPress());
  expect(submit).toHaveBeenCalledWith(
    { name: 'viva', email: 'viva@example.com' },
    false,
  );
  await act(async () => tree.unmount());
});

test('a remembered demo profile can open live device details', async () => {
  const previousState = AppState.currentState;
  AppState.currentState = 'active';
  NativeModules.DeviceHealth = {
    read: jest
      .fn()
      .mockResolvedValue({ batteryPercent: 62, model: 'Sample device' }),
  };
  await AsyncStorage.setItem(
    'smartguard.demo-profile',
    JSON.stringify({ name: 'Viva', email: 'viva@example.com' }),
  );
  let tree!: ReactTestRenderer;
  const contains = (content: string) =>
    tree.root.findAllByType(Text).some(text => text.props.children === content);
  try {
    await act(async () => {
      tree = create(<App />);
    });
    expect(contains('Hi, Viva')).toBe(true);
    expect(contains('62%')).toBe(true);
    await act(async () => tree.root.findAllByType(Metric)[0].props.onPress());
    expect(contains('Android health category')).toBe(true);
  } finally {
    await act(async () => tree?.unmount());
    await AsyncStorage.clear();
    AppState.currentState = previousState;
    delete NativeModules.DeviceHealth;
  }
});

test('opens BuySafe from Home and navigates into a second-hand hardware inspection', async () => {
  const previousState = AppState.currentState;
  AppState.currentState = 'active';
  NativeModules.DeviceHealth = {
    read: jest
      .fn()
      .mockResolvedValue({ batteryPercent: 56, model: 'Sample device' }),
    identify: jest
      .fn()
      .mockResolvedValue({ model: 'Sample device', manufacturer: 'Sample' }),
  };
  await AsyncStorage.setItem(
    'smartguard.demo-profile',
    JSON.stringify({ name: 'Buyer', email: 'buyer@example.com' }),
  );
  let tree!: ReactTestRenderer;
  const button = (label: string) =>
    tree.root.findAllByType(Button).find(item => item.props.label === label);
  try {
    await act(async () => {
      tree = create(<App />);
    });
    await act(async () => button('BuySafe')?.props.onPress());
    expect(button('Start second-hand phone inspection')).toBeDefined();
    await act(async () =>
      button('Start second-hand phone inspection')?.props.onPress(),
    );
    const touch = tree.root
      .findAllByType(Metric)
      .find(item => item.props.name === 'Touchscreen');
    expect(touch?.props.value).toBe('Not tested');
    await act(async () => touch?.props.onPress());
    expect(button('Save grid result')).toBeDefined();
  } finally {
    await act(async () => tree?.unmount());
    await AsyncStorage.clear();
    AppState.currentState = previousState;
    delete NativeModules.DeviceHealth;
  }
});

test('Authenticity Check rescans and refreshes the model, measurements and local photo views', async () => {
  const identity = {
    model: 'SM-A166B',
    manufacturer: 'samsung',
    brand: 'samsung',
    ramTotal: 3.5 * 1024 ** 3,
  };
  const bridge = {
    identify: jest
      .fn()
      .mockResolvedValueOnce(identity)
      .mockResolvedValueOnce({ ...identity, ramTotal: 1024 ** 3 }),
    bundledReferenceImages: jest.fn().mockResolvedValue([
      { view: 'front', uri: 'data:image/jpeg;base64,example' },
      { view: 'rear', uri: 'data:image/jpeg;base64,example' },
    ]),
  };
  NativeModules.DeviceHealth = bridge;
  let tree!: ReactTestRenderer;
  const contains = (value: string) =>
    tree.root.findAllByType(Text).some(item => item.props.children === value);
  try {
    await act(async () => {
      tree = create(
        <SafeAreaProvider initialMetrics={initialWindowMetrics}>
          <IdentityScreen kind="authenticity" initial={{}} onScan={jest.fn()} />
        </SafeAreaProvider>,
      );
    });
    expect(contains('Samsung Galaxy A16 5G')).toBe(true);
    expect(contains('Front view')).toBe(true);
    expect(contains('Rear view')).toBe(true);
    expect(contains('Available specifications are consistent')).toBe(true);
    await act(async () =>
      tree.root
        .findAllByType(Button)
        .find(button => button.props.label === 'Rescan Device')!
        .props.onPress(),
    );
    expect(bridge.identify).toHaveBeenCalledTimes(2);
    expect(contains('Specification mismatch — further review needed')).toBe(
      true,
    );
  } finally {
    await act(async () => tree?.unmount());
    delete NativeModules.DeviceHealth;
  }
});
