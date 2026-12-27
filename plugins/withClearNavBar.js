// Phones with the three buttons at the bottom (back, home, recent apps): Android draws a grey strip behind them unless the app
// says not to (Oliver, 27 Dec 2026, on the Pixel). With this the app's own background goes to the bottom of the screen, as it does with gestures.
const { withAndroidStyles, AndroidConfig } = require('expo/config-plugins');
module.exports = (config) =>
  withAndroidStyles(config, (c) => {
    c.modResults = AndroidConfig.Styles.assignStylesValue(c.modResults, {
      add: true, parent: AndroidConfig.Styles.getAppThemeGroup(), name: 'android:enforceNavigationBarContrast', value: 'false', targetApi: '29',
    });
    return c;
  });
