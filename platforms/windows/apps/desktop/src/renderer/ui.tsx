import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type SetStateAction } from "react";
import { LoginScreen } from "./app/LoginScreen";
import {
  clearLoginCodeCooldowns,
  initialLoginCodeCooldownByChannel,
  loginCodeCooldownForChannel,
  setChannelLoginCodeCooldown
} from "./app/login-code-cooldown";
import { WorkspaceModules } from "./app/WorkspaceModules";
import { isCustomIdentityAvatar, preferIdentityAvatar } from "./app/identity-avatar";
import { FeaturePanel } from "./app/FeaturePanel";
import { coerceValueBySchema, createSchemaFieldRenderer, setValueAtPath } from "./app/schema-fields";
import { SettingsWorkspace } from "./app/SettingsWorkspace";
import { AppShell } from "./app/AppShell";
import { ThreadContextMenu } from "./app/ThreadContextMenu";
import { AuthLoadingScreen } from "./app/BootstrapScreens";
import { createMcpServerActions } from "./app/mcp-server-actions";
import { useDesktopCore } from "./app/useDesktopCore";
import { SidebarIcon } from "./app/SidebarIcon";
import { markThreadActiveInCatalog } from "./app/thread-order";
import { compactModelAttachment } from "./app/model-attachment-policy";
import { isComposerThreadRunning, keepNewInputBelowHistoricalOutput, patchRuntimeSnapshotMessagesForTurn, reconcileThreadDisplayMessages } from "./app/thread-activity-policy";
import { snapshotToDisplayMessages } from "./app/thread-hydration";
import { enqueueComposerDraft, takeNextComposerQueueItem } from "./app/composer-queue";
import { markApprovalActivitiesSettling, mergeAssistantActivityItems } from "./app/assistant-activity-merge";
import { parseUsageExceptionCommand } from "./app/usage-exception-command";
import {
  APP_UPDATE_STATUS_POLL_MS,
  shouldRefreshAppUpdateOnWindowSignal
} from "./app/app-update-status-poll";
import {
  buildAppUpdateErrorProgress,
  isSameAppUpdateVersion,
  shouldAutoOpenAppUpdateDiscover
} from "./app/app-update-progress-copy";
import {
  isSubscriptionInactiveError,
  isUserCancelledModelError,
  mapModelGatewayDesktopAuthUserMessage,
  mapModelGatewayEmptyAssistantUserMessage,
  mapModelGatewayEmptyImagePromptUserMessage,
  mapModelGatewayModelAccessUserMessage,
  mapModelGatewayOcrTypeUserMessage,
  mapModelGatewayReasoningThinkingComboUserMessage,
  mapModelGatewayAsrPathUserMessage,
  mapModelGatewaySpeechTextRequiredUserMessage,
  isModelGatewayTimeoutError,
  mapModelGatewayTimeoutUserMessage,
  mapModelGatewayTokenhubPostpaidUserMessage,
  mapSubscriptionInactiveUserMessage,
  toUserFacingModelFailureMessage
} from "../shared/model-user-facing-error.ts";
import {
  isComposerHiddenModelId,
  isComposerHiddenSkillName
} from "../shared/composer-specialty-model-ids.ts";
import {
  LOGIN_FAILURE_FALLBACK,
  normalizeLoginErrorMessage
} from "./app/login-error-message.ts";
import { planAutomationThreadTarget } from "../shared/automation-thread-recovery.ts";
import { codexAutomationSendPlan } from "../shared/automation-run-history.ts";
import { projectWorkspaces, normalizeWorkspaceCatalog, resolveUserVisibleThreadSelection, shouldRepairSelectedThread, userVisibleThreads } from "./app/workspace-visibility";
import {
  cloneNewChatComposerDraft,
  createAndActivateNewChatThread,
  NewChatThreadActivationError,
  resolveNewChatWorkspaceId,
  shouldCreateChatThreadBeforeSend,
  shouldCreateStandaloneChatThreadBeforeSend
} from "./app/new-chat-target";
import { composerSkillContextAfterReset } from "./app/composer-skill-context-reset";
import {
  readThreadComposerSkills,
  skillForThread,
  upsertThreadComposerSkill,
  writeThreadComposerSkills,
  type ThreadComposerSkill
} from "./app/thread-composer-skill";
import type {
  AutomationSpec,
  PhaseOneSnapshot,
  PluginSpec,
  SearchResultSpec,
  SkillSpec,
  UsageExceptionFeedbackPreview,
  WorkspaceCatalogItem,
  WorkspaceThreadRecord,
  WorkspaceTimelineEvent
} from "@codex-forge/protocol";
import { INTERNAL_CHAT_WORKSPACE_ID } from "@codex-forge/protocol";
import {
  SettingsNavIcon,
  SettingsSwitch,
  WorkspaceTree,
  buildWorkspaceTree,
  collectDirectoryKeys,
  emptySnapshot,
  featureItems,
  formatEnvText,
  formatRelativeTimeLabel,
  formatSearchKind,
  formatTimelineType,
  initialDesktopAuthStatus,
  initialDesktopPreferences,
  initialDraft,
  initialFeatureConfig,
  initialLoginForm,
  initialMcpServer,
  initialModelConfig,
  initialPatchForm,
  isCnMobile,
  optionalLoad,
  parseEnvText,
  resolveLoginIdentifier,
  settingsFeatureItem,
  shouldUseLoginCode,
  withTimeout
} from "./app/desktop-model";
import { projectModelChatCancellation, projectModelChatFailure } from "./app/model-chat-failure-projection";
import type {
  BootstrapPayload,
  ComposerToolFieldValueMap,
  ComposerToolChip,
  DesktopAuthStatusState,
  DesktopBootstrapStatusState,
  DesktopPreferencesState,
  FeatureConfigPayload,
  FeatureTab,
  LoginFormState,
  ManagedFeatureDraft,
  ManagedFeatureKind,
  McpDiscoveredToolState,
  McpServerHealthState,
  McpServerInspectionState,
  McpServerState,
  ModelChatMessage,
  ModelConfigState,
  PatchFormState,
  PreviewMode,
  PreviewPlacement,
  SettingsSection,
  SystemToolState,
  TerminalSessionState,
  ThreadContextMenuState,
  TreeNode,
  ConversationTurn
} from "./app/desktop-model";

