// Expo reads this file. Everything client-specific comes from src/brand.generated.json (written by `npm run brand -- <id>`).
const brand = require('./src/brand.generated.json');

module.exports = {
  expo: {
    name: brand.appName,
    slug: brand.slug,
    version: brand.version || '1.0.0',
    orientation: 'portrait',
    icon: './assets/images/icon.png',
    scheme: brand.scheme,
    userInterfaceStyle: 'automatic',
    ios: {
      icon: './assets/images/icon.png',
      bundleIdentifier: brand.iosBundleId,
      infoPlist: { ITSAppUsesNonExemptEncryption: false },
    },
    android: {
      package: brand.androidPackage,
      adaptiveIcon: {
        backgroundColor: brand.adaptiveIconBackground || '#F5F1FC',
        foregroundImage: './assets/images/android-icon-foreground.png',
        backgroundImage: './assets/images/android-icon-background.png',
        monochromeImage: './assets/images/android-icon-monochrome.png',
      },
      predictiveBackGestureEnabled: false,
      allowBackup: false,
      permissions: ['android.permission.REQUEST_INSTALL_PACKAGES'],
    },
    web: { output: 'static', favicon: './assets/images/favicon.png' },
    plugins: [
      'expo-router',
      ['expo-notifications', { color: (brand.colors && brand.colors.light && brand.colors.light.p) || '#7c3aed' }],
      [
        'expo-splash-screen',
        {
          backgroundColor: (brand.splash && brand.splash.light) || '#F5F1FC',
          android: { image: './assets/images/splash-blank.png', imageWidth: 200 },
          dark: { backgroundColor: (brand.splash && brand.splash.dark) || '#05050a' },
        },
      ],
      'expo-sharing',
      './plugins/withReleaseSigning.js',
    ],
    experiments: { typedRoutes: true, reactCompiler: true },
    extra: {
      router: {},
      ...(brand.easProjectId ? { eas: { projectId: brand.easProjectId } } : {}),
    },
  },
};
