const { withGradleProperties } = require('expo/config-plugins');

// Only ship ABIs for which the Rust build produces a native library.
module.exports = (config) =>
  withGradleProperties(config, (config) => {
    const key = 'reactNativeArchitectures';
    config.modResults = config.modResults.filter((item) => item.key !== key);
    config.modResults.push({ type: 'property', key, value: 'arm64-v8a,x86_64' });
    return config;
  });