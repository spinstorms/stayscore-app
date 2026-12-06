// Reads app.json; lets CI build a single-page web version for screen mock-ups (EXPO_WEB_OUTPUT=single)
// and injects GOOGLE_MAPS_API_KEY from GitHub/EAS secrets into Android Google Maps config.
module.exports = ({ config }) => {
  const googleMapsKey =
    process.env.GOOGLE_MAPS_API_KEY ||
    config.android?.config?.googleMaps?.apiKey;
  return {
    ...config,
    android: {
      ...config.android,
      config: {
        ...config.android?.config,
        ...(googleMapsKey ? { googleMaps: { apiKey: googleMapsKey } } : null),
      },
    },
    web: { ...config.web, output: process.env.EXPO_WEB_OUTPUT || config.web?.output },
  };
};
