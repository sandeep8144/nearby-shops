// Android: write the stack trace of any native (Java/Kotlin) crash to files/last_native_crash.txt.
// The app sends it to the server on the next launch (see src/lib/crash.ts), so crashes on real
// phones can be diagnosed without a USB cable.
const { withMainApplication } = require('expo/config-plugins');

const MARKER = 'last_native_crash.txt';
const HOOK = `
    // Nearby Shops: keep the last native crash for the in-app crash reporter
    run {
      val previousHandler = Thread.getDefaultUncaughtExceptionHandler()
      Thread.setDefaultUncaughtExceptionHandler { thread, error ->
        try {
          java.io.File(filesDir, "${MARKER}").writeText(android.util.Log.getStackTraceString(error))
        } catch (_: Throwable) {}
        previousHandler?.uncaughtException(thread, error)
      }
    }
`;

module.exports = function withCrashFile(config) {
  return withMainApplication(config, (cfg) => {
    const src = cfg.modResults.contents;
    if (cfg.modResults.language !== 'kt' || src.includes(MARKER)) return cfg;
    const anchor = 'super.onCreate()';
    if (!src.includes(anchor)) return cfg;
    cfg.modResults.contents = src.replace(anchor, `${anchor}${HOOK}`);
    return cfg;
  });
};
