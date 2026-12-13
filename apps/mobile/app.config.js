module.exports = {
  name: 'Sokgi',
  slug: 'sokgi',
  icon: './icon.png',
  userInterfaceStyle: 'automatic',
  version: '1.0.0',
  platforms: ['ios', 'android'],
  ios: require('./src/platforms/ios/config'),
  android: require('./src/platforms/android/config'),
  plugins: [
    './modules/sokgi-asr/app.plugin.js',
    'expo-asset',
    'expo-font',
    'expo-sharing',
    [
      'expo-audio',
      {
        microphonePermission: 'Sokgi uses your microphone to save recordings on this device.',
        recordAudioAndroid: true,
        enableBackgroundPlayback: false,
      },
    ],
  ],
  extra: {
    eas: { projectId: '0c7de2c5-231c-4fed-a8d9-a86c49a43d3b' },
  },
};
