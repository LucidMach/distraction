import ExpoModulesCore
import Foundation
import UIKit
import UserNotifications
#if canImport(AppIntents)
import AppIntents
#endif

/// Minimal persistent store shared between the main app and background Apple Shortcuts AppIntents.
final class InstagramTimerStore {
  static let shared = InstagramTimerStore()
  private let defaults = UserDefaults.standard

  private let kDate = "ig_timer_date"
  private let kLimitMin = "ig_timer_limit_min"
  private let kTodaySec = "ig_timer_today_sec"
  private let kInInstagram = "ig_timer_in_ig"
  private let kSessionStart = "ig_timer_session_start_ms"
  private let kSwarmOffsets = "ig_swarm_offsets"
  private let kSwarmMessages = "ig_swarm_messages_json"

  private let defaultOffsetsSec = [
    0, 20, 40, 60, 85, 110, 140, 170, 200, 230, 270, 310,
    355, 400, 450, 500, 560, 620, 680, 740, 800, 860, 920, 980
  ]

  private let defaultMessages: [(String, String)] = [
    ("GET OFF INSTAGRAM", "You passed your daily limit. Close the app now."),
    ("STILL ON INSTAGRAM?", "Time is up. Lock your screen and walk away."),
    ("CLOSE INSTAGRAM NOW", "You exceeded your limit. Stop scrolling."),
    ("STOP SCROLLING", "Every extra minute past your limit is stolen focus."),
    ("LIMIT EXCEEDED", "Get off Instagram to stop these notifications."),
    ("PUT THE PHONE DOWN", "You set this limit for a reason. Close Instagram.")
  ]

  private init() {
    if defaults.object(forKey: kLimitMin) == nil {
      defaults.set(15, forKey: kLimitMin)
    }
  }

  private func todayKey() -> String {
    let f = DateFormatter()
    f.locale = Locale(identifier: "en_US_POSIX")
    f.dateFormat = "yyyy-MM-dd"
    return f.string(from: Date())
  }

  private func rolloverIfNeeded() {
    let today = todayKey()
    if defaults.string(forKey: kDate) != today {
      defaults.set(today, forKey: kDate)
      defaults.set(0, forKey: kTodaySec)
    }
  }

  func currentStateMap() -> [String: Any] {
    rolloverIfNeeded()
    return [
      "date": defaults.string(forKey: kDate) ?? todayKey(),
      "limitMinutes": max(1, defaults.integer(forKey: kLimitMin)),
      "todaySeconds": max(0, defaults.integer(forKey: kTodaySec)),
      "inInstagram": defaults.bool(forKey: kInInstagram),
      "sessionStartedAtMs": defaults.double(forKey: kSessionStart),
      "usageAccessGranted": false,
      "watcherRunning": false
    ]
  }

  func setLimitMinutes(_ minutes: Int) -> [String: Any] {
    let clamped = min(240, max(1, minutes))
    defaults.set(clamped, forKey: kLimitMin)
    if defaults.bool(forKey: kInInstagram) {
      Task { await self.armSwarm() }
    }
    return currentStateMap()
  }

  func setSwarmConfig(offsetsSec: [Int], messagesJson: String) {
    if !offsetsSec.isEmpty {
      defaults.set(offsetsSec, forKey: kSwarmOffsets)
    }
    defaults.set(messagesJson, forKey: kSwarmMessages)
    if defaults.bool(forKey: kInInstagram) {
      Task { await self.armSwarm() }
    }
  }

  private func activeOffsets() -> [Int] {
    if let saved = defaults.array(forKey: kSwarmOffsets) as? [Int], !saved.isEmpty {
      return saved
    }
    return defaultOffsetsSec
  }

  private func activeMessages() -> [(String, String)] {
    guard let raw = defaults.string(forKey: kSwarmMessages),
          let data = raw.data(using: .utf8),
          let arr = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else {
      return defaultMessages
    }
    let parsed = arr.compactMap { item -> (String, String)? in
      guard let t = item["title"] as? String, let b = item["body"] as? String else { return nil }
      return (t, b)
    }
    return parsed.isEmpty ? defaultMessages : parsed
  }

  func resetToday() -> [String: Any] {
    defaults.set(todayKey(), forKey: kDate)
    defaults.set(0, forKey: kTodaySec)
    defaults.set(false, forKey: kInInstagram)
    defaults.set(0.0, forKey: kSessionStart)
    UNUserNotificationCenter.current().removeAllPendingNotificationRequests()
    UNUserNotificationCenter.current().removeAllDeliveredNotifications()
    return currentStateMap()
  }

