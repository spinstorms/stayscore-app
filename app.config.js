// Reads app.json; lets CI build a single-page web version for screen mock-ups (EXPO_WEB_OUTPUT=single)
// and injects GOOGLE_MAPS_API_KEY into react-native-maps when building native Android binaries.
module.exports = ({ config }) => {
  const plugins = [...(config.plugins ?? [])];
  const androidGoogleMapsApiKey = process.env.GOOGLE_MAPS_API_KEY;

  if (androidGoogleMapsApiKey) {
    plugins.push([
      'react-native-maps',
      {
        androidGoogleMapsApiKey,
      },
    ]);
  }

  return {
    ...config,
    plugins,
    web: { ...config.web, output: process.env.EXPO_WEB_OUTPUT || config.web?.output },
  };
};
