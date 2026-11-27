module.exports = {
  preset: 'react-native',
  setupFilesAfterEnv: ['./__tests__/setup.js'],
  testMatch: ['**/*.test.ts?(x)'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-navigation|react-native-svg|react-native-screens|react-native-safe-area-context)/)',
  ],
};
