package expo.modules.instagramtimer

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import org.json.JSONArray
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class InstagramWatcherService : Service() {

  companion object {
    const val PREFS = "ig_timer_prefs"
    const val K_DATE = "date"
    const val K_LIMIT_MIN = "limit_min"
    const val K_TODAY_SEC = "today_sec"
    const val K_IN_IG = "in_ig"
    const val K_SESSION_START = "session_start_ms"
    const val K_SWARM_OFFSETS = "swarm_offsets_csv"
    const val K_SWARM_MESSAGES = "swarm_messages_json"

    private const val MONITOR_CHANNEL = "ig_watcher_monitor"
    private const val SWARM_CHANNEL = "instagram_limit_swarm"
    private const val MONITOR_ID = 8100
    private const val SWARM_BASE_ID = 8200
    private const val MAX_SWARM_SLOTS = 6

    private val IG_PACKAGES = setOf("com.instagram.android", "com.instagram.lite")
    private val SWARM_OFFSETS_SEC = intArrayOf(
      0, 20, 40, 60, 85, 110, 140, 170, 200, 230, 270, 310,
      355, 400, 450, 500, 560, 620, 680, 740, 800, 860, 920, 980
    )
    private val SWARM_MESSAGES = listOf(
      "GET OFF INSTAGRAM" to "You passed your daily limit. Close the app now.",
      "STILL ON INSTAGRAM?" to "Time is up. Lock your screen and walk away.",
      "CLOSE INSTAGRAM NOW" to "You exceeded your limit. Stop scrolling.",
      "STOP SCROLLING" to "Every extra minute past your limit is stolen focus.",
      "LIMIT EXCEEDED" to "Get off Instagram to stop these notifications.",
      "PUT THE PHONE DOWN" to "You set this limit for a reason. Close Instagram."
    )

    @Volatile
    var isRunning = false

    fun todayKey(): String = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())

    fun start(context: Context) {
      val i = Intent(context.applicationContext, InstagramWatcherService::class.java)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        context.applicationContext.startForegroundService(i)
      } else {
        context.applicationContext.startService(i)
      }
    }

    fun stop(context: Context) {
      context.applicationContext.stopService(
        Intent(context.applicationContext, InstagramWatcherService::class.java)
      )
    }
  }

  private val handler = Handler(Looper.getMainLooper())
  private var lastPkg: String? = null
  private var lastQueryMs = 0L
  private var inInstagram = false
  private var sessionStartMs = 0L
  private val firedSwarm = mutableSetOf<Int>()
  private var nextSlot = 0

  private val poll = object : Runnable {
    override fun run() {
      tick()
      handler.postDelayed(this, 2000L)
    }
  }

  override fun onCreate() {
    super.onCreate()
    isRunning = true
    lastQueryMs = System.currentTimeMillis() - 10_000L
    ensureChannels()

    val notif = buildMonitorNotification("Watching for Instagram")
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      startForeground(MONITOR_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
    } else {
      startForeground(MONITOR_ID, notif)
    }
    handler.post(poll)
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int = START_STICKY

  override fun onDestroy() {
    handler.removeCallbacks(poll)
    if (inInstagram) finishSession(System.currentTimeMillis())
    isRunning = false
    super.onDestroy()
  }

  override fun onBind(intent: Intent?): IBinder? = null

  private fun tick() {
    val now = System.currentTimeMillis()
    val sp = getSharedPreferences(PREFS, MODE_PRIVATE)
    val today = todayKey()
    if (sp.getString(K_DATE, null) != today) {
      sp.edit().putString(K_DATE, today).putInt(K_TODAY_SEC, 0).apply()
    }

    val screenOn = (getSystemService(POWER_SERVICE) as PowerManager).isInteractive
    val pkg = if (screenOn) currentForegroundPackage(now) else null
    val nowInIg = screenOn && pkg != null && pkg in IG_PACKAGES

    if (nowInIg && !inInstagram) {
      inInstagram = true
      sessionStartMs = now
      firedSwarm.clear()
      sp.edit().putBoolean(K_IN_IG, true).putLong(K_SESSION_START, now).apply()
    } else if (!nowInIg && inInstagram) {
      finishSession(now)
    }

    if (inInstagram) {
      val baseSec = sp.getInt(K_TODAY_SEC, 0)
      val totalSec = baseSec + maxOf(0, ((now - sessionStartMs) / 1000L).toInt())
      val limitSec = maxOf(60, sp.getInt(K_LIMIT_MIN, 15) * 60)
      val overBy = totalSec - limitSec
      if (overBy >= 0) {
        val offsets = activeOffsets(sp)
        for (i in offsets.indices) {
          if (overBy >= offsets[i] && firedSwarm.add(i)) {
            fireSwarmAlert(sp, i)
          }
        }
      }
    }
  }

  private fun finishSession(nowMs: Long) {
    val sp = getSharedPreferences(PREFS, MODE_PRIVATE)
    val elapsed = if (sessionStartMs > 0L) maxOf(0, ((nowMs - sessionStartMs) / 1000L).toInt()) else 0
    val nextTotal = sp.getInt(K_TODAY_SEC, 0) + elapsed
    sp.edit()
      .putInt(K_TODAY_SEC, nextTotal)
      .putBoolean(K_IN_IG, false)
      .putLong(K_SESSION_START, 0L)
      .apply()
    inInstagram = false
    sessionStartMs = 0L
    firedSwarm.clear()
    clearSwarmAlerts()
  }

  private fun currentForegroundPackage(nowMs: Long): String? {
    return try {
      val usm = getSystemService(USAGE_STATS_SERVICE) as UsageStatsManager
      val events = usm.queryEvents(maxOf(lastQueryMs - 2000L, nowMs - 15_000L), nowMs)
      val ev = UsageEvents.Event()
      var latestPkg = lastPkg
      var latestTs = 0L
      while (events.hasNextEvent()) {
        events.getNextEvent(ev)
        val resumed = ev.eventType == UsageEvents.Event.ACTIVITY_RESUMED ||
          @Suppress("DEPRECATION") (ev.eventType == UsageEvents.Event.MOVE_TO_FOREGROUND)
        if (resumed && ev.timeStamp >= latestTs && !ev.packageName.isNullOrEmpty()) {
          latestTs = ev.timeStamp
          latestPkg = ev.packageName
        }
      }
      lastQueryMs = nowMs
      lastPkg = latestPkg
      latestPkg
    } catch (_: Exception) {
      lastPkg
    }
  }

  private fun ensureChannels() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
    if (nm.getNotificationChannel(MONITOR_CHANNEL) == null) {
      nm.createNotificationChannel(
        NotificationChannel(MONITOR_CHANNEL, "Instagram Watcher", NotificationManager.IMPORTANCE_LOW)
      )
    }
    if (nm.getNotificationChannel(SWARM_CHANNEL) == null) {
      nm.createNotificationChannel(
        NotificationChannel(SWARM_CHANNEL, "Instagram Limit Swarm", NotificationManager.IMPORTANCE_HIGH).apply {
          enableLights(true)
          lightColor = Color.parseColor("#FF3B30")
          enableVibration(true)
          vibrationPattern = longArrayOf(0, 200, 100, 250)
        }
      )
    }
  }

  private fun buildMonitorNotification(text: String): Notification =
    NotificationCompat.Builder(this, MONITOR_CHANNEL)
      .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
      .setContentTitle("distraction")
      .setContentText(text)
      .setOngoing(true)
      .setSilent(true)
      .build()

  private fun activeOffsets(sp: android.content.SharedPreferences): IntArray {
    val raw = sp.getString(K_SWARM_OFFSETS, null) ?: return SWARM_OFFSETS_SEC
    val parsed = raw.split(",").mapNotNull { it.trim().toIntOrNull()?.coerceAtLeast(0) }
    return if (parsed.isNotEmpty()) parsed.toIntArray() else SWARM_OFFSETS_SEC
  }

  private fun activeMessages(sp: android.content.SharedPreferences): List<Pair<String, String>> {
    val raw = sp.getString(K_SWARM_MESSAGES, null) ?: return SWARM_MESSAGES
    return try {
      val arr = JSONArray(raw)
      val out = mutableListOf<Pair<String, String>>()
      for (i in 0 until arr.length()) {
        val obj = arr.optJSONObject(i) ?: continue
        val t = obj.optString("title")
        val b = obj.optString("body")
        if (t.isNotEmpty() || b.isNotEmpty()) out.add(t to b)
      }
      if (out.isNotEmpty()) out else SWARM_MESSAGES
    } catch (_: Exception) {
      SWARM_MESSAGES
    }
  }

  private fun fireSwarmAlert(sp: android.content.SharedPreferences, index: Int) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
      ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
    ) return

    val messages = activeMessages(sp)
    val (title, body) = messages[index % messages.size]
    val id = SWARM_BASE_ID + (nextSlot % MAX_SWARM_SLOTS)
    nextSlot = (nextSlot + 1) % MAX_SWARM_SLOTS

    val notif = NotificationCompat.Builder(this, SWARM_CHANNEL)
      .setSmallIcon(android.R.drawable.stat_sys_warning)
      .setColor(Color.parseColor("#FF3B30"))
      .setContentTitle(title)
      .setContentText(body)
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setAutoCancel(true)
      .build()

    try {
      NotificationManagerCompat.from(this).notify(id, notif)
    } catch (_: SecurityException) {
      // Ignore
    }
  }

  private fun clearSwarmAlerts() {
    val nm = NotificationManagerCompat.from(this)
    for (slot in 0 until MAX_SWARM_SLOTS) {
      nm.cancel(SWARM_BASE_ID + slot)
    }
    nextSlot = 0
  }
}
