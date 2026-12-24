package expo.modules.instagramtimer

import android.app.AppOpsManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Process
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class InstagramTimerModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React context unavailable" }

  override fun definition() = ModuleDefinition {
    Name("InstagramTimer")

    Function("getState") { currentState() }

    Function("setLimitMinutes") { minutes: Int ->
      val clamped = minutes.coerceIn(1, 240)
      prefs().edit().putInt(InstagramWatcherService.K_LIMIT_MIN, clamped).apply()
      currentState()
    }

    Function("setSwarmConfig") { offsetsSec: List<Int>, messagesJson: String ->
      prefs().edit()
        .putString(InstagramWatcherService.K_SWARM_OFFSETS, offsetsSec.joinToString(","))
        .putString(InstagramWatcherService.K_SWARM_MESSAGES, messagesJson)
        .apply()
    }

    Function("resetToday") {
      prefs().edit()
        .putString(InstagramWatcherService.K_DATE, InstagramWatcherService.todayKey())
        .putInt(InstagramWatcherService.K_TODAY_SEC, 0)
        .putBoolean(InstagramWatcherService.K_IN_IG, false)
        .putLong(InstagramWatcherService.K_SESSION_START, 0L)
        .apply()
      currentState()
    }

    Function("startWatcher") {
      if (!hasUsageAccess()) false else {
        InstagramWatcherService.start(context)
        true
      }
    }

    Function("stopWatcher") {
      InstagramWatcherService.stop(context)
      true
    }

    Function("openUsageAccessSettings") {
      try {
        context.startActivity(
          Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
        true
      } catch (_: Exception) {
        false
      }
    }

    Function("openShortcutsApp") { false }
  }

  private fun prefs() =
    context.applicationContext.getSharedPreferences(InstagramWatcherService.PREFS, Context.MODE_PRIVATE)

  private fun hasUsageAccess(): Boolean {
    return try {
      val ops = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
      val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
      } else {
        @Suppress("DEPRECATION")
        ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
      }
      mode == AppOpsManager.MODE_ALLOWED
    } catch (_: Exception) {
      false
    }
  }

  private fun currentState(): Map<String, Any> {
    val sp = prefs()
    val today = InstagramWatcherService.todayKey()
    if (sp.getString(InstagramWatcherService.K_DATE, null) != today) {
      sp.edit().putString(InstagramWatcherService.K_DATE, today).putInt(InstagramWatcherService.K_TODAY_SEC, 0).apply()
    }
    return mapOf(
      "date" to today,
      "limitMinutes" to sp.getInt(InstagramWatcherService.K_LIMIT_MIN, 15).coerceIn(1, 240),
      "todaySeconds" to sp.getInt(InstagramWatcherService.K_TODAY_SEC, 0).coerceAtLeast(0),
      "inInstagram" to sp.getBoolean(InstagramWatcherService.K_IN_IG, false),
      "sessionStartedAtMs" to sp.getLong(InstagramWatcherService.K_SESSION_START, 0L).toDouble(),
      "usageAccessGranted" to hasUsageAccess(),
      "watcherRunning" to InstagramWatcherService.isRunning
    )
  }
}