function normalizeModelErrorMessage(error: unknown) {
  const message = (error instanceof Error ? error.message : String(error))
    .replace(/^Error invoking remote method 'phase1:chat-with-model':\s*(?:Error:\s*)?/i, "")
    .replace(/^Error invoking remote method \"phase1:chat-with-model\":\s*(?:Error:\s*)?/i, "")
    .replace(/^AgentHostClientError:\s*/i, "")
    .trim();
  const mapped = toUserFacingModelFailureMessage(message);
  if (mapped !== message) return mapped;
  const subscriptionMessage = mapSubscriptionInactiveUserMessage(message);
  if (subscriptionMessage) return subscriptionMessage;
  const ocrTypeMessage = mapModelGatewayOcrTypeUserMessage(message);
  if (ocrTypeMessage) return ocrTypeMessage;
  const speechTextMessage = mapModelGatewaySpeechTextRequiredUserMessage(message);
  if (speechTextMessage) return speechTextMessage;
  const asrPathMessage = mapModelGatewayAsrPathUserMessage(message);
  if (asrPathMessage) return asrPathMessage;
  const tokenhubMessage = mapModelGatewayTokenhubPostpaidUserMessage(message);
  if (tokenhubMessage) return tokenhubMessage;
  const emptyImageMessage = mapModelGatewayEmptyImagePromptUserMessage(message);
  if (emptyImageMessage) return emptyImageMessage;
  const emptyAssistantMessage = mapModelGatewayEmptyAssistantUserMessage(message);
  if (emptyAssistantMessage) return emptyAssistantMessage;
  const reasoningThinkingMessage = mapModelGatewayReasoningThinkingComboUserMessage(message);
  if (reasoningThinkingMessage) return reasoningThinkingMessage;
  const desktopAuthMessage = mapModelGatewayDesktopAuthUserMessage(message);
  if (desktopAuthMessage) return desktopAuthMessage;
  const modelAccessMessage = mapModelGatewayModelAccessUserMessage(message);
  if (modelAccessMessage) return modelAccessMessage;
  const gatewayTimeoutMessage = mapModelGatewayTimeoutUserMessage(message);
  if (gatewayTimeoutMessage) return gatewayTimeoutMessage;
  if (/fetch failed|failed to fetch|econnrefused|econnreset|enotfound|eai_again/i.test(message)) {
    return "无法连接模型服务，请检查网络或模型网关地址后重试。";
  }
  if (/this operation was aborted|aborterror|model request aborted|agent loop was cancelled/i.test(message)) {
    return "上一轮请求已被新消息取代或手动停止。请查看最新回复，或重试上一轮。";
  }
  if (/Model response stream timed out before producing output/i.test(message)) {
    return "模型长时间只有思考过程、没有可见正文，本轮已中止。请重试，或回复「继续输出正文」。";
  }
  if (/Agent host request timed out:\s*agent\.loop\.(?:advance|resume-approval)/i.test(message)) {
    return "本轮任务长时间无进展已超时。请重试；若任务本身很长，可分步继续。";
  }
  if (/Agent model callback timed out|model_callback_timeout/i.test(message)) {
    return "模型长时间无输出进展，本轮已超时。已保存当前进度，请重试或分步继续。";
  }
  if (/工具宿主进程异常退出|Tool Host exited before replying|hostFailure["']?\s*[:=]\s*["']?exit/i.test(message)) {
    return "工具宿主进程异常退出，并非安全策略拦截。请缩小递归检索/Select-String 范围后重试。";
  }
  if (/工具宿主执行超时|Tool Host timed out/i.test(message)) {
    return "工具宿主执行超时，并非安全策略拦截。请缩小命令范围或拆分步骤后重试。";
  }
  if (/被系统硬性安全护栏拦截|被安全策略拒绝|安全策略拒绝/i.test(message)) {
    return message;
  }
  return message;
}

type ReviewChangeFile = {
  filePath: string;
  status: string;
  additions: number;
  deletions: number;
  diff: string;
  source: string;
};

type QueuedComposerDraft = {
  id?: string;
  threadId: string;
  question: string;
  images: Array<{ name: string; path: string; url: string }>;
  tools: ComposerToolChip[];
  skill: SkillSpec | null;
  skillContext: string;
  modes: Array<"goal" | "plan">;
  createdAt: string;
};

export function App() {
  const [bootstrapState, setBootstrapState] = useState("正在连接本地 runtime...");
  const [snapshot, setSnapshot] = useState<PhaseOneSnapshot>(emptySnapshot);
  const [workspaceCatalog, setWorkspaceCatalog] = useState<WorkspaceCatalogItem[]>([]);
  const [shellCommand, setShellCommand] = useState("git status --short --branch");
  const [patchForm, setPatchForm] = useState<PatchFormState>(initialPatchForm);
  const [modelConfig, setModelConfig] = useState<ModelConfigState>(initialModelConfig);
  const [desktopPreferences, setDesktopPreferences] = useState<DesktopPreferencesState>(initialDesktopPreferences);
  const [environmentEnvText, setEnvironmentEnvText] = useState("");
  const [chatMessages, setChatMessagesState] = useState<ModelChatMessage[]>([]);
  const chatMessagesRef = useRef<ModelChatMessage[]>([]);
  const threadMessagesRef = useRef<Map<string, ModelChatMessage[]>>(new Map());
  // Codex scopes activities to a turn/item (requestId), not the whole thread.
  // Keep prior request buckets so late events are retained, not discarded.
  const requestActivitiesRef = useRef<Map<string, any[]>>(new Map());
  const selectedWorkspaceIdRef = useRef("");
  const selectedThreadIdRef = useRef("");
  const requestThreadIdsRef = useRef<Map<string, string>>(new Map());
  const [question, setQuestion] = useState("");
  const [usageExceptionFeedbackPreview, setUsageExceptionFeedbackPreview] = useState<
    (UsageExceptionFeedbackPreview & { commandText: string }) | null
  >(null);
  const [usageExceptionFeedbackBusy, setUsageExceptionFeedbackBusy] = useState(false);
  const [appUpdateStatus, setAppUpdateStatus] = useState<null | {
    currentVersion: string;
    available: boolean;
    latestVersion?: string;
    releaseId?: string;
    channel?: string;
    notes?: string;
    mandatory?: boolean;
    staged?: boolean;
    stagedPath?: string;
    skippedVersion?: string;
    detail: string;
  }>(null);
  const [appUpdateBusy, setAppUpdateBusy] = useState(false);
  const [appUpdateDiscoverOpen, setAppUpdateDiscoverOpen] = useState(false);
  /** Same-session cancel/skip before persisted skippedVersion is refreshed. */
  const [appUpdateSuppressedVersion, setAppUpdateSuppressedVersion] = useState<string | null>(null);
  const [appUpdateApplied, setAppUpdateApplied] = useState<null | {
    fromVersion: string;
    toVersion: string;
    notes: string;
  }>(null);
  const [appUpdateAppliedHydrated, setAppUpdateAppliedHydrated] = useState(false);
  const [appUpdateProgress, setAppUpdateProgress] = useState<null | {
    phase: string;
    percent: number;
    detail: string;
    latestVersion?: string;
    currentVersion?: string;
    notes?: string;
    installMode?: "silent" | "wizard" | "patch" | "nsis";
    preservesUserData: true;
  }>(null);
  const questionRef = useRef("");
  const [composerImages, setComposerImages] = useState<
    Array<{ name: string; path: string; url: string }>
  >([]);
  const [queuedComposerDrafts, setQueuedComposerDraftsState] = useState<QueuedComposerDraft[]>([]);
  const queuedComposerDraftsRef = useRef<QueuedComposerDraft[]>([]);
  const setComposerQueue = (next: QueuedComposerDraft[]) => {
    queuedComposerDraftsRef.current = next;
    setQueuedComposerDraftsState(next);
  };
  useEffect(() => {
    questionRef.current = question;
  }, [question]);
  const [chatStatus, setChatStatus] = useState("登录后可直接提问；API Key 仅作为开发者兼容入口。");
  const [errorMessage, setErrorMessage] = useState("");
  const [generationFailure, setGenerationFailure] = useState<null | { threadId: string; message: string }>(null);
  const [isAskingModel, setIsAskingModel] = useState(false);
  const [askingThreadId, setAskingThreadId] = useState("");
  const activeModelRequestIdRef = useRef("");
  const activeThreadRequestsRef = useRef<Map<string, string>>(new Map());
  const awaitingApprovalRequestIdsRef = useRef<Set<string>>(new Set());
  const userCancelledRequestIdsRef = useRef<Set<string>>(new Set());
  const streamLengthsByRequestRef = useRef<Map<string, number>>(new Map());
  const [activeThreadRequestVersion, setActiveThreadRequestVersion] = useState(0);
  const [liveModelContent, setLiveModelContent] = useState<Record<string, string>>({});
  const liveModelContentRef = useRef<Record<string, string>>({});
  useEffect(() => {
    liveModelContentRef.current = liveModelContent;
  }, [liveModelContent]);
  const [liveReasoningSummaries, setLiveReasoningSummaries] = useState<Record<string, string>>({});
  // Start in the least-interactive safe mode.  Previously this started as
  // `full` and was corrected by an effect after the first render, so a fast
  // first submission could unexpectedly require extra approvals.
  const [composerPermission, setComposerPermission] = useState<"full" | "approval" | "agent">("agent");
  const [composerWorkspaceContext, setComposerWorkspaceContext] = useState(true);
  const [selectedWorkspaceId, setSelectedWorkspaceIdState] = useState("");
  const [selectedThreadId, setSelectedThreadIdState] = useState("");
  const setSelectedWorkspaceId = (value: SetStateAction<string>) => {
    const next = typeof value === "function" ? value(selectedWorkspaceIdRef.current) : value;
    selectedWorkspaceIdRef.current = next;
    setSelectedWorkspaceIdState(next);
  };
  const setSelectedThreadId = (value: SetStateAction<string>) => {
    const previous = selectedThreadIdRef.current;
    const next = typeof value === "function" ? value(previous) : value;
    // Same-id selection must be a no-op. Re-activating the current thread updates
    // snapshot → re-render → BRAIN conversation sync effects call setSelectedThreadId
    // again (unstable setter identity), which caused chat thrash + Windows busy cursor.
    if (previous === next) {
      return;
    }
    selectedThreadIdRef.current = next;
    setSelectedThreadIdState(next);
    // 切换线程时立刻从缓存恢复消息，避免在 activateWorkspaceThread 返回前仍显示上一个线程的内容（串线程展示）。
    if (next) {
      const cached = threadMessagesRef.current.get(next);
      if (cached?.length) {
        chatMessagesRef.current = cached;
        setChatMessagesState(cached);
      } else if (previous !== next) {
        chatMessagesRef.current = [];
        setChatMessagesState([]);
      }
    }
  };

  const hydrateWorkspaceThread = (
    workspaceId: string,
    threadId: string,
    options?: { display?: boolean }
  ) => {
    if (!api || !workspaceId || !threadId) return;
    void api.activateWorkspaceThread({ workspaceId, threadId }).then((nextSnapshot) => {
      if (selectedThreadIdRef.current !== threadId) return;
      const restoredMessages = snapshotToDisplayMessages(nextSnapshot);
      const current = threadMessagesRef.current.get(threadId) ?? chatMessagesRef.current;
      const reconciled = reconcileThreadDisplayMessages(current, restoredMessages);
      updateThreadMessages(threadId, () => reconciled, { display: options?.display ?? true });
      setSnapshot(nextSnapshot);
    }).catch(() => undefined);
  };

  const selectWorkspaceThread = (
    workspaceId: string,
    threadId: string,
    options?: { force?: boolean }
  ) => {
    const normalizedWorkspaceId = String(workspaceId || "").trim();
    const normalizedThreadId = String(threadId || "").trim();
    if (!normalizedThreadId) return;
    if (normalizedWorkspaceId) {
      selectedWorkspaceIdRef.current = normalizedWorkspaceId;
      setSelectedWorkspaceIdState(normalizedWorkspaceId);
    }
    const switching = selectedThreadIdRef.current !== normalizedThreadId;
    if (switching) {
      setSelectedThreadId(normalizedThreadId);
    } else if (!options?.force) {
      return;
    }
    hydrateWorkspaceThread(normalizedWorkspaceId || selectedWorkspaceIdRef.current, normalizedThreadId, {
      display: true
    });
  };
  useEffect(() => {
    if (desktopPreferences.permissions?.fullAccess) {
      setComposerPermission("full");
    } else {
      // The product exposes only two user-facing levels. Treat the removed
      // legacy "approval" preference as agent-managed approval on load.
      setComposerPermission("agent");
    }
  }, [desktopPreferences.permissions?.fullAccess]);
  selectedWorkspaceIdRef.current = selectedWorkspaceId;
  selectedThreadIdRef.current = selectedThreadId;
  chatMessagesRef.current = chatMessages;

  const setChatMessages = (updater: ModelChatMessage[] | ((current: ModelChatMessage[]) => ModelChatMessage[])) => {
    setChatMessagesState((current) => {
      const next = typeof updater === "function" ? updater(current) : updater;
      const threadId = selectedThreadIdRef.current;
      if (threadId) threadMessagesRef.current.set(threadId, next);
      chatMessagesRef.current = next;
      return next;
    });
  };

  const updateThreadMessages = (
    threadId: string,
    updater: ModelChatMessage[] | ((current: ModelChatMessage[]) => ModelChatMessage[]),
    options?: { display?: boolean }
  ) => {
    const current = threadMessagesRef.current.get(threadId) ??
      (selectedThreadIdRef.current === threadId ? chatMessagesRef.current : []);
    const next = typeof updater === "function" ? updater(current) : updater;
    threadMessagesRef.current.set(threadId, next);
    if (options?.display || selectedThreadIdRef.current === threadId) {
      chatMessagesRef.current = next;
      setChatMessagesState(next);
    }
    return next;
  };
  const [expandedWorkspaceIds, setExpandedWorkspaceIds] = useState<Set<string>>(() => new Set());
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(() => new Set());
  const [activeTreePath, setActiveTreePath] = useState("apps/desktop/src/renderer/ui.tsx");
  const [searchFilePreview, setSearchFilePreview] = useState<any>(null);
  const [newWorkspaceName, setNewWorkspaceName] = useState("");
  const [newWorkspacePath, setNewWorkspacePath] = useState("");
  const [newThreadTitle, setNewThreadTitle] = useState("");
  const [newThreadSummary, setNewThreadSummary] = useState("");
  const [isComposingNewThread, setIsComposingNewThread] = useState(false);
  const [newThreadScope, setNewThreadScope] = useState<"project" | "chat">("chat");
  const [chatUsesProject, setChatUsesProject] = useState(false);
  const [forkThreadTitle, setForkThreadTitle] = useState("");
  const [editingThreadTitle, setEditingThreadTitle] = useState("");
  const [editingThreadSummary, setEditingThreadSummary] = useState("");
  const [showRenameThreadDialog, setShowRenameThreadDialog] = useState(false);
  const [activeFeature, setActiveFeature] = useState<FeatureTab>("new-chat");
  const [featureConfig, setFeatureConfig] = useState<FeatureConfigPayload>(initialFeatureConfig);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResultSpec[]>([]);
  const [showSearchDialog, setShowSearchDialog] = useState(false);
  const [editingFeatureId, setEditingFeatureId] = useState("");
  const [skillDraft, setSkillDraft] = useState<ManagedFeatureDraft>({ ...initialDraft, status: "enabled" });
  const [pluginDraft, setPluginDraft] = useState<ManagedFeatureDraft>({ ...initialDraft, status: "connected" });
  const [automationDraft, setAutomationDraft] = useState<ManagedFeatureDraft>({
    ...initialDraft,
    status: "idle"
  });
  const [reviewDrawerOpen, setReviewDrawerOpen] = useState(false);
  const [previewMode, setPreviewMode] = useState<PreviewMode>("empty");
  const [terminalSession, setTerminalSession] = useState<any>(null);
  const [sideBrowserUrl, setSideBrowserUrl] = useState(desktopPreferences.browser.previewUrl || "");
  const [sideBrowserError, setSideBrowserError] = useState("");
  const [sideFileFilter, setSideFileFilter] = useState("");
  const [previewPlacement, setPreviewPlacement] = useState<PreviewPlacement>("hidden");
  const [reviewOptionsOpen, setReviewOptionsOpen] = useState(false);
  const [reviewDiffCollapsed, setReviewDiffCollapsed] = useState(false);
  const [reviewSideBySide, setReviewSideBySide] = useState(false);
  const [reviewHiddenFiles, setReviewHiddenFiles] = useState<Set<string>>(() => new Set());
  const [reviewChanges, setReviewChanges] = useState<ReviewChangeFile[]>([]);
  const [reviewTotals, setReviewTotals] = useState({ additions: 0, deletions: 0 });
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const [selectedReviewFile, setSelectedReviewFile] = useState("");
  const [reviewReloadToken, setReviewReloadToken] = useState(0);
  const [reviewFileFilter, setReviewFileFilter] = useState("");
  const [reviewCollapsedTreePaths, setReviewCollapsedTreePaths] = useState<Set<string>>(() => new Set());
  const [projectsCollapsed, setProjectsCollapsed] = useState(false);
  const [showAddWorkspacePanel, setShowAddWorkspacePanel] = useState(false);
  const [sortProjectsAscending, setSortProjectsAscending] = useState(false);
  const [expandedThreadListWorkspaceIds, setExpandedThreadListWorkspaceIds] = useState<Set<string>>(() => new Set());
  const [threadContextMenu, setThreadContextMenu] = useState<ThreadContextMenuState | null>(null);
  const readPersistedIdSet = (key: string) => {
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || "[]");
      return new Set<string>(Array.isArray(parsed) ? parsed.filter((item) => typeof item === "string") : []);
    } catch {
      return new Set<string>();
    }
  };
  const [pinnedThreadIds, setPinnedThreadIds] = useState<Set<string>>(() => readPersistedIdSet("newbrain.pinnedThreadIds.v1"));
  const [unreadThreadIds, setUnreadThreadIds] = useState<Set<string>>(() => readPersistedIdSet("newbrain.unreadThreadIds.v1"));
  const [archivedThreadIds, setArchivedThreadIds] = useState<Set<string>>(() => readPersistedIdSet("newbrain.archivedThreadIds.v1"));
  useEffect(() => {
    try {
      localStorage.setItem("newbrain.pinnedThreadIds.v1", JSON.stringify([...pinnedThreadIds]));
      localStorage.setItem("newbrain.unreadThreadIds.v1", JSON.stringify([...unreadThreadIds]));
      localStorage.setItem("newbrain.archivedThreadIds.v1", JSON.stringify([...archivedThreadIds]));
    } catch {
      // localStorage 不可用时忽略，仅影响状态持久化
    }
  }, [pinnedThreadIds, unreadThreadIds, archivedThreadIds]);
  useEffect(() => {
    try {
      if (selectedWorkspaceId) localStorage.setItem("newbrain.lastSelectedWorkspaceId.v1", selectedWorkspaceId);
      if (selectedThreadId) localStorage.setItem("newbrain.lastSelectedThreadId.v1", selectedThreadId);
    } catch {
      // 忽略持久化失败
    }
  }, [selectedWorkspaceId, selectedThreadId]);
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const [showOpenLocationMenu, setShowOpenLocationMenu] = useState(false);
  const [showWorkspaceStatusMenu, setShowWorkspaceStatusMenu] = useState(false);
  const [workspaceHeaderStatus, setWorkspaceHeaderStatus] = useState({
    branch: "",
    changes: 0,
    additions: 0,
    deletions: 0,
    githubCliAvailable: false
  });
  const [workspaceStatusSubmenu, setWorkspaceStatusSubmenu] = useState<"local" | "branch" | null>(null);
  const [workspaceBranches, setWorkspaceBranches] = useState<{ current: string; branches: string[]; changedFiles: number }>({ current: "", branches: [], changedFiles: 0 });
  const [branchSearch, setBranchSearch] = useState("");
  const [branchCreateName, setBranchCreateName] = useState("codex/new-branch");
  const [workspaceUsageRemaining, setWorkspaceUsageRemaining] = useState<number | null>(null);
  const [assistantActivities, setAssistantActivities] = useState<
    Array<{ type: "patch" | "run" | "complete"; title: string; detail: string; contentOffset?: number }>
  >([]);
  const streamingAssistantRef = useRef<{ id: string; contentLength: number }>({ id: "", contentLength: 0 });
  const [assistantStartedAt, setAssistantStartedAt] = useState<number | null>(null);
  const [lastAssistantElapsedSeconds, setLastAssistantElapsedSeconds] = useState<number | null>(null);
  const [activeSettingsSection, setActiveSettingsSection] = useState<SettingsSection>("account");
  const [mcpServers, setMcpServers] = useState<McpServerState[]>([]);
  const [mcpDraft, setMcpDraft] = useState<McpServerState>(initialMcpServer);
  const [editingMcpId, setEditingMcpId] = useState("");
  const [mcpHealth, setMcpHealth] = useState<Record<string, McpServerHealthState>>({});
  const [testingMcpId, setTestingMcpId] = useState("");
  const [mcpLogs, setMcpLogs] = useState<Record<string, string[]>>({});
  const [expandedMcpLogId, setExpandedMcpLogId] = useState("");
  const [mcpInspection, setMcpInspection] = useState<Record<string, McpServerInspectionState>>({});
  const [mcpDiscoveredTools, setMcpDiscoveredTools] = useState<McpDiscoveredToolState[]>([]);
  const [systemTools, setSystemTools] = useState<SystemToolState[]>([]);
  const [showMcpToolPicker, setShowMcpToolPicker] = useState(false);
  const [selectedComposerTools, setSelectedComposerTools] = useState<ComposerToolChip[]>([]);
  const [selectedComposerSkill, setSelectedComposerSkill] = useState<SkillSpec | null>(null);
  const [composerSkillContext, setComposerSkillContextState] = useState("");
  // Same-turn creator entries set this before the new-chat reset effect runs.
  // Null means the upcoming reset should blank leftover context.
  const pendingComposerSkillContextRef = useRef<string | null>(null);
  const setComposerSkillContext = useCallback((value: string) => {
    pendingComposerSkillContextRef.current = value;
    setComposerSkillContextState(value);
  }, []);
  const [threadComposerSkills, setThreadComposerSkills] = useState<Record<string, ThreadComposerSkill>>(() => readThreadComposerSkills());
  const [composerModes, setComposerModes] = useState<Array<"goal" | "plan">>([]);
  const [authStatus, setAuthStatus] = useState<DesktopAuthStatusState>(initialDesktopAuthStatus);
  const [accountProfile, setAccountProfile] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(localStorage.getItem("newbrain.accountProfile.v1") || "{}");
    } catch {
      return {};
    }
  });
  const [petIdentityPins, setPetIdentityPins] = useState<Array<{
    kind?: string;
    id?: string;
    label?: string;
    name?: string;
    title?: string;
    iconUrl?: string;
  }>>([]);
  const [loginForm, setLoginForm] = useState<LoginFormState>(initialLoginForm);
  const [isSubmittingLogin, setIsSubmittingLogin] = useState(false);
  const [isSendingLoginCode, setIsSendingLoginCode] = useState(false);
  const [loginCodeCooldownByChannel, setLoginCodeCooldownByChannel] = useState(initialLoginCodeCooldownByChannel);
  const loginCodeChannel = loginForm.channel === "phone" ? "phone" : "email";
  const loginCodeCooldownSeconds = loginCodeCooldownForChannel(loginCodeCooldownByChannel, loginCodeChannel);
  const [agreementDialog, setAgreementDialog] = useState<null | "tos" | "policy">(null);
  const [desktopBootstrapStatus, setDesktopBootstrapStatus] = useState<DesktopBootstrapStatusState>({
    overall: {
      status: "pending",
      totalTasks: 1,
      completedTasks: 0,
      progressPercent: 0
    },
    tasks: [],
    conda: { status: "pending" }
  });
  const [isRetryingCondaBootstrap, setIsRetryingCondaBootstrap] = useState(false);

  const api = window.newbrain;

  useEffect(() => {
    const openSettings = (event: Event) => {
      const section = (event as CustomEvent<{ section?: SettingsSection }>).detail?.section;
      setActiveSettingsSection(section || "account");
      setActiveFeature("settings");
    };
    window.addEventListener("newbrain:open-settings", openSettings);
    return () => window.removeEventListener("newbrain:open-settings", openSettings);
  }, []);

  useEffect(() => {
    if (!api) return;
    return api.onMobileAction((action) => {
      if (action.action === "new-chat") {
        setActiveFeature("new-chat");
        setNewThreadScope("chat");
        setChatUsesProject(false);
        setIsComposingNewThread(true);
        setQuestion("");
        setPreviewPlacement("hidden");
        return;
      }
      if (action.workspaceId) setSelectedWorkspaceId(action.workspaceId);
      if (action.action === "select-thread" && action.threadId) {
        setSelectedThreadId(action.threadId);
        setIsComposingNewThread(false);
        setActiveFeature("new-chat");
      } else if (action.action === "select-project") {
        setIsComposingNewThread(false);
        setActiveFeature("new-chat");
      }
    });
  }, [api]);

  useEffect(() => {
    if (!api) return;
    return api.onSnapshotUpdate((nextSnapshot) => {
      setSnapshot(nextSnapshot);
      void api.listWorkspaces().then((items) => setWorkspaceCatalog(normalizeWorkspaceCatalog(items))).catch(() => undefined);
    });
  }, [api]);

  useEffect(() => {
    if (!showOpenLocationMenu && !showWorkspaceStatusMenu) return;
    const closePreviewMenus = (event: PointerEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent && event.key !== "Escape") return;
      if (
        event instanceof PointerEvent &&
        event.target instanceof Element &&
        event.target.closest(".preview-action-popover-wrap")
      ) {
        return;
      }
      setShowOpenLocationMenu(false);
      setShowWorkspaceStatusMenu(false);
      setWorkspaceStatusSubmenu(null);
    };
    document.addEventListener("pointerdown", closePreviewMenus, true);
    document.addEventListener("keydown", closePreviewMenus);
    return () => {
      document.removeEventListener("pointerdown", closePreviewMenus, true);
      document.removeEventListener("keydown", closePreviewMenus);
    };
  }, [showOpenLocationMenu, showWorkspaceStatusMenu]);

  // Guard against corrupted catalog shapes (e.g. accidental { workspaces: [] } writes).
  const safeWorkspaceCatalog = useMemo(() => normalizeWorkspaceCatalog(workspaceCatalog), [workspaceCatalog]);
  useEffect(() => {
    if (!Array.isArray(workspaceCatalog)) {
      setWorkspaceCatalog([]);
    }
  }, [workspaceCatalog]);
  const selectedWorkspace =
    safeWorkspaceCatalog.find((workspace) => workspace.id === selectedWorkspaceId) ?? safeWorkspaceCatalog[0];
  const isComposingStandaloneChat = isComposingNewThread && newThreadScope === "chat";
  const selectedThread = isComposingStandaloneChat
    ? undefined
    : resolveUserVisibleThreadSelection(selectedWorkspace?.threads ?? [], selectedThreadId);
  const selectionRepairKeyRef = useRef("");

  useEffect(() => {
    if (!safeWorkspaceCatalog.length) return;
    const workspace =
      safeWorkspaceCatalog.find((item) => item.id === selectedWorkspaceId) ??
      safeWorkspaceCatalog[0];
    if (!workspace) return;
    const repairKey = `${workspace.id}:${selectedWorkspaceId}:${selectedThreadId}:${isComposingNewThread ? "compose" : "view"}`;
    if (selectionRepairKeyRef.current === repairKey) return;
    selectionRepairKeyRef.current = repairKey;

    if (workspace.id !== selectedWorkspaceId) {
      setSelectedWorkspaceId(workspace.id);
    }
    const visible = userVisibleThreads(workspace.threads);
    const resolved = resolveUserVisibleThreadSelection(workspace.threads, selectedThreadId);
    if (shouldRepairSelectedThread({
      isComposingNewThread,
      visibleThreadCount: visible.length,
      selectedThreadId,
      resolvedThreadId: resolved?.id || ""
    })) {
      setSelectedThreadId(resolved!.id);
    }
  }, [isComposingNewThread, selectedThreadId, selectedWorkspaceId, safeWorkspaceCatalog]);

  const refreshWorkspaceHeaderStatus = async () => {
    if (!api || !selectedWorkspace?.id) return;
    try {
      setWorkspaceHeaderStatus(await api.getWorkspaceHeaderStatus(selectedWorkspace.id));
    } catch {
      // Keep the last successful status while the workspace is unavailable.
    }
  };
  const openWorkspaceStatusSubmenu = async (menu: "local" | "branch") => {
    setWorkspaceStatusSubmenu(menu);
    if (!api || !selectedWorkspace?.id) return;
    if (menu === "branch") {
      try { setWorkspaceBranches(await api.getWorkspaceBranches(selectedWorkspace.id)); } catch (error) { setErrorMessage(error instanceof Error ? error.message : String(error)); }
    } else {
      try {
        const billing: any = await api.getBillingSubscription();
        const subscriptions = Array.isArray(billing?.subscriptions) ? billing.subscriptions : [];
        const ratios = subscriptions
          .flatMap((item: any) => [[Number(item.daily_used || 0), Number(item.daily_quota || 0)], [Number(item.monthly_used || 0), Number(item.monthly_quota || 0)]])
          .filter((pair: number[]) => {
            if (!Number.isFinite(pair[0]) || !Number.isFinite(pair[1]) || pair[1] <= 0) return false;
            const ratio = pair[0] / pair[1];
            return ratio >= 0 && ratio <= 2;
          })
          .map((pair: number[]) => Math.max(0, 100 - pair[0] / pair[1] * 100));
        setWorkspaceUsageRemaining(ratios.length ? Math.round(Math.min(...ratios)) : null);
      } catch { setWorkspaceUsageRemaining(null); }
    }
  };
  useEffect(() => {
    if (!api || !selectedWorkspace?.id) return;
    let canceled = false;
    setWorkspaceHeaderStatus((current) => ({ ...current, branch: "" }));
    api.getWorkspaceHeaderStatus(selectedWorkspace.id)
      .then((status) => {
        if (!canceled) setWorkspaceHeaderStatus(status);
      })
      .catch(() => undefined);
    return () => {
      canceled = true;
    };
  }, [api, selectedWorkspace?.id]);
  useEffect(() => {
    if (!showWorkspaceStatusMenu || !api || !selectedWorkspace?.id) return;
    const timer = window.setInterval(() => {
      void api.getWorkspaceHeaderStatus(selectedWorkspace.id).then(setWorkspaceHeaderStatus).catch(() => undefined);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [api, selectedWorkspace?.id, showWorkspaceStatusMenu]);
  useEffect(() => {
    if (!api || previewMode !== "terminal") return;
    let disposed = false;
    void api.getTerminalSession().then((session: any) => { if (!disposed) setTerminalSession(session); });
    const unsubscribe = api.onTerminalUpdate((session: any) => { if (!disposed) setTerminalSession(session); });
    return () => { disposed = true; unsubscribe?.(); };
  }, [api, previewMode, selectedWorkspace?.id]);

  useEffect(() => {
    if (!api || previewMode !== "review" || !selectedWorkspace?.id) return;
    let disposed = false;
    setReviewLoading(true);
    setReviewError("");
    api.getReviewChanges({ workspaceId: selectedWorkspace.id, threadId: selectedThread?.id })
      .then((result) => {
        if (disposed) return;
        setReviewChanges(result.files);
        setReviewTotals({ additions: result.additions, deletions: result.deletions });
        setSelectedReviewFile((current) =>
          result.files.some((file) => file.filePath === current)
            ? current
            : result.files[0]?.filePath ?? ""
        );
      })
      .catch((error) => {
        if (disposed) return;
        setReviewChanges([]);
        setReviewTotals({ additions: 0, deletions: 0 });
        setReviewError(error instanceof Error ? error.message : String(error));
      })
      .finally(() => {
        if (!disposed) setReviewLoading(false);
      });
    return () => {
      disposed = true;
    };
  }, [api, previewMode, selectedWorkspace?.id, selectedThread?.id, snapshot.timeline, snapshot.runs, reviewReloadToken]);
  const treeNodes = useMemo(() => buildWorkspaceTree(snapshot.workspace), [snapshot.workspace]);
  const filteredTreeNodes = useMemo(() => {
    const query = sideFileFilter.trim().toLowerCase();
    if (!query) return treeNodes;
    const filterNodes = (nodes: TreeNode[]): TreeNode[] =>
      nodes
        .map((node) => {
          const children = filterNodes(node.children);
          const matches = node.name.toLowerCase().includes(query) || node.path.toLowerCase().includes(query);
          return matches || children.length ? { ...node, children } : null;
        })
        .filter((node): node is TreeNode => Boolean(node));
    return filterNodes(treeNodes);
  }, [sideFileFilter, treeNodes]);
  const timelineItems = snapshot.timeline ?? [];

  useEffect(() => {
    return api?.onAssistantActivity((activity) => {
      const activityEvent = activity as typeof activity & { requestId?: string };
      const requestId = activityEvent.requestId || streamingAssistantRef.current.id || "";
      const threadId = requestId
        ? requestThreadIdsRef.current.get(requestId)
        : selectedThreadIdRef.current;
      if (!threadId) return;
      const activityBucketId = requestId || `thread:${threadId}`;
      const contentLength = requestId
        ? streamLengthsByRequestRef.current.get(requestId) ?? 0
        : streamingAssistantRef.current.contentLength;
      const activityWithOffset = { ...activity, contentOffset: contentLength, ...(requestId ? { requestId } : {}) };
      const currentItems = requestActivitiesRef.current.get(activityBucketId) ?? [];
      const nextItems = mergeAssistantActivityItems(currentItems, activityWithOffset);
      // Always retain the event on its request bucket (Codex turn/item scope).
      requestActivitiesRef.current.set(activityBucketId, nextItems);
      const activeRequestId = activeThreadRequestsRef.current.get(threadId);
      const isLiveForSelection = selectedThreadIdRef.current === threadId
        && (!activeRequestId || !requestId || activeRequestId === requestId);
      if (isLiveForSelection) setAssistantActivities(nextItems);
      if (activity.type === "complete") setIsAskingModel(activeThreadRequestsRef.current.size > 0);
      // Mid-loop approvals arrive as activities while chatWithModel is still open.
      // Refresh snapshot/catalog so the current thread shows actionable approve/reject controls.
      if (
        (activity.title === "等待批准" || activity.status === "approval")
        && selectedThreadIdRef.current === threadId
        && api
      ) {
        void Promise.all([
          api.getSnapshot().then((nextSnapshot) => setSnapshot(nextSnapshot)),
          api.listWorkspaces().then((items) => setWorkspaceCatalog(normalizeWorkspaceCatalog(items)))
        ]).catch(() => undefined);
      }
    });
  }, [api]);

  useEffect(() => api?.onModelStreamDelta?.(({ requestId, delta, reset }) => {
    if (!requestThreadIdsRef.current.has(requestId)) return;
    setLiveModelContent((current) => {
      const next = {
        ...current,
        [requestId]: reset ? "" : `${current[requestId] ?? ""}${delta}`
      };
      liveModelContentRef.current = next;
      return next;
    });
    const threadId = requestThreadIdsRef.current.get(requestId);
    if (reset) {
      if (streamingAssistantRef.current.id === requestId) streamingAssistantRef.current.contentLength = 0;
      streamLengthsByRequestRef.current.set(requestId, 0);
      if (threadId) {
        updateThreadMessages(threadId, (current) => current.map((message) =>
          message.id === requestId ? { ...message, content: "" } : message
        ));
      }
      return;
    }
    if (streamingAssistantRef.current.id === requestId) {
      streamingAssistantRef.current.contentLength += delta.length;
    }
    streamLengthsByRequestRef.current.set(requestId, (streamLengthsByRequestRef.current.get(requestId) ?? 0) + delta.length);
    if (threadId) {
      updateThreadMessages(threadId, (current) => current.map((message) =>
        message.id === requestId ? { ...message, content: `${message.content}${delta}` } : message
      ));
    }
  }), [api]);

  useEffect(() => api?.onModelReasoningDelta?.(({ requestId, delta, reset }) => {
    setLiveReasoningSummaries((current) => {
      if (reset) return { ...current, [requestId]: "" };
      const previous = current[requestId] ?? "";
      if (!delta) return current;
      // Avoid dropping short process milestones that are prefixes of later text.
      if (delta.trim() && previous.trimEnd().endsWith(delta.trim()) && delta.trim().length >= 24) {
        return current;
      }
      return { ...current, [requestId]: `${previous}${delta}` };
    });
    const threadId = requestThreadIdsRef.current.get(requestId) ??
      [...activeThreadRequestsRef.current.entries()].find(([, activeRequestId]) => activeRequestId === requestId)?.[0] ??
      (streamingAssistantRef.current.id === requestId ? selectedThreadIdRef.current : "");
    if (!threadId) return;
    updateThreadMessages(threadId, (current) => current.map((message) =>
      message.id === requestId
        ? { ...message, reasoningSummary: reset
          ? ""
          : `${message.reasoningSummary ?? ""}${delta}` }
        : message
    ));
  }), [api]);

  useEffect(() => {
    if (selectedThread?.id && isAskingModel) {
      const activeRequestId = activeThreadRequestsRef.current.get(selectedThread.id);
      setAssistantActivities(
        activeRequestId ? (requestActivitiesRef.current.get(activeRequestId) ?? []) : []
      );
      return;
    }
    setAssistantActivities([]);
    setAssistantStartedAt(null);
    setLastAssistantElapsedSeconds(null);
  }, [isAskingModel, selectedThread?.id, activeThreadRequestVersion]);

  useEffect(() => {
    if (!api) return;
    let disposed = false;
    const refreshAutomationStatus = async () => {
      try {
        const nextConfig = await api.getFeatureConfig();
        if (!disposed) {
          setFeatureConfig((current) =>
            JSON.stringify(current.automations) === JSON.stringify(nextConfig.automations)
              ? current
              : nextConfig
          );
        }
      } catch {
        // The previous state remains authoritative while the local service is unavailable.
      }
    };
    void refreshAutomationStatus();
    const timer = window.setInterval(() => void refreshAutomationStatus(), 1000);
    return () => {
      disposed = true;
      window.clearInterval(timer);
    };
  }, [api]);
  const activeFeatureItem =
    activeFeature === "settings"
      ? settingsFeatureItem
      : featureItems.find((item) => item.id === activeFeature) ?? featureItems[0];
  const visibleWorkspaceCatalog = useMemo(() => {
    const projectCatalog = projectWorkspaces(safeWorkspaceCatalog);
    if (!sortProjectsAscending) {
      return projectCatalog;
    }

    return [...projectCatalog].sort((left, right) => left.name.localeCompare(right.name));
  }, [sortProjectsAscending, safeWorkspaceCatalog]);
  const latestAssistantMessage =
    [...chatMessages].reverse().find((message) => message.role === "assistant")?.content ??
    selectedThread?.summary ??
    "这里会显示 NewBrain 对当前任务的处理结果、建议、变更摘要和模型回复。";
  const condaBootstrapSummary =
    desktopBootstrapStatus.conda.status === "ready"
      ? `已就绪${desktopBootstrapStatus.conda.source ? ` · ${desktopBootstrapStatus.conda.source === "system" ? "复用系统 conda" : "托管 conda"}` : ""}`
      : desktopBootstrapStatus.conda.status === "manual_required"
        ? "需要手动安装 conda"
        : "等待初始化";
  const isAuthenticated = authStatus.authenticated;
  useEffect(() => {
    if (!api?.onAppUpdateProgress) return;
    return api.onAppUpdateProgress((progress) => {
      setAppUpdateProgress(
        progress.phase === "error"
          ? buildAppUpdateErrorProgress({
            detail: progress.detail,
            latestVersion: progress.latestVersion,
            currentVersion: progress.currentVersion,
            notes: progress.notes,
            preservesUserData: progress.preservesUserData
          })
          : progress
      );
      setAppUpdateDiscoverOpen(false);
      if (progress.phase === "ready" || progress.phase === "done" || progress.phase === "error") {
        setAppUpdateBusy(false);
      }
      if (progress.phase === "ready" || progress.phase === "done" || progress.phase === "error") {
        void api.getAppUpdateStatus?.().then((status) => setAppUpdateStatus(status)).catch(() => undefined);
      }
    });
  }, [api]);
  useEffect(() => {
    if (!api?.getAppliedAppUpdate) {
      setAppUpdateAppliedHydrated(true);
      return;
    }
    void api.getAppliedAppUpdate().then((applied) => {
      if (applied) setAppUpdateApplied(applied);
    }).catch(() => undefined).finally(() => setAppUpdateAppliedHydrated(true));
  }, [api]);
  useEffect(() => {
    if (!shouldAutoOpenAppUpdateDiscover({
      available: Boolean(appUpdateStatus?.available),
      latestVersion: appUpdateStatus?.latestVersion,
      currentVersion: appUpdateStatus?.currentVersion,
      skippedVersion: appUpdateStatus?.skippedVersion,
      suppressedVersion: appUpdateSuppressedVersion,
      appliedVisible: Boolean(appUpdateApplied)
    })) {
      return;
    }
    // Staged package was cleared (mismatch / failed apply) while the UI still
    // showed "ready" — drop the stale ready card so the user can download again.
    if (
      appUpdateProgress?.phase === "ready"
      && !appUpdateStatus?.staged
      && appUpdateProgress.latestVersion
      && isSameAppUpdateVersion(appUpdateProgress.latestVersion, appUpdateStatus?.latestVersion)
    ) {
      setAppUpdateProgress(null);
      setAppUpdateDiscoverOpen(true);
      return;
    }
    if (appUpdateProgress || appUpdateDiscoverOpen) return;
    if (appUpdateStatus?.staged) {
      setAppUpdateProgress({
        phase: "ready",
        percent: 100,
        detail: appUpdateStatus.detail,
        latestVersion: appUpdateStatus.latestVersion,
        currentVersion: appUpdateStatus.currentVersion,
        notes: appUpdateStatus.notes,
        preservesUserData: true
      });
      return;
    }
    setAppUpdateDiscoverOpen(true);
  }, [
    appUpdateStatus?.available,
    appUpdateStatus?.latestVersion,
    appUpdateStatus?.staged,
    appUpdateStatus?.skippedVersion,
    appUpdateStatus?.detail,
    appUpdateStatus?.currentVersion,
    appUpdateStatus?.notes,
    appUpdateSuppressedVersion,
    appUpdateProgress?.phase,
    appUpdateProgress?.latestVersion,
    appUpdateDiscoverOpen,
    appUpdateApplied
  ]);
  useEffect(() => {
    if (!api?.getAppUpdateStatus) return;
    let cancelled = false;
    const refresh = () => {
      if (!shouldRefreshAppUpdateOnWindowSignal({
        isAuthenticated,
        documentHidden: typeof document !== "undefined" && document.hidden
      })) {
        return;
      }
      void api.getAppUpdateStatus().then((status) => {
        if (!cancelled && status) setAppUpdateStatus(status);
      }).catch(() => undefined);
    };
    refresh();
    const timer = window.setInterval(refresh, APP_UPDATE_STATUS_POLL_MS);
    const onFocus = () => refresh();
    const onVisibility = () => refresh();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [api, isAuthenticated]);
  async function startDesktopAppUpdate() {
    if (!api?.startAppUpdate || appUpdateBusy) return;
    setAppUpdateBusy(true);
    setAppUpdateDiscoverOpen(false);
    setAppUpdateProgress({
      phase: "preparing",
      percent: 1,
      detail: "正在准备更新。聊天记录、项目与本地历史会保留。",
      latestVersion: appUpdateStatus?.latestVersion,
      currentVersion: appUpdateStatus?.currentVersion,
      notes: appUpdateStatus?.notes,
      preservesUserData: true
    });
    try {
      const result = await api.startAppUpdate();
      setChatStatus(result.detail || "");
      if (!result.ok) {
        setAppUpdateProgress(buildAppUpdateErrorProgress({
          detail: result.detail || "更新失败",
          latestVersion: appUpdateStatus?.latestVersion,
          currentVersion: appUpdateStatus?.currentVersion,
          notes: appUpdateStatus?.notes,
          preservesUserData: true
        }));
        setErrorMessage(result.detail || "更新失败");
      } else if (result.staged) {
        setAppUpdateProgress((current) => ({
          phase: "ready",
          percent: 100,
          detail: result.detail || `v${appUpdateStatus?.latestVersion || ""} 已就绪，重启后生效。`,
          latestVersion: current?.latestVersion || appUpdateStatus?.latestVersion,
          currentVersion: current?.currentVersion || appUpdateStatus?.currentVersion,
          notes: current?.notes || appUpdateStatus?.notes,
          preservesUserData: true
        }));
      }
      const status = await api.getAppUpdateStatus().catch(() => null);
      if (status) setAppUpdateStatus(status);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      setAppUpdateProgress(buildAppUpdateErrorProgress({
        detail,
        latestVersion: appUpdateStatus?.latestVersion,
        currentVersion: appUpdateStatus?.currentVersion,
        preservesUserData: true
      }));
      setErrorMessage(detail);
    } finally {
      setAppUpdateBusy(false);
    }
  }
  async function applyDesktopAppUpdate() {
    if (!api?.applyAppUpdate || appUpdateBusy) return;
    setAppUpdateBusy(true);
    try {
      const result = await api.applyAppUpdate();
      setChatStatus(result.detail || "");
      if (!result.ok) {
        setAppUpdateProgress(buildAppUpdateErrorProgress({
          detail: result.detail || "安装失败",
          latestVersion: appUpdateStatus?.latestVersion,
          currentVersion: appUpdateStatus?.currentVersion,
          notes: appUpdateStatus?.notes,
          preservesUserData: true
        }));
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      setAppUpdateProgress(buildAppUpdateErrorProgress({
        detail,
        latestVersion: appUpdateStatus?.latestVersion,
        currentVersion: appUpdateStatus?.currentVersion,
        notes: appUpdateStatus?.notes,
        preservesUserData: true
      }));
    } finally {
      setAppUpdateBusy(false);
    }
  }
  async function skipDesktopAppUpdate(versionHint?: string) {
    const version = String(
      versionHint
        || appUpdateStatus?.latestVersion
        || appUpdateProgress?.latestVersion
        || ""
    ).trim();
    // Close immediately and persist skip so polls cannot reopen this version.
    setAppUpdateSuppressedVersion(version || null);
    setAppUpdateDiscoverOpen(false);
    setAppUpdateProgress(null);
    if (version) {
      setAppUpdateStatus((current) => current ? {
        ...current,
        skippedVersion: version,
        available: current.mandatory ? current.available : false,
        detail: current.mandatory
          ? current.detail
          : `已跳过版本 ${version}。有更新版本时再提醒。`
      } : current);
    }
    if (api?.skipAppUpdateVersion) {
      await api.skipAppUpdateVersion(version || undefined).catch(() => undefined);
    }
    const status = await api?.getAppUpdateStatus?.().catch(() => null);
    if (status) setAppUpdateStatus(status);
  }
  function dismissAppUpdateProgress() {
    setAppUpdateProgress(null);
  }
  function dismissAppUpdateDiscover() {
    // 「取消 / 稍后」与跳过同语义：本版本不再自动弹，等更新的版本。
    void skipDesktopAppUpdate();
  }
  async function dismissAppliedAppUpdate() {
    setAppUpdateApplied(null);
    await api?.dismissAppliedAppUpdate?.().catch(() => undefined);
  }
  const isBootstrapBlocking = false;
  const activeThreadRequestIds = useMemo(
    () => Object.fromEntries(activeThreadRequestsRef.current.entries()),
    [activeThreadRequestVersion]
  );
  const isCurrentThreadAskingModel = isComposerThreadRunning({
    isComposingNewThread,
    selectedThreadId: selectedThread?.id,
    activeThreadRequestIds
  });
  const conversationTurns = useMemo<ConversationTurn[]>(() => {
    if (chatMessages.length === 0) {
      if (selectedThread?.id && !isComposingNewThread) {
        return [];
      }
      return [
        {
          id: "thread-summary",
          assistant: {
            id: "thread-summary-message",
            role: "assistant",
            content: latestAssistantMessage
          }
        }
      ];
    }

    const turns: ConversationTurn[] = [];
    const orderedMessages = keepNewInputBelowHistoricalOutput(chatMessages);

    for (const message of orderedMessages) {
      if (message.role === "user") {
        turns.push({ id: message.id, user: message });
        continue;
      }

      if (message.role === "tool") {
        const lastTurn = turns[turns.length - 1];
        if (lastTurn) {
          lastTurn.tools = [...(lastTurn.tools ?? []), message];
        } else {
          turns.push({ id: message.id, tools: [message] });
        }
        continue;
      }

      const lastTurn = turns[turns.length - 1];
      if (lastTurn && !lastTurn.assistant) {
        lastTurn.assistant = message;
      } else {
        turns.push({ id: message.id, assistant: message });
      }
    }

    if (isCurrentThreadAskingModel) {
      const pendingMessage: ModelChatMessage = {
        id: "assistant-pending",
        role: "assistant",
        content: "正在思考中..."
      };
      const lastTurn = turns[turns.length - 1];
      if (lastTurn && !lastTurn.assistant) {
        lastTurn.assistant = pendingMessage;
      }
    }

    return turns;
  }, [chatMessages, isComposingNewThread, isCurrentThreadAskingModel, latestAssistantMessage, selectedThread?.id]);
  const latestUserMessage =
    [...chatMessages].reverse().find((message) => message.role === "user")?.content ??
    "继续推进当前项目窗口的对话任务流。";
  const title = selectedThread?.title ?? snapshot.session?.title ?? "默认线程";
  const isSettingsFeature = activeFeature === "settings";
  const isFullPageFeature = ["extensions", "skills", "plugins", "experts", "automation", "mcp", "holon"].includes(activeFeature);
  const showsFeaturePanel =
    activeFeature !== "new-chat" &&
    activeFeature !== "settings" &&
    activeFeature !== "extensions" &&
    activeFeature !== "skills" &&
    activeFeature !== "plugins" &&
    activeFeature !== "experts" &&
    activeFeature !== "automation" &&
    activeFeature !== "mobile" &&
    activeFeature !== "mcp" &&
    activeFeature !== "holon";
  const isLocalPreviewUrl = (() => {
    try {
      const hostname = new URL(desktopPreferences.browser.previewUrl).hostname;
      return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
    } catch {
      return false;
    }
  })();
  const shouldAutoOpenPreview =
    desktopPreferences.browser.autoOpenPreview &&
    isLocalPreviewUrl &&
    !isFullPageFeature &&
    activeFeature !== "settings" &&
    activeFeature !== "new-chat";

  const projectResponseMessage = isAskingModel ? "正在思考中..." : latestAssistantMessage;
  const apiKeyConfigured = modelConfig.apiKeyConfigured === true || modelConfig.apiKey.trim().length > 0;
  const isUsingLoginSession = isAuthenticated && !apiKeyConfigured;
  const displayUserName = authStatus.user?.display_name || "未登录";
  const displayUserEmail = authStatus.user?.email || "尚未登录 OmniRoute 账号";
  const displayUserPlan = authStatus.user?.plan || "未激活";
  const displayUserNickname = accountProfile.nickname || authStatus.user?.nickname || "";
  // 资格证/学位徽章只展示已获得的，且只信 pet pins（不回退 auth 假徽章）
  const displayUserBadges = petIdentityPins
    .filter((pin) => pin?.id && (pin.kind === "plan" || pin.kind === "cert" || pin.kind === "degree"))
    .map((pin) => ({
      kind: pin.kind || "achieve",
      id: pin.id || "",
      label: pin.label || pin.name || pin.id || "",
      title: pin.title || pin.name || "",
      iconUrl: pin.iconUrl || ""
    }));
  const displayUserAvatar = preferIdentityAvatar(accountProfile.avatar, authStatus.user?.avatar);
  useEffect(() => {
    const remote = String(authStatus.user?.avatar || "");
    const local = String(accountProfile.avatar || "");
    if (!isCustomIdentityAvatar(remote) || isCustomIdentityAvatar(local)) return;
    const merged = { ...accountProfile, avatar: remote };
    try { localStorage.setItem("newbrain.accountProfile.v1", JSON.stringify(merged)); } catch { /* best effort */ }
    setAccountProfile(merged);
  }, [accountProfile, authStatus.user?.avatar]);

  useEffect(() => {
    if (!isAuthenticated || typeof api?.getPetIdentityPins !== "function") {
      setPetIdentityPins([]);
      return;
    }
    let cancelled = false;
    void api.getPetIdentityPins(displayUserPlan).then((result: { ok?: boolean; pins?: typeof petIdentityPins }) => {
      if (cancelled) return;
      if (result?.ok && Array.isArray(result.pins)) setPetIdentityPins(result.pins);
      else setPetIdentityPins([]);
    }).catch(() => {
      if (!cancelled) setPetIdentityPins([]);
    });
    return () => {
      cancelled = true;
    };
  }, [api, isAuthenticated, displayUserPlan]);

  const {
    writeClipboard,
    applyVisualPreferences,
    buildPersonalizedSystemPrompt,
    archivedThreads,
    toMcpServerState,
    parseMcpDraft,
    sortThreadsForMenu,
    forkCurrentAnswer,
    handleThreadMenuAction,
    syncSnapshot,
    resetFeatureDraft,
    loadFeatureDraft,
    runAction,
    refreshCatalog,
	    createWorkspace,
	    createBlankProject,
	    addExistingProject,
	    createThread,
    forkThread,
    renameThread,
    deleteThread,
    saveFeature,
    removeFeature,
    saveModelConfig,
    saveDesktopPreferences,
    handleRetryCondaBootstrap
  } = useDesktopCore({
    api, modelConfig, desktopPreferences, workspaceCatalog, archivedThreadIds, pinnedThreadIds,
    activeThreadRequestIds,
    selectedWorkspace, selectedThread, selectedWorkspaceId, selectedThreadId, threadContextMenu, showAccountMenu,
    bootstrapState, desktopBootstrapStatus, isBootstrapBlocking, searchQuery, loginCodeCooldownByChannel,
    activeSettingsSection, mcpServers, expandedMcpLogId, newWorkspaceName, newWorkspacePath,
    newThreadTitle, newThreadSummary, forkThreadTitle, editingThreadTitle, editingThreadSummary,
    skillDraft, pluginDraft, automationDraft, editingFeatureId, environmentEnvText, authStatus, loginForm,
    isSubmittingLogin, isSendingLoginCode, question, selectedComposerTools, chatMessages, isAskingModel,
    latestAssistantMessage, shouldAutoOpenPreview, setErrorMessage, setChatStatus, setWorkspaceCatalog, setSelectedWorkspaceId,
    setSelectedThreadId, setExpandedWorkspaceIds, setExpandedThreadListWorkspaceIds, setArchivedThreadIds, setUnreadThreadIds, setPinnedThreadIds,
    setThreadContextMenu, setSnapshot, setChatMessages, updateThreadMessages, setExpandedPaths, setEditingFeatureId, setSkillDraft,
    setPluginDraft, setAutomationDraft, setSearchResults, setBootstrapState, setModelConfig, setDesktopPreferences,
    setShellCommand, setEnvironmentEnvText, setFeatureConfig, setMcpServers, setMcpDiscoveredTools,
    setSystemTools, setAuthStatus, setDesktopBootstrapStatus, setLoginForm, setIsRetryingCondaBootstrap,
    setShowAccountMenu, setMcpHealth, setMcpLogs, setEditingThreadTitle, setEditingThreadSummary,
    setShowRenameThreadDialog,
    setForkThreadTitle, setNewWorkspaceName, setNewWorkspacePath, setNewThreadTitle, setNewThreadSummary, setIsComposingNewThread,
    setActiveFeature, setQuestion, setIsAskingModel, setLoginCodeCooldownByChannel, setIsSubmittingLogin,
    setIsSendingLoginCode, setActiveSettingsSection, setPreviewMode, setPreviewPlacement, initialDraft, initialMcpServer, initialDesktopAuthStatus,
    initialModelConfig, initialDesktopPreferences, initialFeatureConfig, emptySnapshot, withTimeout, optionalLoad,
    formatEnvText, parseEnvText, buildWorkspaceTree, collectDirectoryKeys, coerceValueBySchema, settingsFeatureItem
  });

  useEffect(() => {
    const handleAppCommand = (event: Event) => {
      const command = (event as CustomEvent<{ command?: string }>).detail?.command;
      if (!command) return;

      if (command === "new-chat" || command === "quick-chat") {
        setActiveFeature("new-chat");
        setIsComposingNewThread(true);
        setQuestion("");
        setPreviewPlacement("hidden");
        return;
      }
      if (command === "open-folder") {
        void addExistingProject();
        return;
      }
      if (command === "logout") {
        void api?.logoutAuth().then((status) => {
          setAuthStatus(status);
          setShowAccountMenu(false);
          setActiveFeature("new-chat");
        });
        return;
      }
      if (command === "toggle-bottom-panel" || command === "toggle-side-panel") {
        setPreviewPlacement((current) => current === "hidden" ? "side" : "hidden");
        return;
      }
      if (command === "toggle-file-tree") {
        setPreviewMode("files");
        setPreviewPlacement((current) => current === "hidden" ? "side" : "hidden");
        return;
      }
      if (command === "open-browser") {
        setPreviewMode("browser");
        setPreviewPlacement("side");
        return;
      }
      if (command === "find") {
        setShowSearchDialog(true);
        return;
      }
      if (command === "automations") {
        setActiveFeature("automation");
        return;
      }
      if (command === "skills") {
        setActiveFeature("skills");
        return;
      }
      if (command === "experts") {
        setActiveFeature("experts");
        return;
      }
      if (command === "mcp") {
        setActiveFeature("mcp");
      }
    };
    window.addEventListener("newbrain:app-command", handleAppCommand);
    return () => window.removeEventListener("newbrain:app-command", handleAppCommand);
  }, [addExistingProject, api]);

  useLayoutEffect(() => {
    if (!isComposingNewThread) return;
    const pendingWrite = pendingComposerSkillContextRef.current;
    setSelectedComposerSkill(null);
    setSelectedComposerTools([]);
    setComposerModes([]);
    setComposerSkillContextState(composerSkillContextAfterReset(pendingWrite));
  }, [isComposingNewThread]);

  useLayoutEffect(() => {
    if (isComposingNewThread) return;
    const nextContext = composerSkillContextAfterReset(pendingComposerSkillContextRef.current);
    if (!selectedThreadId) {
      setSelectedComposerSkill(null);
      setComposerSkillContextState(nextContext);
      return;
    }
    const bound = skillForThread(threadComposerSkills, selectedThreadId);
    setSelectedComposerSkill(bound ? { ...bound } as SkillSpec : null);
    setComposerSkillContextState(nextContext);
  }, [selectedThreadId, isComposingNewThread]);

  // Consume the same-turn creator write after layout effects have read it.
  // A microtask clear can run before React 19 flushes the new-chat reset and
  // drop "Automation Creator" before the user sends.
  useEffect(() => {
    pendingComposerSkillContextRef.current = null;
  });

  function bindThreadComposerSkill(threadId: string | null | undefined, skill: SkillSpec | ThreadComposerSkill | null) {
    if (!threadId) {
      setSelectedComposerSkill(skill ? { ...skill } as SkillSpec : null);
      return;
    }
    setThreadComposerSkills((current) => {
      const next = upsertThreadComposerSkill(current, threadId, skill ? { ...skill, name: String(skill.name || "").trim() } : null);
      writeThreadComposerSkills(next);
      return next;
    });
    setSelectedComposerSkill(skill ? { ...skill } as SkillSpec : null);
  }

  const {
    resetMcpDraft,
    loadMcpDraft,
    saveMcpServers,
    handleSaveMcpServer,
    handleDeleteMcpServer,
    handleToggleMcpServer,
    handleTestMcpServer,
    handleStartMcpServer,
    handleStopMcpServer,
    handleLoadMcpLogs,
    handleClearMcpLogs,
    handleInspectMcpServer
  } = createMcpServerActions({
    api,
    initialMcpServer,
    setEditingMcpId,
    setMcpDraft,
    parseMcpDraft,
    setMcpServers,
    toMcpServerState,
    mcpDraft,
    editingMcpId,
    mcpServers,
    setErrorMessage,
    setTestingMcpId,
    setMcpHealth,
    setMcpLogs,
    setExpandedMcpLogId,
    setMcpInspection,
    setMcpDiscoveredTools
  });

  function handleInsertMcpTool(tool: McpDiscoveredToolState) {
    const properties =
      tool.inputSchema && typeof tool.inputSchema.properties === "object"
        ? (tool.inputSchema.properties as Record<string, { type?: string }>)
        : {};
    const initialFieldValues = Object.fromEntries(
      Object.keys(properties).map((key) => [key, ""])
    );

    setSelectedComposerTools((current) => {
      if (current.some((item) => item.id === tool.id)) {
        return current;
      }
      return [
        ...current,
        {
          id: tool.id,
          label: tool.name,
          detail: `${tool.serverName}${tool.description ? ` · ${tool.description}` : ""}`,
          serverName: tool.serverName,
          inputSchema: tool.inputSchema,
          fieldValues: initialFieldValues
        }
      ];
    });

    setComposerModes((current) => current.includes("goal") ? current : [...current, "goal"]);
    setShowMcpToolPicker(false);
  }

  function handleRemoveComposerTool(id: string) {
    setSelectedComposerTools((current) => current.filter((item) => item.id !== id));
  }

  function handleComposerToolFieldChange(id: string, fieldKey: string, value: string) {
    setSelectedComposerTools((current) =>
      current.map((item) =>
        item.id === id
          ? {
              ...item,
              fieldValues: {
                ...(item.fieldValues ?? {}),
                [fieldKey]: value
              }
            }
          : item
      )
    );
  }

  type SchemaPath = Array<string | number>;

  type SchemaLike = {
    type?: string;
    properties?: Record<string, SchemaLike>;
  };

  function handleComposerToolFieldChangePath(toolId: string, path: SchemaPath, value: unknown) {
    setSelectedComposerTools((current) =>
      current.map((item) =>
        item.id === toolId
          ? {
              ...item,
              fieldValues: setValueAtPath(item.fieldValues ?? {}, path, value) as ComposerToolFieldValueMap
            }
          : item
      )
    );
  }

  const { renderComposerToolFields } = createSchemaFieldRenderer({
    handleComposerToolFieldChange,
    handleComposerToolFieldChangePath
  });

  async function handleLogout() {
    if (!api) {
      setModelConfig((current) => ({ ...current, apiKey: "" }));
      setChatStatus("已退出 API 密钥登录。");
      return;
    }

    try {
      const nextAuthStatus = await api.logoutAuth();
      setAuthStatus(nextAuthStatus);
      setChatStatus("已退出登录。");
      setErrorMessage("");
      setActiveFeature("new-chat");
      setActiveSettingsSection("account");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    }
  }

  async function handleLoginSubmit(
    agreementChecked = loginForm.agreementAccepted,
    emailAuthMode: "password" | "code" = "password"
  ) {
    if (!api || isSubmittingLogin) {
      return;
    }

    const channel = loginForm.channel === "phone" ? "phone" : "email";
    const identifier = resolveLoginIdentifier(loginForm);
    const password = loginForm.password.trim();
    const captcha = loginForm.captcha.trim();
    const passwordLoginEnabled = authStatus.password_login_enabled !== false;
    const useCode = shouldUseLoginCode(loginForm, emailAuthMode, { passwordLoginEnabled });

    if (channel === "phone") {
      if (!isCnMobile(identifier)) {
        setErrorMessage("请填写 11 位手机号。");
        return;
      }
      if (!captcha) {
        setErrorMessage("请填写短信验证码。");
        return;
      }
    } else {
      if (!identifier) {
        setErrorMessage("请输入邮箱。");
        return;
      }
      if (useCode && !captcha) {
        setErrorMessage("请先获取并填写邮箱验证码后再登录。");
        return;
      }
      if (!useCode && !password) {
        setErrorMessage("请输入密码。");
        return;
      }
    }

    if (authStatus.agreement?.enabled && !agreementChecked) {
      setLoginForm((current) => ({ ...current, agreementAccepted: false }));
      setErrorMessage("请先阅读并勾选用户协议后再登录。");
      return;
    }

    setErrorMessage("");
    setIsSubmittingLogin(true);
    try {
      const nextAuthStatus = await api.loginAuth({
        email: identifier,
        password: useCode ? "" : password,
        captcha: useCode ? captcha : "",
        agreement_accepted: authStatus.agreement?.enabled ? agreementChecked : true
      });
      setAuthStatus(nextAuthStatus);
      if (!nextAuthStatus.authenticated) {
        setErrorMessage(
          String(nextAuthStatus.last_error || "").trim() || LOGIN_FAILURE_FALLBACK
        );
        return false;
      }
      const nextBootstrapStatus = await api.startDesktopBootstrap();
      setDesktopBootstrapStatus(nextBootstrapStatus);
      try {
        if (window.sessionStorage.getItem("nd_easter_found") === "1" && api.claimNationalDayGift) {
          const gift = await api.claimNationalDayGift();
          window.sessionStorage.removeItem("nd_easter_found");
          const giftMessage =
            gift && typeof gift === "object" && typeof (gift as { gift_message?: unknown }).gift_message === "string"
              ? String((gift as { gift_message: string }).gift_message)
              : "";
          if (giftMessage) {
            setChatStatus(giftMessage);
          }
        }
      } catch (giftError) {
        const giftFail = giftError instanceof Error ? giftError.message : String(giftError ?? "");
        if (giftFail) setChatStatus(giftFail);
      }
      setLoginForm((current) => ({
        ...current,
        password: "",
        captcha: ""
      }));
      setLoginCodeCooldownByChannel(clearLoginCodeCooldowns());
      setChatStatus("账号登录成功，已接入真实会话。");
      setErrorMessage("");
      return true;
    } catch (error) {
      setErrorMessage(normalizeLoginErrorMessage(error));
      return false;
    } finally {
      setIsSubmittingLogin(false);
    }
  }

  async function handleSendLoginCode() {
    const channel = loginForm.channel === "phone" ? "phone" : "email";
    const channelCooldownSeconds = loginCodeCooldownForChannel(loginCodeCooldownByChannel, channel);
    if (!api || isSendingLoginCode || channelCooldownSeconds > 0) {
      return;
    }

    if (channel === "phone") {
      if (!isCnMobile(loginForm.phone)) {
        setErrorMessage("请先填写 11 位手机号。");
        return;
      }
    } else if (!loginForm.email.trim()) {
      setErrorMessage("请先输入邮箱。");
      return;
    }

    setErrorMessage("");
    setIsSendingLoginCode(true);
    try {
      const result = await api.sendLoginCode(
        channel === "phone"
          ? { phone: loginForm.phone.trim() }
          : { email: loginForm.email.trim() }
      );
      const resendAfter =
        typeof (result.data as Record<string, unknown> | undefined)?.resend_after_seconds === "number"
          ? Number((result.data as Record<string, unknown>).resend_after_seconds)
          : 60;
      setLoginCodeCooldownByChannel((current) =>
        setChannelLoginCodeCooldown(current, channel, Math.max(1, resendAfter))
      );
      setChatStatus(
        channel === "phone"
          ? `验证码已发送至手机 ${loginForm.phone.trim().replace(/^(\d{3})\d{4}(\d{4})$/, "$1****$2")}，请查收短信。`
          : `验证码已发送至邮箱 ${loginForm.email.trim()}，请查收邮件。`
      );
      setErrorMessage("");
    } catch (error) {
      setErrorMessage(normalizeLoginErrorMessage(error));
    } finally {
      setIsSendingLoginCode(false);
    }
  }

  async function handleAlipayQrLogin() {
    if (!api || isSubmittingLogin) return;
    const agreementAccepted = authStatus.agreement?.enabled ? loginForm.agreementAccepted : true;
    if (!agreementAccepted) {
      setErrorMessage("请先勾选并同意服务协议与使用政策。");
      return;
    }
    setErrorMessage("");
    setIsSubmittingLogin(true);
    try {
      const nextAuthStatus = await api.loginWithAlipayQr({ agreement_accepted: agreementAccepted });
      setAuthStatus(nextAuthStatus);
      setLoginCodeCooldownByChannel(clearLoginCodeCooldowns());
      setChatStatus("支付宝扫码登录成功，已接入真实会话。");
      setErrorMessage("");
    } catch (error) {
      setErrorMessage(normalizeLoginErrorMessage(error));
    } finally {
      setIsSubmittingLogin(false);
    }
  }

  function handleLoginFormChange(updater: React.SetStateAction<LoginFormState>) {
    setErrorMessage("");
    setLoginForm(updater);
  }

  async function askModel(draftOverride?: QueuedComposerDraft & {
    forceStandaloneChat?: boolean;
    forceProjectThread?: boolean;
    targetWorkspaceId?: string;
    targetThreadId?: string;
    pinnedThreadEnsured?: boolean;
    brainWorkspaceKey?: import("@codex-forge/protocol").BrainWorkspaceKey;
    keepComposer?: boolean;
  }) {
    const keepComposer = Boolean(draftOverride?.keepComposer);
    const draftQuestion = draftOverride?.question ?? (keepComposer ? "" : question);
    const draftImages = draftOverride?.images ?? (keepComposer ? [] : composerImages);
    const draftTools = keepComposer ? (draftOverride?.tools ?? []) : (draftOverride?.tools ?? selectedComposerTools);
    const draftSkill = keepComposer ? (draftOverride?.skill ?? null) : (draftOverride?.skill ?? selectedComposerSkill);
    const draftSkillContext = draftOverride?.skillContext ?? (keepComposer ? "" : composerSkillContext);
    const draftModes = draftOverride?.modes ?? (keepComposer ? [] : composerModes);
    const forceStandaloneChat = Boolean(draftOverride?.forceStandaloneChat);
    const forceProjectThread = Boolean(draftOverride?.forceProjectThread);
    const recoveryDraft = cloneNewChatComposerDraft({
      question: draftQuestion,
      images: draftImages,
      tools: draftTools,
      skill: draftSkill,
      skillContext: draftSkillContext,
      modes: draftModes
    });
    if (!api || (!draftQuestion.trim() && draftImages.length === 0)) {
      return;
    }
    const usageExceptionCommand = parseUsageExceptionCommand(draftQuestion);
    if (usageExceptionCommand.matched) {
      if ("error" in usageExceptionCommand) {
        setErrorMessage(usageExceptionCommand.error);
        setChatStatus("请补充异常现象后再提交。");
        return;
      }
      await startUsageExceptionFeedback(usageExceptionCommand.description, draftQuestion);
      return;
    }
    // Fresh composer sends often pass a draft override (question/images/tools).
    // Only queued-draft replays carry createdAt; those must not clear or re-queue.
    const isQueuedDraftReplay = Boolean(draftOverride?.createdAt);
    const pinnedWorkspaceId = String(draftOverride?.targetWorkspaceId || "").trim();
    const pinnedThreadId = String(draftOverride?.targetThreadId || "").trim();
    const currentWorkspaceId = (pinnedWorkspaceId && pinnedThreadId)
      ? pinnedWorkspaceId
      : (selectedWorkspaceIdRef.current || selectedWorkspaceId);
    const currentWorkspace =
      safeWorkspaceCatalog.find((workspace) => workspace.id === currentWorkspaceId) ??
      selectedWorkspace;
    const currentThreadId = (pinnedWorkspaceId && pinnedThreadId)
      ? pinnedThreadId
      : (selectedThreadIdRef.current || selectedThreadId);
    const currentThread =
      currentWorkspace?.threads.find((thread) => thread.id === currentThreadId) ??
      selectedThread;
    const currentThreadIsAsking = isComposerThreadRunning({
      isComposingNewThread,
      selectedThreadId: currentThread?.id,
      activeThreadRequestIds: Object.fromEntries(activeThreadRequestsRef.current.entries())
    });

    if (currentThreadIsAsking && !isQueuedDraftReplay) {
      if (desktopPreferences.editor?.followBehavior === "guide") {
        setChatStatus("当前对话正在运行。已启用引导模式，请先停止或批准当前运行后再发送下一条。");
        return;
      }
      const nextDraft = {
        threadId: currentThread?.id || currentThreadId,
        question: draftQuestion.trim(),
        images: draftImages,
        tools: draftTools.map((tool) => ({ ...tool, fieldValues: { ...(tool.fieldValues ?? {}) } })),
        skill: draftSkill ? { ...draftSkill } : null,
        skillContext: draftSkillContext,
        modes: [...draftModes],
        createdAt: new Date().toISOString()
      };
      const nextQueue = enqueueComposerDraft(queuedComposerDraftsRef.current, nextDraft);
      setComposerQueue(nextQueue);
      if (!keepComposer) {
        setQuestion("");
        setComposerImages([]);
        setSelectedComposerTools([]);
        setComposerSkillContext("");
        setComposerModes([]);
      }
      const position = nextQueue.filter((item) => item.threadId === nextDraft.threadId).length;
      setChatStatus(`已加入排队（第 ${position} 条），当前轮结束后按顺序发送。`);
      return "queued";
    }
    if (!isQueuedDraftReplay && !keepComposer) {
      setQuestion("");
      setComposerImages([]);
      setSelectedComposerTools([]);
      setComposerSkillContext("");
      setComposerModes([]);
    }

    const effectiveChatUsesProject = forceStandaloneChat ? false : (forceProjectThread ? true : chatUsesProject);
    const effectiveNewThreadScope: "project" | "chat" = forceStandaloneChat
      ? "chat"
      : (forceProjectThread ? "project" : newThreadScope);
    if (forceStandaloneChat) {
      setChatUsesProject(false);
      setNewThreadScope("chat");
    } else if (forceProjectThread) {
      setChatUsesProject(true);
      setNewThreadScope("project");
    }
    let composingNewThread = shouldCreateChatThreadBeforeSend({
      isComposingNewThread,
      currentThreadId: currentThread?.id || currentThreadId
    });
    let composingThreadScope = effectiveNewThreadScope === "chat" && effectiveChatUsesProject ? "project" : effectiveNewThreadScope;
    let targetWorkspaceId = composingNewThread
      ? resolveNewChatWorkspaceId({
          scope: effectiveNewThreadScope,
          chatUsesProject: effectiveChatUsesProject,
          selectedWorkspaceId: currentWorkspaceId
        })
      : currentWorkspaceId;
    if (forceStandaloneChat) {
      targetWorkspaceId = INTERNAL_CHAT_WORKSPACE_ID;
      composingNewThread = shouldCreateStandaloneChatThreadBeforeSend({
        isComposingNewThread,
        currentWorkspaceId,
        currentThreadId: currentThread?.id || currentThreadId
      });
    }
    if (forceProjectThread && draftOverride?.targetWorkspaceId) {
      targetWorkspaceId = draftOverride.targetWorkspaceId;
      if (targetWorkspaceId !== currentWorkspaceId) composingNewThread = true;
    }
    let targetWorkspace = safeWorkspaceCatalog.find((workspace) => workspace.id === targetWorkspaceId) ??
      (targetWorkspaceId === currentWorkspaceId ? currentWorkspace : undefined);
    let targetThread = targetWorkspace?.threads.find((thread) => thread.id === currentThreadId) ??
      (targetWorkspaceId === currentWorkspaceId ? currentThread : undefined);
    let appendToBoundThread = false;
    if (pinnedWorkspaceId && pinnedThreadId) {
      targetWorkspaceId = pinnedWorkspaceId;
      targetWorkspace = safeWorkspaceCatalog.find((workspace) => workspace.id === targetWorkspaceId) ?? targetWorkspace;
      targetThread = targetWorkspace?.threads.find((thread) => thread.id === pinnedThreadId);
      const threadPlan = planAutomationThreadTarget({
        boundWorkspaceId: pinnedWorkspaceId,
        boundThreadId: pinnedThreadId,
        workspaceExists: Boolean(targetWorkspace?.id),
        threadExists: Boolean(targetThread?.id),
        fallbackWorkspaceId: INTERNAL_CHAT_WORKSPACE_ID
      });
      appendToBoundThread = codexAutomationSendPlan({
        boundWorkspaceId: pinnedWorkspaceId,
        boundThreadId: pinnedThreadId,
        snapshotHasThread: Boolean(targetThread?.id),
        threadJustEnsured: Boolean(draftOverride?.pinnedThreadEnsured)
      }).appendToBoundThread;
      if (threadPlan.createThread && !appendToBoundThread) {
        targetWorkspaceId = threadPlan.workspaceId;
        targetWorkspace = safeWorkspaceCatalog.find((workspace) => workspace.id === targetWorkspaceId) ?? targetWorkspace;
        composingNewThread = true;
        composingThreadScope = targetWorkspaceId === INTERNAL_CHAT_WORKSPACE_ID ? "chat" : "project";
        targetThread = undefined;
        setErrorMessage("");
        setChatStatus("绑定的对话不存在，正在新建对话并执行任务。");
      } else {
        composingNewThread = false;
        setSelectedWorkspaceId(targetWorkspaceId);
        setSelectedThreadId(targetThread?.id || pinnedThreadId);
        setIsComposingNewThread(false);
      }
    }
    // A selected-thread object can be stale after switching from a project to the
    // internal chat workspace. Validate against the resolved target workspace.
    if (appendToBoundThread && pinnedThreadId) {
      composingNewThread = false;
      targetWorkspaceId = pinnedWorkspaceId;
      targetThread = targetWorkspace?.threads.find((thread) => thread.id === pinnedThreadId)
        ?? ({ id: pinnedThreadId, title: "自动化任务", scope: "chat" } as NonNullable<typeof targetThread>);
      setSelectedWorkspaceId(pinnedWorkspaceId);
      setSelectedThreadId(pinnedThreadId);
      setIsComposingNewThread(false);
    }
    if (!targetThread?.id && !appendToBoundThread) composingNewThread = true;
    let targetThreadTitle = selectedThread?.title || "新对话";
    if (composingNewThread) {
      if (!targetWorkspaceId) {
        setErrorMessage("请先选择一个项目，再新建对话。");
        return;
      }

      const titleText = draftQuestion.trim().slice(0, 36) || "新对话";
      try {
        setChatStatus("正在创建新对话...");
        const existingThreadIds = new Set(targetWorkspace?.threads.map((thread) => thread.id) ?? []);
        const createdThread = await createAndActivateNewChatThread({
          workspaceId: targetWorkspaceId,
          scope: composingThreadScope,
          existingThreadIds,
          draft: recoveryDraft,
          addWorkspaceThread: () => api.addWorkspaceThread({
            workspaceId: targetWorkspaceId,
            title: titleText,
            summary: composingThreadScope === "chat" ? "从聊天输入框创建的新对话。" : "从项目输入框创建的新对话。",
            scope: composingThreadScope,
            ...(targetWorkspaceId === INTERNAL_CHAT_WORKSPACE_ID && draftOverride?.brainWorkspaceKey
              ? { brainWorkspaceKey: draftOverride.brainWorkspaceKey }
              : {})
          }),
          retainCatalog: setWorkspaceCatalog,
          activateWorkspaceThread: (input) => api.activateWorkspaceThread(input)
        });
        targetWorkspaceId = createdThread.workspace.id;
        targetWorkspace = createdThread.workspace;
        targetThread = createdThread.thread;
        targetThreadTitle = createdThread.thread.title;
        bindThreadComposerSkill(createdThread.thread.id, draftSkill ? { ...draftSkill } : null);
        setSelectedWorkspaceId(targetWorkspaceId);
        setSelectedThreadId(createdThread.thread.id);
        syncSnapshot(createdThread.snapshot, createdThread.thread.id);
        setIsComposingNewThread(false);
        if (forceProjectThread) {
          setNewThreadScope("project");
          setChatUsesProject(true);
        } else {
          setNewThreadScope("chat");
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (error instanceof NewChatThreadActivationError) {
          const activationMessage = error.activationError instanceof Error
            ? error.activationError.message
            : String(error.activationError);
          setQuestion(error.draft.question);
          setComposerImages(error.draft.images);
          setSelectedComposerTools(error.draft.tools);
          setSelectedComposerSkill(error.draft.skill);
          setComposerSkillContext(error.draft.skillContext);
          setComposerModes(error.draft.modes);
          setErrorMessage(`Thread was created, but opening it failed. Your draft was restored. ${activationMessage}`);
          setChatStatus("Thread created, but opening it failed. Your draft was restored.");
          return;
        }
        setErrorMessage(message);
        setChatStatus("新对话创建失败。");
        return;
      }
    }

    let composedQuestion = draftQuestion.trim();
    let toolContext = "";
    if (draftSkillContext.trim()) {
      toolContext = `显式技能的已确认交互上下文（不要当作用户原话）：\n${draftSkillContext.trim()}`;
    }
    if (draftTools.length > 0) {
      setChatStatus("正在调用 MCP 工具...");
      const toolResults = await Promise.all(
        draftTools.map(async (tool) => {
          const schema = (tool.inputSchema ?? {}) as SchemaLike;
          const coercedArgs = coerceValueBySchema(schema, tool.fieldValues ?? {});
          const parsedArgs =
            coercedArgs && typeof coercedArgs === "object" && !Array.isArray(coercedArgs)
              ? (coercedArgs as Record<string, unknown>)
              : undefined;
          return api.callMcpTool({
            toolId: tool.id,
            query: composedQuestion,
            args: parsedArgs
          });
        })
      );
      updateThreadMessages(targetThread?.id || "", (current) => [
        ...current,
        ...toolResults.map((result) => ({
          id: `tool-${result.toolName}-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
          role: "tool" as const,
          toolName: result.toolName,
          content: result.ok
            ? result.content || result.detail
            : `调用失败：${result.detail}`
        }))
      ]);
      toolContext = [
        toolContext,
        toolResults
          .map((result) =>
            result.ok
              ? `MCP工具 ${result.toolName}（${result.serverName}）结果：\n${result.content}`
              : `MCP工具 ${result.toolName}（${result.serverName}）调用失败：${result.detail}`
          )
          .join("\n\n")
      ].filter(Boolean).join("\n\n");
    }
    const contextThreadTitle = targetThreadTitle;
    if (composerWorkspaceContext && targetWorkspace && !(composingNewThread && composingThreadScope === "chat" && !chatUsesProject)) {
      toolContext = [
        toolContext,
        `当前工作区上下文：\n- 名称：${targetWorkspace.name}\n- 根目录：${targetWorkspace.path}\n- 当前线程：${targetThread?.title || "新对话"}`
      ].filter(Boolean).join("\n\n");
    }
    if (composerWorkspaceContext && composingNewThread) {
      toolContext = [toolContext, `当前新对话：${contextThreadTitle}`].filter(Boolean).join("\n\n");
    }
    const userMessage: ModelChatMessage = {
      id: `local-user-${Date.now()}`,
      role: "user",
      content: composedQuestion || "请查看附件图片",
      createdAt: new Date().toISOString(),
      attachments: draftImages
    };
    const targetThreadId = targetThread?.id || "";
    // Never persist video/speech/OCR model ids as thread Skills (chips stick across retries).
    if (targetThreadId && draftSkill && !isComposerHiddenSkillName(draftSkill.name)) {
      bindThreadComposerSkill(targetThreadId, { ...draftSkill });
    } else if (targetThreadId && draftSkill && isComposerHiddenSkillName(draftSkill.name)) {
      bindThreadComposerSkill(targetThreadId, null);
    }
    if (targetWorkspace?.id && targetThreadId) {
      setWorkspaceCatalog((current) => markThreadActiveInCatalog(
        current,
        targetWorkspace!.id,
        targetThreadId,
        userMessage.createdAt || new Date().toISOString()
      ));
    }
    const targetMessages = threadMessagesRef.current.get(targetThreadId) ??
      (selectedThreadIdRef.current === targetThreadId ? chatMessagesRef.current : []);
    const nextMessages = [...(composingNewThread ? [] : targetMessages), userMessage];
    updateThreadMessages(targetThreadId, nextMessages);
    // Live lane starts empty for this turn only. Prior request activity buckets
    // stay intact so historical / late turn events are not discarded.
    setAssistantActivities([]);
    streamingAssistantRef.current = { id: "", contentLength: 0 };
    const requestStartedAt = Date.now();
    let awaitingApproval = false;
    let requestFailed = false;
    setAskingThreadId(targetThread?.id || "");
    setAssistantStartedAt(requestStartedAt);
    setLastAssistantElapsedSeconds(null);
    setIsAskingModel(true);
    setChatStatus("正在请求大模型...");
    setGenerationFailure(null);

    const streamRequestId = `local-assistant-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    activeModelRequestIdRef.current = streamRequestId;
    requestActivitiesRef.current.set(streamRequestId, []);
    if (targetThreadId) {
      activeThreadRequestsRef.current.set(targetThreadId, streamRequestId);
      requestThreadIdsRef.current.set(streamRequestId, targetThreadId);
      setActiveThreadRequestVersion((current) => current + 1);
    }
    streamingAssistantRef.current = { id: streamRequestId, contentLength: 0 };
    setLiveModelContent((current) => {
      const next = { ...current, [streamRequestId]: "" };
      liveModelContentRef.current = next;
      return next;
    });
    // Only provider-emitted summary deltas belong in the reasoning panel.
    const initialReasoningSummary = "";
    setLiveReasoningSummaries((current) => ({ ...current, [streamRequestId]: initialReasoningSummary }));
    updateThreadMessages(targetThreadId, (current) => [...current, {
      id: streamRequestId,
      role: "assistant" as const,
      content: "",
      reasoningSummary: initialReasoningSummary,
      createdAt: new Date().toISOString()
    }]);

    try {
      // Never send video/image/OCR/TTS specialty ids on the chat wire — even if the
      // chip still shows a stale pin (retry / dirty cache / dual process).
      const requestedModel = String(modelConfig.model || "").trim();
      const safeChatModel = isComposerHiddenModelId(requestedModel) ? "auto" : requestedModel;
      if (safeChatModel !== requestedModel) {
        setModelConfig((current: any) => (
          isComposerHiddenModelId(current?.model) ? { ...current, model: "auto" } : current
        ));
        setChatStatus(`已把专项模型「${requestedModel}」改回 Auto，避免空回复或专项接口报错。`);
      }
      // Specialty model ids sometimes appear as installed Skills (e.g. minimax-speech);
      // sending them as selectedSkillNames makes Auto/gateway route to T2A/OCR/etc.
      const requestedSkillName = String(draftSkill?.name || "").trim();
      const safeSkillNames = requestedSkillName && !isComposerHiddenSkillName(requestedSkillName)
        ? [requestedSkillName]
        : [];
      if (requestedSkillName && safeSkillNames.length === 0) {
        setChatStatus(`已忽略专项「技能」${requestedSkillName}，避免语音/视频接口报错。`);
      }
      const result = await api.chatWithModel({
        requestId: streamRequestId,
        workspaceId: targetWorkspaceId,
        threadId: targetThread?.id,
        ...modelConfig,
        model: safeChatModel,
        disableResponseStorage: !desktopPreferences.configuration.saveResponses,
        permissionMode: composerPermission,
        systemPrompt: buildPersonalizedSystemPrompt(),
        toolContext,
        selectedSkillNames: safeSkillNames,
        composerModes: draftModes,
        messages: nextMessages
          .filter(
            (message): message is ModelChatMessage & { role: "user" | "assistant" } =>
              !message.excludeFromModelContext && (message.role === "user" || message.role === "assistant")
          )
          .map((message) => ({
            id: message.id,
            role: message.role,
            content: message.content,
            createdAt: message.createdAt,
            attachments: message.attachments?.map(compactModelAttachment)
          }))
      });

      // Replace with the canonical final content in case the provider omitted a delta.
      const finalContent = String(result.content ?? "").trim()
        ? result.content
        : (result.awaitingApproval
          ? "已请求执行工具，等待你批准后继续。"
          : "本轮没有生成可见回复。请再发一条消息继续，或重新描述你的需求。");
      updateThreadMessages(targetThreadId, (current) => current.map((message) =>
        message.id === streamRequestId
          ? { ...message, content: finalContent, reasoningSummary: result.reasoningSummary || message.reasoningSummary }
          : message
      ));
      setChatStatus(
        result.softStopReason === "max_steps"
          ? "已达安全步数上限，已基于当前进度生成一版阶段性稿件。"
          : "模型回复成功。"
      );
      setErrorMessage("");
      const nextSnapshot = result.runtimeSnapshot ?? await api.getSnapshot();
      const currentThreadMessages = threadMessagesRef.current.get(targetThreadId) ?? chatMessagesRef.current;
      const canonicalSnapshot = {
        ...nextSnapshot,
        messages: patchRuntimeSnapshotMessagesForTurn({
          snapshotMessages: (nextSnapshot.messages ?? []) as ModelChatMessage[],
          currentMessages: currentThreadMessages,
          streamRequestId,
          userMessageId: userMessage.id,
          finalContent,
          reasoningSummary: result.reasoningSummary
        })
      };
      awaitingApproval = Boolean(result.awaitingApproval ?? canonicalSnapshot.approval);
      if (awaitingApproval) {
        awaitingApprovalRequestIdsRef.current.add(streamRequestId);
        setChatStatus("等待批准后继续。");
      }
      if (selectedThreadIdRef.current === targetThreadId) {
        // Remote response storage is a provider privacy setting. Local task history
        // is always rebuilt from the canonical rollout snapshot, like Codex.
        syncSnapshot(canonicalSnapshot, targetThreadId);
      }
      await refreshCatalog();
    } catch (error) {
      const livePartial = String(liveModelContentRef.current[streamRequestId] ?? "");
      const userCancelled = userCancelledRequestIdsRef.current.has(streamRequestId)
        || isUserCancelledModelError(error);
      userCancelledRequestIdsRef.current.delete(streamRequestId);
      if (userCancelled) {
        // Manual stop is a normal end of turn — keep streamed progress, no failure card.
        setChatStatus("已停止生成。");
        setErrorMessage("");
        setGenerationFailure(null);
        updateThreadMessages(targetThreadId, (current) => current.map((item) => {
          if (item.id !== streamRequestId) return item;
          return {
            ...item,
            ...projectModelChatCancellation(item, livePartial)
          };
        }));
      } else {
        requestFailed = true;
        const message = normalizeModelErrorMessage(error);
        setChatStatus(
          isSubscriptionInactiveError(message)
            ? "订阅未激活或已过期。"
            : isModelGatewayTimeoutError(message)
              ? "生成超时中断。"
              : "模型请求失败。"
        );
        setErrorMessage(message);
        setGenerationFailure({ threadId: targetThreadId, message });
        // Specialty mis-route (hy-image / OCR / speech / ASR): never leave the chip
        // stuck on the failing specialty id for the next send/retry.
        if (
          mapModelGatewayEmptyImagePromptUserMessage(message)
          || mapModelGatewayOcrTypeUserMessage(message)
          || mapModelGatewaySpeechTextRequiredUserMessage(message)
          || mapModelGatewayAsrPathUserMessage(message)
          || isComposerHiddenModelId(modelConfig.model)
        ) {
          setModelConfig((current: any) => ({ ...current, model: "auto" }));
          if (api?.saveModelConfig) {
            void api.saveModelConfig({ ...modelConfig, model: "auto" }).catch(() => undefined);
          }
        }
        // Codex keeps the already streamed progress visible when a provider or
        // tool fails. Freeze live deltas into the assistant message, and exclude
        // this incomplete turn from later model context so a retry stays clean.
        updateThreadMessages(targetThreadId, (current) => current.map((item) => {
          if (item.id !== streamRequestId) return item;
          return {
            ...item,
            ...projectModelChatFailure(item, message, livePartial)
          };
        }));
      }
    } finally {
      setLastAssistantElapsedSeconds(Math.max(1, Math.round((Date.now() - requestStartedAt) / 1000)));
      setAssistantStartedAt(null);
      if (!awaitingApproval) {
        if (streamingAssistantRef.current.id === streamRequestId) {
          streamingAssistantRef.current = { id: "", contentLength: 0 };
        }
        if (activeModelRequestIdRef.current === streamRequestId) activeModelRequestIdRef.current = "";
        requestThreadIdsRef.current.delete(streamRequestId);
        streamLengthsByRequestRef.current.delete(streamRequestId);
        if (targetThreadId && activeThreadRequestsRef.current.get(targetThreadId) === streamRequestId) {
          activeThreadRequestsRef.current.delete(targetThreadId);
          setActiveThreadRequestVersion((current) => current + 1);
        }
      }
      setIsAskingModel(activeThreadRequestsRef.current.size > 0);
      setAskingThreadId(
        selectedThreadIdRef.current && activeThreadRequestsRef.current.has(selectedThreadIdRef.current)
          ? selectedThreadIdRef.current
          : ""
      );
      if (!awaitingApproval) {
        await refreshCatalog();
        if (!requestFailed && targetThreadId && selectedThreadIdRef.current === targetThreadId) {
          try {
            syncSnapshot(await api.activateWorkspaceThread({
              workspaceId: targetWorkspaceId,
              threadId: targetThreadId
            }), targetThreadId);
          } catch {
            // Stale project/thread after catalog recovery must not crash the renderer.
          }
        }
        // The main process clears its task registry immediately after the IPC
        // reply returns. Refresh once more after that boundary so the sidebar
        // and global composer do not retain the just-finished "active" state.
        window.setTimeout(() => {
          void refreshCatalog();
          if (!requestFailed && targetThreadId && selectedThreadIdRef.current === targetThreadId) {
            void api.activateWorkspaceThread({
              workspaceId: targetWorkspaceId,
              threadId: targetThreadId
            }).then((latestSnapshot) => syncSnapshot(latestSnapshot, targetThreadId)).catch(() => undefined);
          }
        }, 750);
      }
      // A failed or stopped turn pauses the queue; the user resumes it from the tray.
      if (!awaitingApproval && !requestFailed) {
        dispatchNextQueuedDraft(targetThreadId);
      }
      return requestFailed ? "failed" : "sent";
    }
  }

  function dispatchNextQueuedDraft(threadId: string) {
    if (!threadId || selectedThreadIdRef.current !== threadId) return;
    const { next, rest } = takeNextComposerQueueItem(queuedComposerDraftsRef.current, threadId);
    if (!next) return;
    setComposerQueue(rest);
    window.setTimeout(() => void askModel(next), 0);
  }

  async function startUsageExceptionFeedback(description: string, commandText = "") {
    if (!api) return;
    const feedbackWorkspaceId = selectedWorkspaceIdRef.current || selectedWorkspaceId;
    const feedbackThreadId = selectedThreadIdRef.current || selectedThreadId;
    if (isComposingNewThread || !feedbackWorkspaceId || !feedbackThreadId) {
      setErrorMessage("请先进入一个已有对话，再提交 NewBrain 使用异常。");
      return;
    }
    const normalizedDescription = description.trim();
    if (!normalizedDescription) {
      setErrorMessage("请补充异常现象后再提交。");
      return;
    }
    setUsageExceptionFeedbackBusy(true);
    setErrorMessage("");
    setChatStatus("正在分析异常上下文...");
    try {
      const preview = await api.createUsageExceptionFeedbackPreview({
        workspaceId: feedbackWorkspaceId,
        threadId: feedbackThreadId,
        description: normalizedDescription
      });
      setUsageExceptionFeedbackPreview({ ...preview, commandText: commandText || `newbrain使用异常：${normalizedDescription}` });
      if (commandText) setQuestion("");
      setChatStatus("异常分析已完成，请确认提交内容。");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
      setChatStatus("异常分析失败，可稍后重试反馈。");
    } finally {
      setUsageExceptionFeedbackBusy(false);
    }
  }

  async function reportGenerationFailureFeedback() {
    if (!generationFailure || usageExceptionFeedbackBusy) return;
    const description = `政务写作或对话生成异常终止：${generationFailure.message}`;
    await startUsageExceptionFeedback(description);
  }

  function cancelUsageExceptionFeedback() {
    if (usageExceptionFeedbackBusy || !usageExceptionFeedbackPreview) return;
    setQuestion(usageExceptionFeedbackPreview.commandText);
    setUsageExceptionFeedbackPreview(null);
    setChatStatus("已取消异常提交，原输入已恢复。");
  }

  async function confirmUsageExceptionFeedback() {
    if (!api || !usageExceptionFeedbackPreview || usageExceptionFeedbackBusy) return;
    setUsageExceptionFeedbackBusy(true);
    setErrorMessage("");
    try {
      const result = await api.confirmUsageExceptionFeedback({ previewId: usageExceptionFeedbackPreview.previewId });
      const detail = result.delivery === "uploaded"
        ? `异常已提交，编号：${result.localReportId}`
        : `异常已保存，编号：${result.localReportId}；联网或登录后会自动提交。`;
      const threadId = selectedThreadIdRef.current;
      updateThreadMessages(threadId, (current) => [...current, {
        id: `usage-feedback-result-${Date.now()}`,
        role: "assistant",
        content: detail,
        excludeFromModelContext: true,
        createdAt: new Date().toISOString()
      }]);
      setUsageExceptionFeedbackPreview(null);
      setChatStatus(detail);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
      setChatStatus("异常提交失败，确认内容仍保留，可重试。");
    } finally {
      setUsageExceptionFeedbackBusy(false);
    }
  }

  function settleLiveApprovalActivities(requestId: string, approved: boolean) {
    const bucketIds = new Set(
      [requestId, selectedThreadIdRef.current ? `thread:${selectedThreadIdRef.current}` : ""]
        .filter(Boolean)
    );
    if (selectedThreadIdRef.current) {
      const activeRequestId = activeThreadRequestsRef.current.get(selectedThreadIdRef.current);
      if (activeRequestId) bucketIds.add(activeRequestId);
    }
    let latestForSelection: ReturnType<typeof markApprovalActivitiesSettling> | undefined;
    for (const bucketId of bucketIds) {
      const current = requestActivitiesRef.current.get(bucketId);
      if (!current?.length) continue;
      const next = markApprovalActivitiesSettling(current, approved);
      requestActivitiesRef.current.set(bucketId, next);
      latestForSelection = next;
    }
    if (latestForSelection) setAssistantActivities(latestForSelection);
  }

  function settleApprovalRequest(requestId: string, threadId: string, nextSnapshot: PhaseOneSnapshot) {
    const resolvedRequestId = requestId
      || (threadId ? activeThreadRequestsRef.current.get(threadId) || "" : "");
    // Only keep the live request when another actionable approval is still present.
    // Do not gate on stale session.status=awaiting-approval alone: after a finished
    // resume that left session status dirty, that gate stuck the composer on「处理中」.
    if (nextSnapshot.approval || (nextSnapshot as { pendingTool?: unknown }).pendingTool) {
      return;
    }
    if (resolvedRequestId) {
      awaitingApprovalRequestIdsRef.current.delete(resolvedRequestId);
      if (streamingAssistantRef.current.id === resolvedRequestId) {
        streamingAssistantRef.current = { id: "", contentLength: 0 };
      }
      if (activeModelRequestIdRef.current === resolvedRequestId) activeModelRequestIdRef.current = "";
      requestThreadIdsRef.current.delete(resolvedRequestId);
      streamLengthsByRequestRef.current.delete(resolvedRequestId);
    }
    if (threadId && (
      !resolvedRequestId
      || activeThreadRequestsRef.current.get(threadId) === resolvedRequestId
    )) {
      activeThreadRequestsRef.current.delete(threadId);
      setActiveThreadRequestVersion((current) => current + 1);
    }
    setIsAskingModel(activeThreadRequestsRef.current.size > 0);
    setAskingThreadId(
      selectedThreadIdRef.current && activeThreadRequestsRef.current.has(selectedThreadIdRef.current)
        ? selectedThreadIdRef.current
        : ""
    );
    dispatchNextQueuedDraft(threadId);
  }

  function releaseInactiveModelRequest(requestId: string, threadId: string) {
    awaitingApprovalRequestIdsRef.current.delete(requestId);
    if (streamingAssistantRef.current.id === requestId) streamingAssistantRef.current = { id: "", contentLength: 0 };
    if (activeModelRequestIdRef.current === requestId) activeModelRequestIdRef.current = "";
    requestThreadIdsRef.current.delete(requestId);
    streamLengthsByRequestRef.current.delete(requestId);
    if (threadId && activeThreadRequestsRef.current.get(threadId) === requestId) {
      activeThreadRequestsRef.current.delete(threadId);
      setActiveThreadRequestVersion((current) => current + 1);
    }
    setIsAskingModel(activeThreadRequestsRef.current.size > 0);
    setAskingThreadId("");
  }

  async function cancelCurrentModelRequest() {
    // Prefer the thread map, but always fall back to the live request id — a
    // missing map entry must not skip the cancel mark or IPC stop.
    const requestId = (
      (selectedThread?.id ? activeThreadRequestsRef.current.get(selectedThread.id) : "")
      || activeModelRequestIdRef.current
      || ""
    ).trim();
    if (!api?.cancelModelRequest || !requestId) {
      setChatStatus("当前没有可停止的任务。");
      setGenerationFailure(null);
      setErrorMessage("");
      return;
    }
    userCancelledRequestIdsRef.current.add(requestId);
    setGenerationFailure(null);
    setErrorMessage("");
    const result = await api.cancelModelRequest({ requestId });
    setChatStatus(result.ok ? "已停止生成。" : result.detail);
    if (result.ok) {
      streamingAssistantRef.current = { id: "", contentLength: 0 };
      awaitingApprovalRequestIdsRef.current.delete(requestId);
      requestThreadIdsRef.current.delete(requestId);
      streamLengthsByRequestRef.current.delete(requestId);
      setIsAskingModel(false);
      setAskingThreadId("");
      if (selectedThread?.id) {
        activeThreadRequestsRef.current.delete(selectedThread.id);
        setActiveThreadRequestVersion((current) => current + 1);
      }
      activeModelRequestIdRef.current = "";
    }
    // Keep the cancel mark until askModel's catch consumes it. Clearing on
    // !ok raced with late AbortError/429 replies and reopened the failure card.
  }

  function renderFeaturePanel() {
    return (
      <FeaturePanel
        activeFeature={activeFeature}
        newThreadTitle={newThreadTitle}
        setNewThreadTitle={setNewThreadTitle}
        newThreadSummary={newThreadSummary}
        setNewThreadSummary={setNewThreadSummary}
        api={api}
        workspaceCatalog={safeWorkspaceCatalog}
        visibleWorkspaceCatalog={visibleWorkspaceCatalog}
        addExistingProject={addExistingProject}
        selectedWorkspace={selectedWorkspace}
        createThread={createThread}
        selectedThread={selectedThread}
        forkThread={forkThread}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        searchResults={searchResults}
        setSelectedWorkspaceId={setSelectedWorkspaceId}
        setSelectedThreadId={setSelectedThreadId}
        formatSearchKind={formatSearchKind}
        skillDraft={skillDraft}
        setSkillDraft={setSkillDraft}
        resetFeatureDraft={resetFeatureDraft}
        editingFeatureId={editingFeatureId}
        saveFeature={saveFeature}
        featureConfig={featureConfig}
        setFeatureConfig={setFeatureConfig}
        loadFeatureDraft={loadFeatureDraft}
        removeFeature={removeFeature}
        pluginDraft={pluginDraft}
        setPluginDraft={setPluginDraft}
        automationDraft={automationDraft}
        setAutomationDraft={setAutomationDraft}
        setActiveFeature={setActiveFeature}
        activeSettingsSection={activeSettingsSection}
        setActiveSettingsSection={setActiveSettingsSection}
        mcpDiscoveredTools={mcpDiscoveredTools}
        isAuthenticated={isAuthenticated}
        modelConfig={modelConfig}
        setModelConfig={setModelConfig}
        handleLogout={handleLogout}
        saveModelConfig={saveModelConfig}
        isUsingLoginSession={isUsingLoginSession}
        apiKeyConfigured={apiKeyConfigured}
        snapshot={snapshot}
        bootstrapState={bootstrapState}
        projectResponseMessage={projectResponseMessage}
        desktopBootstrapStatus={desktopBootstrapStatus}
        condaBootstrapSummary={condaBootstrapSummary}
        handleRetryCondaBootstrap={handleRetryCondaBootstrap}
        isRetryingCondaBootstrap={isRetryingCondaBootstrap}
      />
    );
  }

  function openWorkspaceFileWithSystemDefault(path: string) {
    if (!path || !api?.performWorkspaceFileAction || !selectedWorkspace?.id) return;
    void api.performWorkspaceFileAction({
      workspaceId: selectedWorkspace.id,
      filePath: path,
      action: "open-with"
    }).then((result) => {
      if (result?.detail) setChatStatus(result.detail);
    }).catch(() => undefined);
  }

  function renderPreviewPanel(openWorkspaceFile?: (path: string) => void) {
    const renderReviewDiff = (file: ReviewChangeFile) => {
      const rows: Array<{ type: "meta" | "hunk" | "add" | "del" | "ctx"; text: string; oldLine?: number; newLine?: number }> = [];
      let oldLine = 0;
      let newLine = 0;
      for (const line of String(file.diff || "").split("\n")) {
        const hunk = line.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
        if (hunk) {
          oldLine = Number(hunk[1]);
          newLine = Number(hunk[2]);
          rows.push({ type: "hunk", text: line });
          continue;
        }
        if (line.startsWith("diff --git") || line.startsWith("index ") || line.startsWith("---") || line.startsWith("+++")) {
          rows.push({ type: "meta", text: line });
          continue;
        }
        if (line.startsWith("+")) {
          rows.push({ type: "add", text: line.slice(1), newLine: newLine > 0 ? newLine : undefined });
          newLine += 1;
          continue;
        }
        if (line.startsWith("-")) {
          rows.push({ type: "del", text: line.slice(1), oldLine: oldLine > 0 ? oldLine : undefined });
          oldLine += 1;
          continue;
        }
        rows.push({
          type: "ctx",
          text: line.startsWith(" ") ? line.slice(1) : line,
          oldLine: oldLine > 0 ? oldLine : undefined,
          newLine: newLine > 0 ? newLine : undefined
        });
        oldLine += 1;
        newLine += 1;
      }
      if (!rows.length) return <div className="review-diff-empty">这个文件由当前线程记录为已修改，但当前工作区没有可生成的文本 diff。</div>;
      const rowsWithoutMeta = rows.filter((row) => row.type !== "meta");
      const changedIndexes = new Set<number>();
      rowsWithoutMeta.forEach((row, index) => {
        if (row.type === "add" || row.type === "del" || row.type === "hunk") {
          for (let offset = -3; offset <= 3; offset += 1) changedIndexes.add(index + offset);
        }
      });
      const visibleRows: Array<typeof rowsWithoutMeta[number] | { type: "fold"; count: number; key: string }> = [];
      let foldedCount = 0;
      rowsWithoutMeta.forEach((row, index) => {
        const shouldShow = row.type !== "ctx" || changedIndexes.has(index);
        if (!shouldShow) {
          foldedCount += 1;
          return;
        }
        if (foldedCount > 0) {
          visibleRows.push({ type: "fold", count: foldedCount, key: `fold-${index}-${foldedCount}` });
          foldedCount = 0;
        }
        visibleRows.push(row);
      });
      if (foldedCount > 0) visibleRows.push({ type: "fold", count: foldedCount, key: `fold-tail-${foldedCount}` });
      return (
        <div className="review-diff-table">
          {visibleRows.map((row, index) => (
            row.type === "fold" ? (
              <div key={row.key} className="review-diff-fold">{row.count} unmodified lines</div>
            ) : (
              <div key={row.type + "-" + index + "-" + (row.oldLine ?? "") + "-" + (row.newLine ?? "")} className={"review-diff-row " + row.type}>
                <span className="review-line old">{row.oldLine ?? ""}</span>
                <span className="review-line new">{row.newLine ?? ""}</span>
                <code>{row.type === "add" ? "+" : row.type === "del" ? "-" : row.type === "hunk" ? "" : " "}{row.text}</code>
              </div>
            )
          ))}
        </div>
      );
    };

    if (previewMode === "workspace") {
      return (
        <div className="preview-content">
          <h3>{selectedWorkspace?.name ?? "项目空间"}</h3>
          <p>{selectedWorkspace?.path ?? snapshot.session.workspacePath}</p>
          <dl>
            <div>
              <dt>文件树</dt>
              <dd>{snapshot.workspace.length} 项</dd>
            </div>
            <div>
              <dt>时间线</dt>
              <dd>{timelineItems.length} 条</dd>
            </div>
            <div>
              <dt>运行记录</dt>
              <dd>{snapshot.runs.length} 条</dd>
            </div>
          </dl>
        </div>
      );
    }

    if (previewMode === "review") {
      const normalizedReviewFilter = reviewFileFilter.trim().toLowerCase();
      const hasReviewFilter = Boolean(normalizedReviewFilter);
      const hasHiddenReviewFiles = reviewHiddenFiles.size > 0;
      const visibleReviewFiles = reviewChanges.filter((file) =>
        !reviewHiddenFiles.has(file.filePath) &&
        (!normalizedReviewFilter || file.filePath.toLowerCase().includes(normalizedReviewFilter))
      );
      const selectedFile =
        visibleReviewFiles.find((file) => file.filePath === selectedReviewFile) ?? visibleReviewFiles[0];
      const reviewPathParts = visibleReviewFiles.map((file) => file.filePath.split(/[\\/]+/).filter(Boolean));
      let reviewCommonPrefixParts = reviewPathParts[0]?.slice(0, -1) ?? [];
      for (const parts of reviewPathParts.slice(1)) {
        let index = 0;
        while (index < reviewCommonPrefixParts.length && reviewCommonPrefixParts[index] === parts[index]) index += 1;
        reviewCommonPrefixParts = reviewCommonPrefixParts.slice(0, index);
      }
      const reviewTreeRootLabel = reviewCommonPrefixParts.length ? reviewCommonPrefixParts.join("/") : "当前变更";
      type ReviewTreeNode = { name: string; path: string; children: Map<string, ReviewTreeNode>; file?: ReviewChangeFile };
      const reviewTreeRoot: ReviewTreeNode = { name: "", path: "", children: new Map() };
      for (const file of visibleReviewFiles) {
        const fullParts = file.filePath.split(/[\\/]+/).filter(Boolean);
        const parts = fullParts.slice(reviewCommonPrefixParts.length);
        let node = reviewTreeRoot;
        parts.forEach((part, index) => {
          const path = [...(node.path ? node.path.split("/") : []), part].join("/");
          if (!node.children.has(part)) node.children.set(part, { name: part, path, children: new Map() });
          node = node.children.get(part)!;
          if (index === parts.length - 1) node.file = file;
        });
      }
      const renderReviewTreeNode = (node: ReviewTreeNode, depth = 0): any => {
        const children = [...node.children.values()].sort((left, right) => {
          if (Boolean(left.file) !== Boolean(right.file)) return left.file ? 1 : -1;
          return left.name.localeCompare(right.name);
        });
        if (node.file) {
          return (
            <button
              key={node.path}
              type="button"
              className={"review-tree-row file" + (node.file.filePath === selectedFile?.filePath ? " active" : "")}
              style={{ "--review-tree-depth": depth } as any}
              onClick={() => setSelectedReviewFile(node.file!.filePath)}
            >
              <SidebarIcon name="file" />
              <span>{node.name}</span>
              <em>+{node.file.additions} -{node.file.deletions}</em>
            </button>
          );
        }
        const isCollapsed = Boolean(node.path && reviewCollapsedTreePaths.has(node.path) && !normalizedReviewFilter);
        return (
          <div key={node.path || "root"} className="review-tree-group">
            {node.path ? (
              <button
                type="button"
                className="review-tree-row folder"
                style={{ "--review-tree-depth": depth } as any}
                onClick={() => setReviewCollapsedTreePaths((current) => {
                  const next = new Set(current);
                  next.has(node.path) ? next.delete(node.path) : next.add(node.path);
                  return next;
                })}
              >
                <span className="review-tree-chevron">{isCollapsed ? "›" : "⌄"}</span>
                <span>{node.name}</span>
              </button>
            ) : null}
            {isCollapsed ? null : children.map((child) => renderReviewTreeNode(child, node.path ? depth + 1 : depth))}
          </div>
        );
      };

      return (
        <div className={`side-review-view${reviewSideBySide ? " side-by-side" : ""}`}>
          <div className="side-review-toolbar">
            <button type="button" className="side-review-title" title="选择要审查的对话">
              上轮对话 <span><SidebarIcon name="chevron-down" /></span>
            </button>
            <span className="change-counts">+{reviewTotals.additions} -{reviewTotals.deletions}</span>
            <div className="side-review-actions">
              <button type="button" className="side-review-icon-button" title="重新读取真实变更" aria-label="重新读取真实变更" disabled={reviewLoading} onClick={() => setReviewReloadToken((current) => current + 1)}>↻</button>
              <div className="preview-action-popover-wrap">
                <button
                  type="button"
                  className="side-review-icon-button"
                  title="查看选项"
                  aria-label="查看选项"
                  aria-expanded={reviewOptionsOpen}
                  onClick={() => setReviewOptionsOpen((current) => !current)}
                >
                  <SidebarIcon name="more" />
                </button>
                {reviewOptionsOpen ? (
                  <div className="preview-action-menu side-review-options-menu">
                    <button type="button" onClick={() => setReviewDiffCollapsed((current) => !current)}>
                      <span>{reviewDiffCollapsed ? "✓" : ""}</span><span>折叠全部差异</span>
                    </button>
                    <button type="button" onClick={() => setReviewSideBySide((current) => !current)}>
                      <span>{reviewSideBySide ? "✓" : ""}</span><span>并排差异视图</span>
                    </button>
                    <button type="button" onClick={() => setReviewHiddenFiles(new Set())}>
                      <span></span><span>显示全部文件</span>
                    </button>
                  </div>
                ) : null}
              </div>
              <button type="button" className="side-review-icon-button" title={reviewDiffCollapsed ? "展开全部差异" : "折叠全部差异"} aria-label={reviewDiffCollapsed ? "展开全部差异" : "折叠全部差异"} onClick={() => setReviewDiffCollapsed((current) => !current)}>⇅</button>
              <button
                type="button"
                className="side-review-icon-button"
                title="跳转到文件"
                aria-label="跳转到文件"
                disabled={!selectedFile}
                onClick={() => {
                  if (!selectedFile) return;
                  setActiveTreePath(selectedFile.filePath);
                  setPatchForm((current) => ({ ...current, filePath: selectedFile.filePath }));
                  setPreviewMode("files");
                  setPreviewPlacement("side");
                }}
              >↗</button>
              <button type="button" className={`side-review-icon-button${reviewSideBySide ? " active" : ""}`} title="切换到并排差异视图" aria-label="切换到并排差异视图" onClick={() => setReviewSideBySide((current) => !current)}>◫</button>
              <button
                type="button"
                className="side-review-icon-button"
                title="隐藏文件"
                aria-label="隐藏文件"
                disabled={!selectedFile}
                onClick={() => {
                  if (!selectedFile) return;
                  setReviewHiddenFiles((current) => new Set([...current, selectedFile.filePath]));
                }}
              >
                <SidebarIcon name="folder" />
              </button>
              <button
                type="button"
                className={"side-review-icon-button" + (previewPlacement === "center" ? " review-primary-action" : "")}
                title="提交或推送"
                aria-label="提交或推送"
                onClick={() => {
                  setPreviewMode("terminal");
                  setPreviewPlacement("side");
                  if (api) void api.writeTerminalInput("git status --short --branch\n");
                }}
              >
                <SidebarIcon name="sliders" />
                {previewPlacement === "center" ? <span>提交或推送</span> : null}
              </button>
              <button
                type="button"
                className={"side-review-icon-button" + (previewPlacement === "center" ? " review-secondary-action" : "")}
                title={workspaceHeaderStatus.githubCliAvailable ? "使用 GitHub CLI 创建 PR" : "安装 GitHub CLI (gh) 以创建 PR"}
                aria-label={workspaceHeaderStatus.githubCliAvailable ? "使用 GitHub CLI 创建 PR" : "安装 GitHub CLI (gh) 以创建 PR"}
                onClick={() => {
                  setPreviewMode("terminal");
                  setPreviewPlacement("side");
                  if (api) void api.writeTerminalInput(`${workspaceHeaderStatus.githubCliAvailable ? "gh pr create --web" : "gh --version"}\n`);
                }}
              >
                <SidebarIcon name="branch" />
                {previewPlacement === "center" ? <span>{workspaceHeaderStatus.githubCliAvailable ? "创建拉取请求" : "检查 gh"}</span> : null}
              </button>
            </div>
          </div>
          {reviewLoading ? (
            <div className="side-panel-empty">正在读取当前线程的真实变更…</div>
          ) : reviewError ? (
            <div className="side-panel-empty"><strong>审查数据读取失败</strong><span>{reviewError}</span></div>
          ) : visibleReviewFiles.length > 0 ? (
            <div className="side-review-files review-modern-layout">
              <div className="review-diff-pane">
                {selectedFile ? (
                  <header>
                    <SidebarIcon name="file" />
                    <strong>{selectedFile.filePath}</strong>
                    <span>{selectedFile.status} · {selectedFile.source === "thread" ? "当前线程" : "Git 工作区"}</span>
                  </header>
                ) : null}
                {reviewDiffCollapsed ? (
                  <button type="button" className="side-review-collapsed" onClick={() => setReviewDiffCollapsed(false)}>
                    {visibleReviewFiles.length} 个文件差异已折叠，点击展开
                  </button>
                ) : selectedFile ? (
                  renderReviewDiff(selectedFile)
                ) : null}
              </div>
              <aside className="review-file-pane">
                <label className="review-file-filter">⌕ <input placeholder="筛选文件..." value={reviewFileFilter} onChange={(event) => setReviewFileFilter(event.target.value)} /></label>
                <div className="review-file-tree-root" title={reviewTreeRootLabel}>⌄ {reviewTreeRootLabel}</div>
                <div className="review-tree-list">
                  {renderReviewTreeNode(reviewTreeRoot)}
                </div>
              </aside>
            </div>
          ) : reviewChanges.length > 0 && hasReviewFilter ? (
            <div className="side-panel-empty">
              <strong>没有匹配的文件</strong>
              <span>当前筛选条件未命中任何变更文件。</span>
              <button type="button" onClick={() => setReviewFileFilter("")}>清空筛选</button>
            </div>
          ) : reviewChanges.length > 0 && hasHiddenReviewFiles ? (
            <div className="side-panel-empty">
              <strong>文件已隐藏</strong>
              <button type="button" onClick={() => setReviewHiddenFiles(new Set())}>显示全部文件</button>
            </div>
          ) : reviewChanges.length > 0 ? (
            <div className="side-panel-empty">当前筛选条件下暂无可显示的变更文件。</div>
          ) : (
            <div className="side-panel-empty">当前线程暂无可审查的真实文件变更。</div>
          )}
        </div>
      );

    }

    if (previewMode === "terminal") {
      return <div className="side-terminal-view"><pre>{(terminalSession?.lines || []).join("\n")}</pre><form onSubmit={(event) => { event.preventDefault(); const command = String(new FormData(event.currentTarget).get("command") || ""); if (command.trim()) void api?.writeTerminalInput(`${command}\n`); event.currentTarget.reset(); }}><span>{terminalSession?.prompt || ">"}</span><input name="command" autoComplete="off" autoFocus /></form></div>;
    }

    if (previewMode === "browser") {
      return <div className="side-browser-view">
        <form onSubmit={async (event) => {
          event.preventDefault();
          const value = String(new FormData(event.currentTarget).get("url") || "").trim();
          if (!value) return;
          const url = /^https?:\/\//i.test(value) ? value : `https://${value}`;
          setSideBrowserUrl(url);
          setSideBrowserError("");
          try {
            const result = await api?.openBrowserPreview(url);
            if (!result?.ok) setSideBrowserError("浏览器窗口打开失败，请检查地址后重试。");
          } catch (error) {
            setSideBrowserError(error instanceof Error ? error.message : String(error));
          }
        }}>
          <input name="url" defaultValue={sideBrowserUrl} placeholder="输入 URL" />
          <button type="submit">在安全浏览器窗口打开 ↗</button>
        </form>
        <div className="side-browser-empty">
          <span>◎</span><strong>{sideBrowserError || "使用独立浏览器预览窗口"}</strong>
          <small>{sideBrowserError ? "导航未完成。" : "避免站点的 iframe 安全策略导致白屏。"}</small>
        </div>
      </div>;

    }

    if (previewMode === "files") {
      return <div className="side-files-view"><div className="side-files-search">⌕ <input value={sideFileFilter} onChange={(event) => setSideFileFilter(event.target.value)} placeholder="筛选文件..." /></div><WorkspaceTree nodes={filteredTreeNodes} expandedPaths={expandedPaths} activePath={activeTreePath} onToggle={(path) => setExpandedPaths((current) => { const next = new Set(current); next.has(path) ? next.delete(path) : next.add(path); return next; })} onSelect={(path) => { setActiveTreePath(path); setPatchForm((current) => ({ ...current, filePath: path })); }} onOpenFile={openWorkspaceFile} onOpenFileWithDefault={openWorkspaceFileWithSystemDefault} /></div>;

    }

    if (previewMode === "chat") {
      return <div className="side-chat-view"><div className="side-chat-messages">{latestAssistantMessage ? <p>{latestAssistantMessage}</p> : null}</div><div className="side-chat-composer"><textarea value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="要求后续变更" /><button type="button" disabled={!question.trim() || isAskingModel} onClick={() => void askModel()}>↑</button></div></div>;
    }

    return (
      <div className="preview-launcher">
        <button type="button" onClick={() => setPreviewMode("review")}>
          <SidebarIcon name="archive" /><span>审查</span><kbd>Ctrl+Shift+G</kbd>
        </button>
        <button type="button" onClick={() => setPreviewMode("terminal")}>
          <SidebarIcon name="terminal" /><span>终端</span><kbd>Ctrl+`</kbd>
        </button>
        <button type="button" onClick={() => setPreviewMode("browser")}>
          <span className="browser-glyph">◎</span><span>浏览器</span><kbd>Ctrl+T</kbd>
        </button>
        <button type="button" onClick={() => setPreviewMode("files")}>
          <SidebarIcon name="folder" /><span>文件</span><kbd>Ctrl+P</kbd>
        </button>
        <button type="button" onClick={() => setPreviewMode("chat")}>
          <SidebarIcon name="chat" /><span>侧边聊天</span><kbd>Ctrl+Alt+S</kbd>
        </button>
      </div>
    );
  }

  function handleTogglePreviewPanel() {
    if (previewPlacement === "hidden") {
      setPreviewMode("files");
      setPreviewPlacement("side");
      if (api) void api.queueWorkspaceScan();
      return;
    }
    setPreviewPlacement("hidden");
  }

  function handleTogglePreviewExpanded() {
    if (previewPlacement === "center") {
      setPreviewPlacement("side");
      return;
    }

    setPreviewPlacement("center");
  }

  function PreviewExpandGlyph({ expanded }: { expanded: boolean }) {
    return <SidebarIcon name={expanded ? "minimize" : "maximize"} />;
  }

  function PreviewPanelGlyph({ visible }: { visible: boolean }) {
    return <span className={visible ? "preview-panel-glyph visible" : "preview-panel-glyph hidden"}><SidebarIcon name="panel-right" /></span>;
  }

  function SystemToolIcon({ toolId }: { toolId: string }) {
    if (toolId === "finder") {
      return <span className="system-tool-logo file-explorer" aria-hidden="true"><i /></span>;
    }
    if (toolId === "terminal") {
      return <span className="system-tool-logo terminal" aria-hidden="true">›_</span>;
    }
    if (toolId === "git-bash") {
      return <span className="system-tool-logo git-bash" aria-hidden="true">◆</span>;
    }
    if (toolId === "idea") {
      return <span className="system-tool-logo jetbrains idea" aria-hidden="true">IJ</span>;
    }
    if (toolId === "pycharm") {
      return <span className="system-tool-logo jetbrains pycharm" aria-hidden="true">PC</span>;
    }
    const badges: Record<string, { className: string; text: string }> = {
      word: { className: "office word", text: "W" },
      excel: { className: "office excel", text: "X" },
      powerpoint: { className: "office powerpoint", text: "P" },
      outlook: { className: "office outlook", text: "O" },
      "wps-writer": { className: "office wps", text: "W" },
      "wps-et": { className: "office wps", text: "E" },
      "wps-wpp": { className: "office wps", text: "P" },
      acrobat: { className: "office acrobat", text: "A" },
      notepad: { className: "office notepad", text: "N" },
      notepadpp: { className: "office notepad", text: "N+" },
      chrome: { className: "office chrome", text: "G" },
      edge: { className: "office edge", text: "e" }
    };
    const badge = badges[toolId];
    if (badge) {
      return <span className={`system-tool-logo ${badge.className}`} aria-hidden="true">{badge.text}</span>;
    }
    return <span className="system-tool-logo visual-studio" aria-hidden="true">∞</span>;
  }

  function renderPreviewHeaderActions(context: "sidebar" | "expanded" | "topbar") {
    const previewVisible = previewPlacement !== "hidden";
    const previewCentered = previewPlacement === "center";

    return (
      <div className={`preview-header-actions ${context}`} aria-label="工作区操作">
        {context === "topbar" ? (
          <>
            <div className="preview-action-popover-wrap">
              <button
                className="preview-open-location-button"
                type="button"
                title="选择打开位置"
                aria-label="选择打开位置"
                aria-expanded={showOpenLocationMenu}
                onClick={() => {
                  setShowOpenLocationMenu((current) => !current);
                  setShowWorkspaceStatusMenu(false);
                }}
              >
                <SidebarIcon name="external-link" />
                <span className="preview-open-location-label">打开位置</span>
                <span className="dropdown-chevron" aria-hidden="true"><SidebarIcon name="chevron-down" /></span>
              </button>
              {showOpenLocationMenu ? (
                <div className="preview-action-menu open-location-menu">
                  {systemTools.map((tool) => (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={async () => {
                        setShowOpenLocationMenu(false);
                        if (!api || !selectedWorkspace) return;
                        const result = await api.openSystemTool({
                          toolId: tool.id,
                          workspaceId: selectedWorkspace.id
                        });
                        setChatStatus(result.detail);
                      }}
                    >
                      <SystemToolIcon toolId={tool.id} />
                      {tool.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
            <div className="preview-action-popover-wrap">
              <button
                className="preview-icon-button workspace-status-button"
                type="button"
                title="工作区状态"
                aria-label="工作区状态"
                aria-expanded={showWorkspaceStatusMenu}
                onClick={() => {
                  setShowWorkspaceStatusMenu((current) => {
                    if (!current) void refreshWorkspaceHeaderStatus();
                    return !current;
                  });
                  setShowOpenLocationMenu(false);
                }}
              >
                <SidebarIcon name="sliders" />
              </button>
              {showWorkspaceStatusMenu ? (
                <div className="preview-action-menu workspace-status-menu">
                  <div className="workspace-status-heading">
                    <strong>环境信息</strong>
                    <button type="button" aria-label="打开环境设置" onClick={() => { setShowWorkspaceStatusMenu(false); setActiveFeature("settings"); setActiveSettingsSection("environment"); }}>＋</button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowWorkspaceStatusMenu(false);
                      setPreviewMode("review");
                      setPreviewPlacement("center");
                    }}
                  >
                    <SidebarIcon name="archive" /><span>变更</span><em className="change-counts">+{workspaceHeaderStatus.additions} −{workspaceHeaderStatus.deletions}</em>
                  </button>
                  <button type="button" className={workspaceStatusSubmenu === "local" ? "active" : ""} onClick={() => void openWorkspaceStatusSubmenu("local")}>
                    <SidebarIcon name="computer" /><span>本地</span><strong><SidebarIcon name="chevron-down" /></strong>
                  </button>
                  {workspaceHeaderStatus.branch ? (
                  <button type="button" className={workspaceStatusSubmenu === "branch" ? "active" : ""} onClick={() => void openWorkspaceStatusSubmenu("branch")}>
                    <SidebarIcon name="branch" /><span>{workspaceHeaderStatus.branch}</span><strong><SidebarIcon name="chevron-down" /></strong>
                  </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={async () => {
                      setShowWorkspaceStatusMenu(false); setPreviewMode("terminal"); setPreviewPlacement("side");
                      if (api) void api.writeTerminalInput("git status --short --branch\n");
                    }}
                  >
                    <span className="commit-glyph" /><span>提交或推送</span>
                  </button>
                  <div className={workspaceHeaderStatus.githubCliAvailable ? "" : "disabled"}>
                    <span className="github-glyph">●</span>
                    <span>{workspaceHeaderStatus.githubCliAvailable ? "GitHub CLI 可用" : "GitHub CLI 不可用"}</span>
                  </div>
                  <div className="workspace-status-section-label">侧边聊天</div>
                  <button type="button" onClick={() => { setShowWorkspaceStatusMenu(false); setPreviewMode("chat"); setPreviewPlacement("side"); }}><SidebarIcon name="chat" /><span>侧边聊天</span></button>
                  <div className="workspace-status-source"><small>来源</small><span>◎</span></div>

                  {workspaceStatusSubmenu === "local" ? (
                    <div className="workspace-status-submenu local-status-submenu">
                      <span className="workspace-status-subtitle">继续使用</span>
                      <button type="button"><SidebarIcon name="computer" /><span>在本地处理</span><strong>✓</strong></button>
                      <button type="button" onClick={() => void api?.openBrowserPreview()}><span>◉</span><span>关联 NewBrain web</span><strong>↗</strong></button>
                      <button type="button" disabled><span>☁</span><span>发送至云端</span></button>
                      <div className="thread-context-divider" />
                      <button type="button" onClick={() => { setActiveFeature("settings"); setActiveSettingsSection("billing"); setShowWorkspaceStatusMenu(false); }}><span>◔</span><span>剩余用量 {workspaceUsageRemaining == null ? "--" : `${workspaceUsageRemaining}%`}</span><strong>›</strong></button>
                      <div className="thread-context-divider" />
                      <button type="button" onClick={async () => { if (!api || !selectedWorkspace) return; const result = await api.createWorkspaceWorktree({ workspaceId: selectedWorkspace.id }); setChatStatus(result.detail); }}><SidebarIcon name="git-worktree" /><span>工作树</span></button>
                    </div>
                  ) : null}

                  {workspaceStatusSubmenu === "branch" ? (
                    <div className="workspace-status-submenu branch-status-submenu">
                      <label>⌕<input value={branchSearch} onChange={(event) => setBranchSearch(event.target.value)} placeholder="搜索分支" /></label>
                      <span className="workspace-status-subtitle">{workspaceBranches.current ? `当前分支：${workspaceBranches.current}` : "当前分支：(detached HEAD)"}</span>
                      <div className="branch-status-list">
                        {workspaceBranches.branches.filter((branch) => branch.toLowerCase().includes(branchSearch.toLowerCase())).map((branch) => (
                          <button key={branch} type="button" onClick={async () => { if (!api || !selectedWorkspace || branch === workspaceBranches.current) return; try { const next = await api.switchWorkspaceBranch({ workspaceId: selectedWorkspace.id, branch }); setWorkspaceBranches(next); await refreshWorkspaceHeaderStatus(); setWorkspaceStatusSubmenu(null); } catch (error) { setErrorMessage(error instanceof Error ? error.message : String(error)); } }}><SidebarIcon name="branch" /><span><strong>{branch}</strong>{branch === workspaceBranches.current ? <small>未提交：{workspaceBranches.changedFiles} 个文件</small> : null}</span><em>{branch === workspaceBranches.current ? "✓" : ""}</em></button>
                        ))}
                      </div>
                      <form
                        className="branch-create-form"
                        onSubmit={async (event) => {
                          event.preventDefault();
                          if (!api || !selectedWorkspace) return;
                          const branch = branchCreateName.trim();
                          if (!branch) return;
                          try {
                            const next = await api.switchWorkspaceBranch({ workspaceId: selectedWorkspace.id, branch, create: true });
                            setWorkspaceBranches(next);
                            setBranchCreateName("codex/new-branch");
                            await refreshWorkspaceHeaderStatus();
                            setWorkspaceStatusSubmenu(null);
                          } catch (error) {
                            setErrorMessage(error instanceof Error ? error.message : String(error));
                          }
                        }}
                      >
                        <input
                          value={branchCreateName}
                          onChange={(event) => setBranchCreateName(event.target.value)}
                          placeholder="codex/new-branch"
                          aria-label="新分支名称"
                        />
                        <button type="submit" disabled={!api || !selectedWorkspace || !branchCreateName.trim()}>
                          创建
                        </button>
                      </form>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </>
        ) : previewVisible ? (
          <button
            className="preview-icon-button"
            type="button"
            title={previewCentered ? "缩回侧栏" : "展开预览"}
            aria-label={previewCentered ? "缩回侧栏" : "展开预览"}
            onClick={handleTogglePreviewExpanded}
          >
            <PreviewExpandGlyph expanded={previewCentered} />
          </button>
        ) : null}
        {context !== "topbar" || !previewVisible ? (
          <button
            className="preview-icon-button preview-panel-toggle"
            type="button"
            title={previewVisible ? "隐藏侧栏" : "显示侧栏"}
            aria-label={previewVisible ? "隐藏侧栏" : "显示侧栏"}
            onClick={handleTogglePreviewPanel}
          >
            <PreviewPanelGlyph visible={previewVisible} />
          </button>
        ) : null}
      </div>
    );
  }

  function renderSettingsWorkspace() {
    return (
      <SettingsWorkspace
        authStatus={authStatus}
        setAuthStatus={setAuthStatus}
        setActiveSettingsSection={setActiveSettingsSection}
        activeSettingsSection={activeSettingsSection}
        setActiveFeature={setActiveFeature}
        setPreviewMode={setPreviewMode}
        previewMode={previewMode}
        modelConfig={modelConfig}
        setModelConfig={setModelConfig}
        apiKeyConfigured={apiKeyConfigured}
        isUsingLoginSession={isUsingLoginSession}
        handleLogout={handleLogout}
        isAuthenticated={isAuthenticated}
        displayUserAvatar={displayUserAvatar}
        displayUserName={displayUserName}
        displayUserEmail={displayUserEmail}
        displayUserPlan={displayUserPlan}
        displayUserNickname={displayUserNickname}
        displayUserBadges={displayUserBadges}
        accountProfile={accountProfile}
        onAccountProfileChange={setAccountProfile}
        desktopPreferences={desktopPreferences}
        saveDesktopPreferences={saveDesktopPreferences}
        setDesktopPreferences={setDesktopPreferences}
        setChatUsesProject={setChatUsesProject}
        setComposerPermission={setComposerPermission}
        isComposingNewThread={isComposingNewThread}
        newThreadScope={newThreadScope}
        environmentEnvText={environmentEnvText}
        setEnvironmentEnvText={setEnvironmentEnvText}
        formatEnvText={formatEnvText}
        mcpServers={mcpServers}
        mcpDraft={mcpDraft}
        setMcpDraft={setMcpDraft}
        editingMcpId={editingMcpId}
        saveModelConfig={saveModelConfig}
        saveMcpServers={saveMcpServers}
        resetMcpDraft={resetMcpDraft}
        handleSaveMcpServer={handleSaveMcpServer}
        loadMcpDraft={loadMcpDraft}
        handleDeleteMcpServer={handleDeleteMcpServer}
        handleToggleMcpServer={handleToggleMcpServer}
        handleTestMcpServer={handleTestMcpServer}
        handleStartMcpServer={handleStartMcpServer}
        handleStopMcpServer={handleStopMcpServer}
        handleLoadMcpLogs={handleLoadMcpLogs}
        handleClearMcpLogs={handleClearMcpLogs}
        handleInspectMcpServer={handleInspectMcpServer}
        testingMcpId={testingMcpId}
        mcpHealth={mcpHealth}
        mcpLogs={mcpLogs}
        expandedMcpLogId={expandedMcpLogId}
        setExpandedMcpLogId={setExpandedMcpLogId}
        mcpInspection={mcpInspection}
        systemTools={systemTools}
        setSystemTools={setSystemTools}
        api={api}
        runAction={runAction}
        archivedThreads={archivedThreads}
        workspaceCatalog={safeWorkspaceCatalog}
        addExistingProject={addExistingProject}
        selectedWorkspace={selectedWorkspace}
        setSelectedWorkspaceId={setSelectedWorkspaceId}
        setSelectedThreadId={setSelectedThreadId}
        setArchivedThreadIds={setArchivedThreadIds}
        deleteThread={deleteThread}
        setWorkspaceCatalog={setWorkspaceCatalog}
        renderFeaturePanel={renderFeaturePanel}
        SettingsNavIcon={SettingsNavIcon}
        SettingsSwitch={SettingsSwitch}
        writeClipboard={writeClipboard}
        shellCommand={shellCommand}
        setShellCommand={setShellCommand}
        bootstrapState={bootstrapState}
        snapshot={snapshot}
        desktopBootstrapStatus={desktopBootstrapStatus}
        setChatStatus={setChatStatus}
        setErrorMessage={setErrorMessage}
        appUpdateStatus={appUpdateStatus}
        appUpdateBusy={appUpdateBusy}
        startDesktopAppUpdate={startDesktopAppUpdate}
        applyDesktopAppUpdate={applyDesktopAppUpdate}
        skipDesktopAppUpdate={skipDesktopAppUpdate}
      />
    );
  }

  if (authStatus.loading) {
    return <AuthLoadingScreen bootstrapState={bootstrapState} errorMessage={errorMessage} />;
  }

  function renderWorkspaceModules() {
    return (
      <WorkspaceModules
        WorkspaceTree={WorkspaceTree}
        isSettingsFeature={isSettingsFeature}
        activeFeature={activeFeature}
        setActiveFeature={setActiveFeature}
        featureItems={featureItems}
        showsFeaturePanel={showsFeaturePanel}
        activeFeatureItem={activeFeatureItem}
        renderFeaturePanel={renderFeaturePanel}
        projectsCollapsed={projectsCollapsed}
        setProjectsCollapsed={setProjectsCollapsed}
        workspaceCatalog={safeWorkspaceCatalog}
        setWorkspaceCatalog={setWorkspaceCatalog}
        expandedWorkspaceIds={expandedWorkspaceIds}
        setExpandedWorkspaceIds={setExpandedWorkspaceIds}
        sortProjectsAscending={sortProjectsAscending}
        setSortProjectsAscending={setSortProjectsAscending}
        showAddWorkspacePanel={showAddWorkspacePanel}
        setShowAddWorkspacePanel={setShowAddWorkspacePanel}
        newWorkspaceName={newWorkspaceName}
        setNewWorkspaceName={setNewWorkspaceName}
        newWorkspacePath={newWorkspacePath}
        setNewWorkspacePath={setNewWorkspacePath}
        api={api}
        createWorkspace={createWorkspace}
        createBlankProject={createBlankProject}
        addExistingProject={addExistingProject}
        visibleWorkspaceCatalog={visibleWorkspaceCatalog}
        selectedWorkspace={selectedWorkspace}
        selectedWorkspaceId={selectedWorkspaceId}
        selectedThreadId={selectedThreadId}
        updateThreadMessages={updateThreadMessages}
        workspaceHeaderStatus={workspaceHeaderStatus}
        snapshot={snapshot}
        setSnapshot={setSnapshot}
        syncSnapshot={syncSnapshot}
        expandedThreadListWorkspaceIds={expandedThreadListWorkspaceIds}
        setExpandedThreadListWorkspaceIds={setExpandedThreadListWorkspaceIds}
        sortThreadsForMenu={sortThreadsForMenu}
        setSelectedWorkspaceId={setSelectedWorkspaceId}
        setSelectedThreadId={setSelectedThreadId}
        selectWorkspaceThread={selectWorkspaceThread}
        setUnreadThreadIds={setUnreadThreadIds}
        pinnedThreadIds={pinnedThreadIds}
        unreadThreadIds={unreadThreadIds}
        setThreadContextMenu={setThreadContextMenu}
        handleThreadMenuAction={handleThreadMenuAction}
        showRenameThreadDialog={showRenameThreadDialog}
        setShowRenameThreadDialog={setShowRenameThreadDialog}
        editingThreadTitle={editingThreadTitle}
        setEditingThreadTitle={setEditingThreadTitle}
        renameThread={renameThread}
        formatRelativeTimeLabel={formatRelativeTimeLabel}
        formatSearchKind={formatSearchKind}
        reviewDrawerOpen={reviewDrawerOpen}
        setReviewDrawerOpen={setReviewDrawerOpen}
        treeNodes={treeNodes}
        expandedPaths={expandedPaths}
        activeTreePath={activeTreePath}
        searchFilePreview={searchFilePreview}
        setSearchFilePreview={setSearchFilePreview}
        setExpandedPaths={setExpandedPaths}
        setActiveTreePath={setActiveTreePath}
        setPatchForm={setPatchForm}
        setPreviewMode={setPreviewMode}
        previewMode={previewMode}
        runAction={runAction}
        displayUserAvatar={displayUserAvatar}
        displayUserName={displayUserName}
        displayUserPlan={displayUserPlan}
        displayUserNickname={displayUserNickname}
        displayUserBadges={displayUserBadges}
        accountProfile={accountProfile}
        setAuthStatus={setAuthStatus}
        onAccountProfileChange={setAccountProfile}
        showAccountMenu={showAccountMenu}
        setShowAccountMenu={setShowAccountMenu}
        setActiveSettingsSection={setActiveSettingsSection}
        handleLogout={handleLogout}
        appUpdateStatus={appUpdateStatus}
        appUpdateBusy={appUpdateBusy}
        appUpdateProgress={appUpdateProgress}
        appUpdateDiscoverOpen={appUpdateDiscoverOpen}
        appUpdateApplied={appUpdateApplied}
        appUpdateAppliedHydrated={appUpdateAppliedHydrated}
        startDesktopAppUpdate={startDesktopAppUpdate}
        applyDesktopAppUpdate={applyDesktopAppUpdate}
        skipDesktopAppUpdate={skipDesktopAppUpdate}
        dismissAppUpdateProgress={dismissAppUpdateProgress}
        dismissAppUpdateDiscover={dismissAppUpdateDiscover}
        dismissAppliedAppUpdate={dismissAppliedAppUpdate}
        title={title}
        previewPlacement={previewPlacement}
        setPreviewPlacement={setPreviewPlacement}
        renderPreviewHeaderActions={renderPreviewHeaderActions}
        errorMessage={errorMessage}
        setErrorMessage={setErrorMessage}
        conversationTurns={conversationTurns}
        writeClipboard={writeClipboard}
        setQuestion={setQuestion}
        setChatMessages={setChatMessages}
        composerImages={composerImages}
        setComposerImages={setComposerImages}
        queuedComposerDrafts={queuedComposerDrafts}
        setComposerQueue={setComposerQueue}
        queuedComposerDraftsRef={queuedComposerDraftsRef}
        questionRef={questionRef}
        usageExceptionFeedbackPreview={usageExceptionFeedbackPreview}
        usageExceptionFeedbackBusy={usageExceptionFeedbackBusy}
        cancelUsageExceptionFeedback={cancelUsageExceptionFeedback}
        confirmUsageExceptionFeedback={confirmUsageExceptionFeedback}
        reportGenerationFailureFeedback={reportGenerationFailureFeedback}
        timelineItems={timelineItems}
        assistantActivities={assistantActivities}
        assistantStartedAt={assistantStartedAt}
        lastAssistantElapsedSeconds={lastAssistantElapsedSeconds}
        selectedThread={selectedThread}
        activeThreadIds={Array.from(activeThreadRequestsRef.current.keys())}
        activeThreadRequestIds={activeThreadRequestIds}
        liveModelContent={liveModelContent}
        liveReasoningSummaries={liveReasoningSummaries}
        settleApprovalRequest={settleApprovalRequest}
        settleLiveApprovalActivities={settleLiveApprovalActivities}
        releaseInactiveModelRequest={releaseInactiveModelRequest}

        forkCurrentAnswer={forkCurrentAnswer}
        selectedComposerTools={selectedComposerTools}
        setSelectedComposerTools={setSelectedComposerTools}
        selectedComposerSkill={selectedComposerSkill}
        setSelectedComposerSkill={setSelectedComposerSkill}
        bindThreadComposerSkill={bindThreadComposerSkill}
        composerSkillContext={composerSkillContext}
        setComposerSkillContext={setComposerSkillContext}
        composerModes={composerModes}
        setComposerModes={setComposerModes}
        handleRemoveComposerTool={handleRemoveComposerTool}
        renderComposerToolFields={renderComposerToolFields}
        question={question}
        isAskingModel={isCurrentThreadAskingModel}
        isGlobalModelBusy={isCurrentThreadAskingModel}
        composerPermission={composerPermission}
        setComposerPermission={setComposerPermission}
        composerWorkspaceContext={composerWorkspaceContext}
        setComposerWorkspaceContext={setComposerWorkspaceContext}
        setShowMcpToolPicker={setShowMcpToolPicker}
        showMcpToolPicker={showMcpToolPicker}
        mcpDiscoveredTools={mcpDiscoveredTools}
        mcpServers={mcpServers}
        mcpDraft={mcpDraft}
        setMcpDraft={setMcpDraft}
        editingMcpId={editingMcpId}
        mcpHealth={mcpHealth}
        mcpInspection={mcpInspection}
        testingMcpId={testingMcpId}
        resetMcpDraft={resetMcpDraft}
        loadMcpDraft={loadMcpDraft}
        handleSaveMcpServer={handleSaveMcpServer}
        handleDeleteMcpServer={handleDeleteMcpServer}
        handleToggleMcpServer={handleToggleMcpServer}
        handleTestMcpServer={handleTestMcpServer}
        handleInspectMcpServer={handleInspectMcpServer}
        handleInsertMcpTool={handleInsertMcpTool}
        modelConfig={modelConfig}
        setModelConfig={setModelConfig}
        askModel={askModel}
        generationFailure={generationFailure}
        setGenerationFailure={setGenerationFailure}
        cancelCurrentModelRequest={cancelCurrentModelRequest}
        shellCommand={shellCommand}
        setShellCommand={setShellCommand}
        chatStatus={chatStatus}
        setChatStatus={setChatStatus}
        renderPreviewPanel={renderPreviewPanel}
        renderSettingsWorkspace={renderSettingsWorkspace}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        searchResults={searchResults}
        showSearchDialog={showSearchDialog}
        setShowSearchDialog={setShowSearchDialog}
        isComposingNewThread={isComposingNewThread}
        setIsComposingNewThread={setIsComposingNewThread}
        newThreadScope={newThreadScope}
        setNewThreadScope={setNewThreadScope}
        chatUsesProject={chatUsesProject}
        setChatUsesProject={setChatUsesProject}
        desktopPreferences={desktopPreferences}
        saveDesktopPreferences={saveDesktopPreferences}
        featureConfig={featureConfig}
        setFeatureConfig={setFeatureConfig}
        skillDraft={skillDraft}
        setSkillDraft={setSkillDraft}
        pluginDraft={pluginDraft}
        setPluginDraft={setPluginDraft}
        automationDraft={automationDraft}
        setAutomationDraft={setAutomationDraft}
        resetFeatureDraft={resetFeatureDraft}
        loadFeatureDraft={loadFeatureDraft}
        saveFeature={saveFeature}
        editingFeatureId={editingFeatureId}
      />
    );
  }

  if (!isAuthenticated) {
    return (
      <LoginScreen
        agreementDialog={agreementDialog}
        authStatus={authStatus}
        errorMessage={errorMessage}
        isSendingLoginCode={isSendingLoginCode}
        isSubmittingLogin={isSubmittingLogin}
        loginCodeCooldownSeconds={loginCodeCooldownSeconds}
        loginForm={loginForm}
        onLoginSubmit={(agreementChecked, emailAuthMode) =>
          handleLoginSubmit(agreementChecked, emailAuthMode)
        }
        onAlipayQrLogin={() => void handleAlipayQrLogin()}
        onSendLoginCode={() => void handleSendLoginCode()}
        setAgreementDialog={setAgreementDialog}
        setLoginForm={handleLoginFormChange}
      />
    );
  }

  return (
      <AppShell
        activeThread={
        selectedWorkspace && selectedThread && !isComposingStandaloneChat
          ? { workspaceId: selectedWorkspace.id, threadId: selectedThread.id }
          : undefined
      }
      onNavigateThread={(workspaceId, threadId) => {
        setIsComposingNewThread(false);
        setActiveFeature("new-chat");
        setPreviewPlacement("hidden");
        setSelectedWorkspaceId(workspaceId);
        setSelectedThreadId(threadId);
      }}
      menu={
        <ThreadContextMenu
          menu={threadContextMenu}
          pinnedThreadIds={pinnedThreadIds}
          unreadThreadIds={unreadThreadIds}
          onAction={(action, workspace, thread) => void handleThreadMenuAction(action, workspace, thread)}
        />
      }
    >
      <div className={`workspace-frame${isSettingsFeature ? " settings-mode" : ""}${!isSettingsFeature && (previewPlacement === "hidden" || isFullPageFeature) ? " preview-hidden" : ""}${!isSettingsFeature && !isFullPageFeature && previewPlacement === "center" ? " preview-centered" : ""}${!isSettingsFeature && previewPlacement === "side" && searchFilePreview ? " artifact-workbench" : ""}`}>
        {renderWorkspaceModules()}
      </div>
    </AppShell>
  );

}
