import { invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  actionSummary,
  activateAppForLearning,
  APP_ICON_CHANGED_EVENT,
  audioPhaseLabel,
  chordLabel,
  connectionPhaseLabel,
  formatDiagnosticReport,
  GITHUB_REPOSITORY_URL,
  getApplicationLanguage,
  getOpenWindowAtLaunch,
  identityShortcutByButton,
  isAppSwitcherMacroChord,
  isKnownButtonAction,
  isRecommendedVoiceEndpoint,
  latestMacroDefinitions,
  exportDiagnosticBundle,
  fetchSupplementalUpdateBadge,
  openAppLabel,
  openGitHubRepository,
  openLogDirectory,
  openTypelessHomepage,
  openVbCableDownloadPage,
  openVokieHomepage,
  registerCommonPhraseAvailability,
  registerPresetAppNames,
  clearPresetAppNames,
  remoteModelLabel,
  saveApplicationLanguage,
  setAppIcon,
  setOpenWindowAtLaunch,
  shortcutCapability,
  takeUpdateCompletedVersion,
  TYPELESS_HOMEPAGE_URL,
  VB_CABLE_DOWNLOAD_URL,
  VOKIE_HOMEPAGE_URL,
  type AudioPhase,
  type ButtonAction,
  type ConnectionPhase,
  type DiagnosticReport,
} from "./bridge";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl: vi.fn() }));

