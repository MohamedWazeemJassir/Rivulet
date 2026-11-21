// Metro bundler config. Inline requires defer loading each module until it is first used,
// which shortens app start-up (the blank system splash lasts until the first screen renders).
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

config.transformer.getTransformOptions = async () => ({
  transform: { experimentalImportSupport: false, inlineRequires: true },
});

module.exports = config;
