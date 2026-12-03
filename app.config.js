// Adds optional build-time settings on top of app.json.
// GOOGLE_MAPS_API_KEY (optional): enables the real Google map in Android builds. Without it the
// app uses its built-in radar view (Google Maps would crash without a key).
module.exports = ({ config }) => {
  const key = process.env.GOOGLE_MAPS_API_KEY;
  return {
    ...config,
    plugins: [...(config.plugins ?? []), ...(key ? [['react-native-maps', { androidGoogleMapsApiKey: key }]] : [])],
    extra: { ...(config.extra ?? {}), googleMapsKey: Boolean(key) },
  };
};