  func onInstagramOpened() async {
    rolloverIfNeeded()
    let nowMs = Date().timeIntervalSince1970 * 1000.0
    defaults.set(true, forKey: kInInstagram)
    defaults.set(nowMs, forKey: kSessionStart)
    await armSwarm()
  }

  func onInstagramClosed() {
    rolloverIfNeeded()
    if defaults.bool(forKey: kInInstagram) {
      let startMs = defaults.double(forKey: kSessionStart)
      let nowMs = Date().timeIntervalSince1970 * 1000.0
      let elapsed = startMs > 0 ? max(0, Int((nowMs - startMs) / 1000.0)) : 0
      defaults.set(max(0, defaults.integer(forKey: kTodaySec)) + elapsed, forKey: kTodaySec)
    }
    defaults.set(false, forKey: kInInstagram)
    defaults.set(0.0, forKey: kSessionStart)
    UNUserNotificationCenter.current().removeAllPendingNotificationRequests()
    UNUserNotificationCenter.current().removeAllDeliveredNotifications()
  }

  private func armSwarm() async {
    let center = UNUserNotificationCenter.current()
    let settings = await center.notificationSettings()
    guard settings.authorizationStatus == .authorized || settings.authorizationStatus == .provisional else {
      return
    }
    center.removeAllPendingNotificationRequests()

    let limitSec = max(60, defaults.integer(forKey: kLimitMin) * 60)
    let elapsed = max(0, defaults.integer(forKey: kTodaySec))
    let remaining = limitSec - elapsed
    let alreadyOver = max(0, elapsed - limitSec)

    let offsets = activeOffsets()
    let messages = activeMessages()

    for (i, offset) in offsets.enumerated() {
      let fireIn = remaining > 0 ? remaining + offset : offset - alreadyOver
      if fireIn < 2 { continue }

      let (title, body) = messages[i % messages.count]
      let content = UNMutableNotificationContent()
      content.title = title
      content.body = body
      content.sound = .default

      let trigger = UNTimeIntervalNotificationTrigger(timeInterval: TimeInterval(fireIn), repeats: false)
      let req = UNNotificationRequest(identifier: "ig-swarm-\(i)", content: content, trigger: trigger)
      try? await center.add(req)
    }
  }
}

#if canImport(AppIntents)
@available(iOS 16.0, *)
public struct InstagramOpenedIntent: AppIntent {
  public static var title: LocalizedStringResource = "Instagram Opened"
  public static var openAppWhenRun: Bool = false
  public init() {}
  public func perform() async throws -> some IntentResult {
    await InstagramTimerStore.shared.onInstagramOpened()
    return .result()
  }
}

@available(iOS 16.0, *)
public struct InstagramClosedIntent: AppIntent {
  public static var title: LocalizedStringResource = "Instagram Closed"
  public static var openAppWhenRun: Bool = false
  public init() {}
  public func perform() async throws -> some IntentResult {
    InstagramTimerStore.shared.onInstagramClosed()
    return .result()
  }
}

@available(iOS 16.0, *)
public struct DistractionShortcuts: AppShortcutsProvider {
  public static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: InstagramOpenedIntent(),
      phrases: ["Start Instagram timer in \(.applicationName)"],
      shortTitle: "Instagram Opened",
      systemImageName: "timer"
    )
    AppShortcut(
      intent: InstagramClosedIntent(),
      phrases: ["Stop Instagram timer in \(.applicationName)"],
      shortTitle: "Instagram Closed",
      systemImageName: "stop.circle"
    )
  }
}
#endif

public class InstagramTimerModule: Module {
  public func definition() -> ModuleDefinition {
    Name("InstagramTimer")

    Function("getState") {
      InstagramTimerStore.shared.currentStateMap()
    }

    Function("setLimitMinutes") { (minutes: Int) in
      InstagramTimerStore.shared.setLimitMinutes(minutes)
    }

    Function("setSwarmConfig") { (offsetsSec: [Int], messagesJson: String) in
      InstagramTimerStore.shared.setSwarmConfig(offsetsSec: offsetsSec, messagesJson: messagesJson)
    }

    Function("resetToday") {
      InstagramTimerStore.shared.resetToday()
    }

    Function("startWatcher") { false }
    Function("stopWatcher") { false }
    Function("openUsageAccessSettings") { false }

    Function("openShortcutsApp") {
      DispatchQueue.main.async {
        if let url = URL(string: "shortcuts://") {
          UIApplication.shared.open(url)
        }
      }
      return true
    }
  }
}
