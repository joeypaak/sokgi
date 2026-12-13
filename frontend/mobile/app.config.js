module.exports = {
  name: 'Sokgi',
  slug: 'sokgi',
  icon: './icon.png',
  userInterfaceStyle: 'automatic',
  version: '1.0.0',
  platforms: ['ios', 'android'],
  ios: require('./platforms/ios/config'),
  android: require('./platforms/android/config'),
  plugins: [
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
};