describe("sharing and app icon sync", () => {
  afterEach(() => {
    delete (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
    vi.mocked(invoke).mockReset();
  });

    it("notifies the shell immediately after the app icon is applied", async () => {
    (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {};
    vi.mocked(invoke).mockResolvedValueOnce("standard");
    const listener = vi.fn<(event: Event) => void>();
    window.addEventListener(APP_ICON_CHANGED_EVENT, listener);

    await expect(setAppIcon("standard")).resolves.toBe("standard");

    expect(invoke).toHaveBeenCalledWith("set_app_icon", { identifier: "standard" });
    expect(listener).toHaveBeenCalledOnce();
    expect((listener.mock.calls[0][0] as CustomEvent).detail).toBe("standard");
    window.removeEventListener(APP_ICON_CHANGED_EVENT, listener);
  });

  it("reads the supplemental update badge through the private IPC seam", async () => {
    (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {};
    vi.mocked(invoke).mockResolvedValueOnce({ version: "windows-v1", force: true });

    await expect(fetchSupplementalUpdateBadge()).resolves.toEqual({
      version: "windows-v1",
      force: true,
    });
    expect(invoke).toHaveBeenCalledWith("fetch_supplemental_update_badge");

    delete (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
    vi.mocked(invoke).mockClear();
    await expect(fetchSupplementalUpdateBadge()).resolves.toEqual({
      version: null,
      force: false,
    });
    expect(invoke).not.toHaveBeenCalled();
  });
});

describe("mouse actions", () => {
  it("summarizes clicks, movement, and wheel amounts", () => {
    expect(actionSummary({ type: "scroll", direction: "down", steps: 5 })).toBe("滚轮向下 5 格");
    expect(actionSummary({ type: "page_up" })).toBe("向上翻页");
    expect(actionSummary({ type: "page_down" })).toBe("向下翻页");
    expect(actionSummary({ type: "scroll_to_top" })).toBe("滚到顶部");
    expect(actionSummary({ type: "scroll_to_bottom" })).toBe("滚到底部");
    expect(actionSummary({ type: "mouse_move", direction: "left", distance: 75 })).toBe("鼠标向左 75 px");
    expect(actionSummary({ type: "mouse_click", kind: "double_left" })).toBe("左键双击");
  });

  it("summarizes the focus-input action", () => {
    // 动作摘要会显示在按键格子上，文案即用户可见串（product-copy 口径）。
    expect(actionSummary({ type: "focus_input" })).toBe("聚焦输入框");
  });

  it("summarizes the app switcher session by its action name, like Mac actionSummary", () => {
    expect(actionSummary({ type: "app_switcher" })).toBe("切换应用");
    // 旧的一次性 Alt + Tab 快捷键仍按组合键显示，与新会话动作区分。
    expect(actionSummary({ type: "shortcut", chord: { keys: ["alt", "tab"] } })).toBe(
      "Alt + Tab",
    );
  });

  it("shows preset action names on mapping cells like Mac actionSummary", () => {
    expect(actionSummary({ type: "shortcut", chord: { keys: ["left_windows", "d"] } })).toBe(
      "显示桌面",
    );
    expect(actionSummary({ type: "shortcut", chord: { keys: ["control", "c"] } })).toBe("复制");
    expect(actionSummary({ type: "shortcut", chord: { keys: ["left_windows", "l"] } })).toBe(
      "锁定",
    );
    expect(actionSummary({ type: "shortcut", chord: { keys: ["control", "w"] } })).toBe(
      "关闭窗口",
    );
    expect(actionSummary({ type: "shortcut", chord: { keys: ["backspace"] } })).toBe("退格");
    // 自定义（非预设）快捷键仍显示实际组合键。
    expect(actionSummary({ type: "shortcut", chord: { keys: ["control", "k"] } })).toBe(
      "Ctrl + K",
    );
  });

  it("labels actions written by a newer schema instead of treating them as unset", () => {
    // 2026-11-11：旧构建读到新版本的未知动作时必须明确标注，
    // 不能走 disabled/未设置的显示口径，也不能尝试读不存在的 chord。
    const future = { type: "future_action", foo: 1 } as unknown as ButtonAction;
    expect(isKnownButtonAction(future)).toBe(false);
    expect(actionSummary(future)).toBe("不支持的动作（来自更新版本）");
    expect(actionSummary({ type: "shortcut", chord: { keys: ["control", "k"] } })).toBe(
      "Ctrl + K",
    );
  });

  it("recognizes only the Alt + Tab macro chord as the switcher session", () => {
    expect(isAppSwitcherMacroChord({ modifiers: ["alt"], key: "tab" })).toBe(true);
    expect(isAppSwitcherMacroChord({ modifiers: ["control", "alt"], key: "tab" })).toBe(false);
    expect(isAppSwitcherMacroChord({ modifiers: ["alt"], key: "escape" })).toBe(false);
    expect(isAppSwitcherMacroChord({ modifiers: [], key: "tab" })).toBe(false);
    expect(isAppSwitcherMacroChord(undefined)).toBe(false);
  });
});

describe("open application labels", () => {
  it("prefixes 打开 with the product naming and keeps Latin spacing", () => {
    expect(openAppLabel("微信")).toBe("打开微信");
    expect(openAppLabel("WorkBuddy")).toBe("打开 WorkBuddy");
    expect(openAppLabel("RemoteMic Bridge")).toBe("打开 RemoteMic Bridge");
    expect(openAppLabel("")).toBe("打开应用");
  });

  it("summarizes preset and custom open-app actions with the same label", () => {
    registerPresetAppNames([{ id: "sayall", name: "RemoteMic Bridge" }]);
    expect(actionSummary({ type: "open_app", target: "sayall" })).toBe("打开 RemoteMic Bridge");
    expect(actionSummary({ type: "open_app", target: "C:\\Apps\\Example.exe" })).toBe(
      "打开 Example",
    );
    clearPresetAppNames();
  });

  // 2026-11-06 现场：切到「组合动作 / 连接 / 我的」再回「按键」，格子先显示
  // `netease_music` 这类内部 id，约 1.5 秒后才跳成「网易云音乐」。根因是
  // `registerPresetAppNames` 每次 clear 整张表，而按键页挂载早期只拿得到
  // 「自定义应用」这一部分列表。
  it("keeps known preset names when a later registration carries only a partial list", () => {
    registerPresetAppNames([
      { id: "sayall", name: "RemoteMic Bridge" },
      { id: "netease_music", name: "网易云音乐" },
    ]);
    registerPresetAppNames([{ id: "C:\\Apps\\WPS.exe", name: "WPS演示" }]);
    expect(actionSummary({ type: "open_app", target: "netease_music" })).toBe("打开网易云音乐");
    expect(actionSummary({ type: "open_app", target: "C:\\Apps\\WPS.exe" })).toBe("打开 WPS演示");
    clearPresetAppNames();
  });

  it("ignores blank entries without dropping names already known", () => {
    registerPresetAppNames([{ id: "netease_music", name: "网易云音乐" }]);
    registerPresetAppNames([
      { id: "", name: "空 id" },
      { id: "empty_name", name: "   " },
    ]);
    expect(actionSummary({ type: "open_app", target: "netease_music" })).toBe("打开网易云音乐");
    clearPresetAppNames();
  });

  it("restores preset names from the local first-frame cache on module load", async () => {
    localStorage.setItem(
      "sayall.preset-app-names.v1",
      JSON.stringify([["netease_music", "网易云音乐"]]),
    );
    vi.resetModules();
    const fresh = await import("./bridge");
    expect(fresh.actionSummary({ type: "open_app", target: "netease_music" })).toBe(
      "打开网易云音乐",
    );
    localStorage.clear();
    clearPresetAppNames();
  });
});

describe("learning input bridge", () => {
  afterEach(() => {
    delete (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
    vi.mocked(invoke).mockReset();
  });

  it("opens the target app before starting the learning window", async () => {
    (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {};
    vi.mocked(invoke).mockResolvedValueOnce(undefined);

    await activateAppForLearning("notepad");

    expect(invoke).toHaveBeenCalledWith("activate_app_for_learning", { target: "notepad" });
  });
});

describe("common phrases action（公开构建兼容与可用性）", () => {
  it("summarizes the open-common-phrases action with the component availability", () => {
    // 缺私有组件（公开构建默认）：已保存的绑定不静默替换，标为「当前不可用」。
    registerCommonPhraseAvailability(false);
    expect(actionSummary({ type: "open_common_phrases" })).toBe("打开常用语（当前不可用）");
    registerCommonPhraseAvailability(true);
    expect(actionSummary({ type: "open_common_phrases" })).toBe("打开常用语");
    // 复原全局状态，避免污染其他用例（注册是模块级缓存，同预设应用名）。
    registerCommonPhraseAvailability(false);
  });
});

describe("phone remote button titles", () => {
  beforeEach(() => {
    window.localStorage.removeItem("sayall.preset-app-names.v1");
  });
  afterEach(() => {
    delete (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
    window.localStorage.removeItem("sayall.preset-app-names.v1");
    vi.mocked(invoke).mockReset();
    vi.resetModules();
  });

  it("primes action name and availability caches before syncing titles", async () => {
    // 现场：应用恢复在连接页启动时，按键页/个人中心从未挂载，名称与常用语可用性缓存
    // 保持默认值，手机遥控标题退化成「打开常用语（当前不可用）」与通用「执行组合动作」。
    (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {};
    const snapshot = {
      availability: "available",
      membership: "active",
      ios: { state: "idle", expiresAt: null, deviceName: null, qrCode: null },
      web: { state: "idle", expiresAt: null, deviceName: null, miniProgramCode: null },
      trustedDeviceCount: 0,
      approval: null,
      webApproval: null,
    };
    vi.mocked(invoke).mockImplementation(async (command: string) => {
      switch (command) {
        case "list_preset_apps":
          return [{ id: "sayall", name: "RemoteMic Bridge", installed: true }];
        case "get_combined_actions":
          return {
            formatVersion: 1,
            definitions: [
              {
                schemaVersion: "0.1",
                macroId: "macro.1",
                version: "1.0.0",
                name: "组合动作 1",
                steps: [],
              },
            ],
          };
        case "common_phrase_panel_available":
          return true;
        case "get_effective_button_mappings":
          return {
            enabled: true,
            actions: {
              home: { single: { type: "open_app", target: "sayall" } },
              tv: {
                single: { type: "run_macro", macroId: "macro.1", macroVersion: "1.0.0" },
              },
              volume_down: { single: { type: "open_common_phrases" } },
            },
          };
        case "start_phone_remote_web":
        case "stop_phone_remote_web":
          return snapshot;
        default:
          return undefined;
      }
    });
    const fresh = await import("./bridge");
    try {
      await fresh.startPhoneRemoteWeb();
      expect(invoke).toHaveBeenCalledWith("start_phone_remote_web", { source: "manual" });
      const titlesCall = vi
        .mocked(invoke)
        .mock.calls.find(([command]) => command === "set_phone_remote_button_titles");
      expect(titlesCall?.[1]).toEqual({
        titles: {
          home: "打开 RemoteM",
          tv: "执行组合动作 1",
          volume_down: "打开常用语",
        },
      });
      // 预热只查可用性，不读取面板快照（会消费一次性失败提示）。
      expect(
        vi.mocked(invoke).mock.calls.some(
          ([command]) => command === "common_phrase_panel_snapshot",
        ),
      ).toBe(false);
    } finally {
      await fresh.stopPhoneRemoteWeb();
    }
  });

  it("retries only the failed cache source on the next prime", async () => {
    (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {};
    let macroAttempts = 0;
    vi.mocked(invoke).mockImplementation(async (command: string) => {
      switch (command) {
        case "list_preset_apps":
          return [];
        case "get_combined_actions":
          macroAttempts += 1;
          if (macroAttempts === 1) throw new Error("ipc_not_ready");
          return {
            formatVersion: 1,
            definitions: [
              {
                schemaVersion: "0.1",
                macroId: "macro.1",
                version: "1.0.0",
                name: "组合动作 1",
                steps: [],
              },
            ],
          };
        case "common_phrase_panel_available":
          return true;
        default:
          return undefined;
      }
    });
    const fresh = await import("./bridge");
    await fresh.primeActionTitleCaches();
    expect(
      fresh.actionSummary({ type: "run_macro", macroId: "macro.1", macroVersion: "1.0.0" }),
    ).toBe("执行组合动作");

    await fresh.primeActionTitleCaches();
    expect(
      fresh.actionSummary({ type: "run_macro", macroId: "macro.1", macroVersion: "1.0.0" }),
    ).toBe("执行组合动作 1");
    const callsOf = (name: string) =>
      vi.mocked(invoke).mock.calls.filter(([command]) => command === name);
    expect(callsOf("get_combined_actions")).toHaveLength(2);
    expect(callsOf("list_preset_apps")).toHaveLength(1);
    expect(callsOf("common_phrase_panel_available")).toHaveLength(1);
  });
});

describe("mapping capability matrix（单响应判定，用于信息提示）", () => {
  it("无原生效果的电源全部触发单响应；菜单附带右键菜单", () => {
    expect(shortcutCapability("power", "long", "rc003")).toBe("all");
    expect(shortcutCapability("power", "single", "rc003")).toBe("all");
    expect(shortcutCapability("menu", "single", "rc003")).toBe("none");
    expect(shortcutCapability("menu", "double", "rc003")).toBe("none");
  });

  it("武装族（确定/方向/主页）单击可同键对冲，双击/长按判定为附带原生动作", () => {
    expect(shortcutCapability("ok", "single", "rc003")).toBe("identity");
    expect(shortcutCapability("ok", "double", "rc003")).toBe("none");
    expect(shortcutCapability("ok", "long", "rc003")).toBe("none");
    expect(shortcutCapability("up", "single", "rc003")).toBe("identity");
    expect(shortcutCapability("down", "single", "rc001")).toBe("identity");
    expect(shortcutCapability("left", "single", "rc003")).toBe("identity");
    expect(shortcutCapability("left", "double", "rc001")).toBe("none");
    expect(shortcutCapability("right", "long", "rc001")).toBe("none");
    expect(shortcutCapability("home", "single", "rc003")).toBe("identity");
  });

  it("TV 仍无同键能力，但返回/音量±已开放自定义", () => {
    expect(shortcutCapability("tv", "single", "rc003")).toBe("none");
    expect(shortcutCapability("tv", "long", "rc001")).toBe("none");
    for (const button of ["back", "volume_up", "volume_down"] as const) {
      expect(shortcutCapability(button, "single", "rc003")).toBe("all");
      expect(shortcutCapability(button, "double", "rc001")).toBe("all");
      expect(shortcutCapability(button, "long", "unknown")).toBe("all");
    }
  });

  it("identityShortcutByButton 对齐 Rust native_key（泄漏对冲判定依据）", () => {
    expect(identityShortcutByButton.ok).toBe("enter");
    expect(identityShortcutByButton.up).toBe("up");
    expect(identityShortcutByButton.down).toBe("down");
    expect(identityShortcutByButton.left).toBe("left");
    expect(identityShortcutByButton.right).toBe("right");
    expect(identityShortcutByButton.home).toBe("home");
    expect(identityShortcutByButton.tv).toBeUndefined();
    expect(identityShortcutByButton.power).toBeUndefined();
  });
});

describe("voice endpoint recommendation", () => {
  const candidate = (name: string, isVirtualCableCandidate = true) => ({
    id: name,
    name,
    isVirtualCableCandidate,
  });

  it("recommends only the standard VB-Audio CABLE Input", () => {
    expect(isRecommendedVoiceEndpoint(candidate("CABLE Input (VB-Audio Virtual Cable)"))).toBe(
      true,
    );
    // 后端的候选判定更宽（自动选择与安装检测用）：非标准端点不得进推荐位。
    expect(isRecommendedVoiceEndpoint(candidate("CABLE-A Input (VB-Audio Cable A)"))).toBe(false);
    expect(isRecommendedVoiceEndpoint(candidate("CABLE Input (CI Simulation)"))).toBe(false);
    expect(isRecommendedVoiceEndpoint(candidate("扬声器 (Realtek Audio)", false))).toBe(false);
  });

  it("uses the vendor key names for keys that were confusable in Chinese", () => {
    expect(chordLabel({ keys: ["backspace"] })).toBe("Backspace");
    expect(chordLabel({ keys: ["delete"] })).toBe("Delete");
    expect(chordLabel({ keys: ["control", "c"] })).toBe("Ctrl + C");
    // 普通快捷键显示不区分左右 Win，与预设芯片的 "Win + Shift + S" 一致；
    // 语音键仍用 voiceHoldHotkeyLabel 保留左右。
    expect(chordLabel({ keys: ["left_windows", "shift", "s"] })).toBe("Win + Shift + S");
    expect(chordLabel({ keys: ["right_windows", "d"] })).toBe("Win + D");
  });
});

describe("connection phase presentation", () => {
  it("covers every serialized Rust connection phase", () => {
    const phases: ConnectionPhase[] = [
      "idle",
      "connecting",
      "discovering",
      "awaiting_capabilities",
      "ready",
      "streaming",
      "draining",
      "reconnecting",
      "suspended",
      "disconnected",
      "failed",
    ];

    expect(phases.map(connectionPhaseLabel)).toEqual([
      "尚未连接",
      "正在连接遥控器",
      "正在连接遥控器",
      "正在确认语音功能",
      "已连接",
      "正在接收语音",
      "正在结束本次语音",
      "正在等待遥控器重连",
      "电脑已进入睡眠",
      "遥控器已断开",
      "连接失败",
    ]);
  });

  it("展示 RC001、RC003 和未知型号", () => {
    expect(remoteModelLabel("rc001")).toBe("小米蓝牙语音遥控器 2");
    expect(remoteModelLabel("rc003")).toBe("小米蓝牙语音遥控器 2 Pro");
    expect(remoteModelLabel("unknown")).toBe("连接后显示");
  });

  it("covers every serialized Rust audio phase", () => {
    const phases: AudioPhase[] = [
      "unconfigured",
      "ready",
      "streaming",
      "draining",
      "failed",
      "unsupported",
    ];

    expect(phases.map(audioPhaseLabel)).toEqual([
      "尚未选择设备",
      "已就绪",
      "正在写入语音",
      "正在结束",
      "语音设备出错",
      "当前环境不支持语音设备",
    ]);
  });
});

describe("diagnostic report presentation", () => {
  it("adds an explicit generation time without changing the captured report", () => {
    const report: DiagnosticReport = {
      schemaVersion: 5,
      appVersion: "0.1.0",
      appBuild: "1001",
      sourceRevision: "0123456789012345678901234567890123456789",
      buildChannel: "local-test",
      windowsVersion: "10.0.26100",
      processArchitecture: "x86_64",
      bootType: "full",
      fastStartupEnabled: true,
      platform: "windows",
      verificationStatus: "待真机验证",
      capabilities: {
        windowsApiAvailable: true,
        bleScanAvailable: true,
        bleVoiceReady: false,
        wasapiReady: false,
        rawInputReady: false,
        sendInputReady: true,
      },
      connection: {
        phase: "disconnected",
        capabilitiesConfirmed: false,
        sampleRate: null,
        frameSize: null,
        decodedSamples: 0,
        generation: 2,
        reconnectAttempt: 1,
        powerNotificationsAvailable: true,
        errorPresent: false,
      },
      audio: {
        phase: "unconfigured",
        endpointConfigured: false,
        queuedSamples: 0,
        submittedSamples: 0,
        generation: 0,
        errorPresent: false,
      },
      rawInput: {
        phase: "stopped",
        matchedDeviceCount: 0,
        rawEventCount: 0,
        semanticEdgeCount: 0,
        lastButton: null,
        lastIsPressed: null,
        errorPresent: false,
      },
      sendInput: {
        available: true,
        submittedBatches: 0,
        submittedEvents: 0,
        errorPresent: false,
      },
      buttonMapping: {
        enabled: true,
        gateActive: false,
        listenerActive: false,
        swallowedEdges: 0,
        leakedDowns: 0,
        firedGestures: 0,
        uipiBlocked: 0,
        errorPresent: false,
      },
    };

    const formatted = JSON.parse(formatDiagnosticReport(report, "2026-09-01T00:00:00.000Z"));
    expect(formatted.generatedAt).toBe("2026-09-01T00:00:00.000Z");
    expect(formatted.connection.generation).toBe(2);
    expect(formatted).not.toHaveProperty("remoteName");
    expect(formatted.audio).not.toHaveProperty("selectedEndpointName");
  });
});

describe("VB-CABLE download guidance", () => {
  it("opens only the official VB-Audio page in browser preview", async () => {
    const open = vi.spyOn(window, "open").mockImplementation(() => null);

    await openVbCableDownloadPage();

    expect(open).toHaveBeenCalledWith(VB_CABLE_DOWNLOAD_URL, "_blank", "noopener,noreferrer");
    open.mockRestore();
  });
});

describe("设置页外部入口（GitHub）", () => {
  afterEach(() => {
    delete (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
    vi.mocked(openUrl).mockReset();
  });

  it("指向 Windows 仓库地址", () => {
    expect(GITHUB_REPOSITORY_URL).toBe("https://github.com/GetSayAll/remote-mic-app-windows");
  });

  it("浏览器预览下用新标签打开，不调用 Tauri opener", async () => {
    const open = vi.spyOn(window, "open").mockImplementation(() => null);

    await openGitHubRepository();

    expect(open).toHaveBeenNthCalledWith(1, GITHUB_REPOSITORY_URL, "_blank", "noopener,noreferrer");
    expect(openUrl).not.toHaveBeenCalled();
    open.mockRestore();
  });

  it("Tauri 运行时交给 opener 插件，地址必须与 capability 白名单逐字一致", async () => {
    (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {};
    vi.mocked(openUrl).mockResolvedValue(undefined);

    await openGitHubRepository();

    expect(vi.mocked(openUrl).mock.calls.map(([url]) => url)).toEqual([
      GITHUB_REPOSITORY_URL,
    ]);
  });

  it("Typeless 官网交给 opener，地址不带任何追踪参数", async () => {
    (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {};
    vi.mocked(openUrl).mockResolvedValue(undefined);

    await openTypelessHomepage();

    expect(TYPELESS_HOMEPAGE_URL).toBe("https://www.typeless.com/");
    expect(vi.mocked(openUrl)).toHaveBeenCalledWith(TYPELESS_HOMEPAGE_URL);
  });

  it("Vokie 官网交给 opener，地址不带任何追踪参数", async () => {
    (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {};
    vi.mocked(openUrl).mockResolvedValue(undefined);

    await openVokieHomepage();

    expect(VOKIE_HOMEPAGE_URL).toBe("https://vokie.com/");
    expect(vi.mocked(openUrl)).toHaveBeenCalledWith(VOKIE_HOMEPAGE_URL);
  });
});

describe("应用语言与更新事件（清理版）", () => {
  afterEach(() => {
    delete (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
    vi.mocked(invoke).mockReset();
    vi.mocked(openUrl).mockReset();
  });

            it("应用语言按 system / zh-Hans / en 原样走 Rust", async () => {
    (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {};
    vi.mocked(invoke)
      .mockResolvedValueOnce("en")
      .mockResolvedValueOnce("zh-Hans");

    await expect(getApplicationLanguage("language-1")).resolves.toBe("en");
    await expect(
      saveApplicationLanguage("zh-Hans", "language-1"),
    ).resolves.toBe("zh-Hans");

    expect(vi.mocked(invoke).mock.calls).toEqual([
      ["get_application_language", { operationId: "language-1" }],
      ["set_application_language", { language: "zh-Hans", operationId: "language-1" }],
    ]);
  });

  });

describe("组合动作：同一条动作只保留最新版本（2026-10-15 现场回归）", () => {
  const make = (macroId: string, version: string, name: string) => ({
    schemaVersion: "0.1",
    macroId,
    version,
    name,
    steps: [
      {
        stepId: "step.01",
        action: "open_application" as const,
        parameters: { target: "notepad" },
      },
    ],
  });

  it("同 id 多版本只保留最新，顺序按首次出现（编辑后不跳位）", () => {
    const grouped = latestMacroDefinitions([
      make("macro.aaaaaaa1", "1.0.0", "旧名字"),
      make("macro.aaaaaaa1", "1.0.1", "新名字"),
      make("macro.bbbbbbb2", "1.0.0", "另一个"),
    ]);
    expect(grouped).toHaveLength(2);
    expect(grouped[0].name).toBe("新名字");
    expect(grouped[0].version).toBe("1.0.1");
    expect(grouped[1].macroId).toBe("macro.bbbbbbb2");
  });

  it("新版本在前时同样只留最新", () => {
    const grouped = latestMacroDefinitions([
      make("macro.aaaaaaa1", "1.0.2", "最新"),
      make("macro.aaaaaaa1", "1.0.0", "旧"),
    ]);
    expect(grouped).toHaveLength(1);
    expect(grouped[0].version).toBe("1.0.2");
  });

  it("空库与单条原样返回", () => {
    expect(latestMacroDefinitions([])).toEqual([]);
    const single = [make("macro.aaaaaaa1", "1.0.0", "唯一")];
    expect(latestMacroDefinitions(single)).toEqual(single);
  });
});

describe("诊断日志目录入口", () => {
  afterEach(() => {
    delete (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
    vi.mocked(invoke).mockReset();
  });

  it("在 Tauri 运行时按精确命令名交给 Rust，并原样回传目录", async () => {
    (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {};
    const directory = "C:\\Users\\probe\\AppData\\Local\\RemoteMic Bridge\\Logs";
    vi.mocked(invoke).mockResolvedValue(directory);

    await expect(openLogDirectory()).resolves.toBe(directory);
    // 命令名写错或 Rust 侧漏注册时这里会红——这是该入口唯一的前端契约。
    // 前端不拼接、不传路径参数：目录由 Rust 从日志初始化结果推导。
    expect(invoke).toHaveBeenCalledWith("open_log_directory");
  });

  it("浏览器预览下明确不可用而不是静默失败", async () => {
    await expect(openLogDirectory()).rejects.toThrow("当前是浏览器预览，无法打开日志目录");
    expect(invoke).not.toHaveBeenCalled();
  });
});

describe("诊断包导出入口", () => {
  afterEach(() => {
    delete (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
    vi.mocked(invoke).mockReset();
  });

  it("在 Tauri 运行时按精确命令名交给 Rust，并原样回传结果", async () => {
    (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {};
    const outcome = {
      zipPath: "C:\\Users\\probe\\Desktop\\sayall-diag-20261214T000000000Z.zip",
      appLogCount: 3,
      serviceLogCount: 2,
      totalBytes: 2048,
    };
    vi.mocked(invoke).mockResolvedValue(outcome);

    await expect(exportDiagnosticBundle()).resolves.toEqual(outcome);
    expect(invoke).toHaveBeenCalledWith("export_diagnostic_bundle");
  });

  it("浏览器预览下明确不可用而不是静默失败", async () => {
    await expect(exportDiagnosticBundle()).rejects.toThrow("当前是浏览器预览，无法导出诊断包");
    expect(invoke).not.toHaveBeenCalled();
  });
});

describe("启动时自动打开主面板（设置页「启动行为」）", () => {
  afterEach(() => {
    delete (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
    vi.mocked(invoke).mockReset();
  });

  it("浏览器预览按新装默认返回开启，不调用 IPC", async () => {
    await expect(getOpenWindowAtLaunch()).resolves.toBe(true);
    expect(invoke).not.toHaveBeenCalled();
  });

  it("Tauri 运行时使用精确命令名与参数名", async () => {
    (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {};
    vi.mocked(invoke).mockResolvedValue(false);

    await expect(getOpenWindowAtLaunch()).resolves.toBe(false);
    expect(invoke).toHaveBeenCalledWith("get_open_window_at_launch");

    vi.mocked(invoke).mockReset();
    vi.mocked(invoke).mockResolvedValue(false);
    await expect(setOpenWindowAtLaunch(false)).resolves.toBe(false);
    // 参数名必须与 Rust `set_open_window_at_launch(enabled: bool)` 一致；
    // 不匹配时 Tauri 只会报缺参，界面只能看到一句 IPC 失败。
    expect(invoke).toHaveBeenCalledWith("set_open_window_at_launch", { enabled: false });
  });

  it("浏览器预览下保存明确不可用", async () => {
    await expect(setOpenWindowAtLaunch(false)).rejects.toThrow(
      "当前是浏览器预览，无法设置启动时打开主面板",
    );
    expect(invoke).not.toHaveBeenCalled();
  });
});

describe("更新完成提示（对齐 Mac `update.completed.*`）", () => {
  afterEach(() => {
    delete (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
    vi.mocked(invoke).mockReset();
  });

  it("浏览器预览没有更新机制，返回 null 且不调 IPC", async () => {
    await expect(takeUpdateCompletedVersion()).resolves.toBeNull();
    expect(invoke).not.toHaveBeenCalled();
  });

  it("Tauri 运行时使用精确命令名", async () => {
    (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {};
    vi.mocked(invoke).mockResolvedValue("1.0.0");

    await expect(takeUpdateCompletedVersion()).resolves.toBe("1.0.0");
    expect(invoke).toHaveBeenCalledWith("take_update_completed_version");
  });
});
