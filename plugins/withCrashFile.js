// Android: write the stack trace of any native (Java/Kotlin) crash — including fatal JavaScript
// errors, which React Native rethrows natively — to files/last_native_crash.txt, and send it to
// the server from native code at the next launch (before React starts, so it still works when the
// app dies during start-up). Shown in Admin → More → Crashes.
const { withMainApplication } = require('expo/config-plugins');

const MARKER = 'last_native_crash.txt';

module.exports = function withCrashFile(config) {
  const api = (process.env.EXPO_PUBLIC_API_URL || 'https://nearby-shops.onrender.com').replace(/\/$/, '');
  const version = String(config.android?.versionCode ?? config.version ?? '?');
  const HOOK = `
    // Nearby Shops: keep the last native crash and report it on the next launch
    run {
      val crashFile = java.io.File(filesDir, "${MARKER}")
      if (crashFile.exists()) {
        val text = try { crashFile.readText() } catch (_: Throwable) { "" }
        if (text.isEmpty()) crashFile.delete()
        if (text.isNotEmpty()) {
          // Waits (up to 6 s, only after a crash) so the report is sent even if the app dies again.
          val sender = Thread {
            try {
              val body = org.json.JSONObject()
                .put("kind", "native")
                .put("message", text.lineSequence().firstOrNull()?.take(1000) ?: "native crash")
                .put("stack", text.take(12000))
                .put("platform", "android")
                .put("device_name", (android.os.Build.MANUFACTURER + " " + android.os.Build.MODEL).take(120))
                .put("os_version", "Android " + android.os.Build.VERSION.RELEASE)
                .put("app_version", "${version}")
                .toString()
              val conn = java.net.URL("${api}/api/client-errors").openConnection() as java.net.HttpURLConnection
              conn.requestMethod = "POST"
              conn.doOutput = true
              conn.connectTimeout = 5000
              conn.readTimeout = 5000
              conn.setRequestProperty("Content-Type", "application/json")
              conn.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
              if (conn.responseCode in 200..299) crashFile.delete()
              conn.disconnect()
            } catch (_: Throwable) {}
          }
          sender.start()
          try { sender.join(6000) } catch (_: Throwable) {}
        }
      }
      val previousHandler = Thread.getDefaultUncaughtExceptionHandler()
      Thread.setDefaultUncaughtExceptionHandler { thread, error ->
        try {
          crashFile.writeText(thread.name + ": " + android.util.Log.getStackTraceString(error))
        } catch (_: Throwable) {}
        previousHandler?.uncaughtException(thread, error)
      }
    }
`;
  return withMainApplication(config, (cfg) => {
    const src = cfg.modResults.contents;
    if (cfg.modResults.language !== 'kt' || src.includes(MARKER)) return cfg;
    const anchor = 'super.onCreate()';
    if (!src.includes(anchor)) return cfg;
    cfg.modResults.contents = src.replace(anchor, `${anchor}${HOOK}`);
    return cfg;
  });
};
