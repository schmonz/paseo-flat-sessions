import type { PluginAgentSnapshot, PluginWorkspaceSnapshot } from "@getpaseo/plugin";
import type { AgentRef, PluginSidebarViewProps } from "@getpaseo/plugin/client";
import {
  useAgent,
  useAgents,
  useHosts,
  usePaseo,
  useWorkspace,
  useWorkspaces,
} from "@getpaseo/plugin/client";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { lastMessageAsksUser } from "./asks-user";
import { fetchLocalDesktopServerId, getLocalDesktopHostNames } from "./web";

// A subagent sharing its parent's workspace is part of the parent's session; one in a workspace of its own is a session, as the default sidebar shows it.
function isSession(
  agent: PluginAgentSnapshot,
  workspaceKeyByAgentKey: ReadonlyMap<string, string>,
): boolean {
  if (agent.background) return false;
  if (agent.parentAgent === null) return true;
  return workspaceKeyByAgentKey.get(agent.parentAgent.key) !== agent.workspace.key;
}

function compareNames(a: string, b: string): number {
  return a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });
}

function basename(path: string): string {
  const trimmed = path.replace(/[\\/]+$/, "");
  const index = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
  return index >= 0 ? trimmed.slice(index + 1) : trimmed;
}

function formatRepoName(raw: string): string {
  const trimmed = raw.trim();
  const stripped = trimmed.replace(/^mavergreen-/i, "");
  return stripped || trimmed;
}

function normalizeHostName(name: string): string {
  return name.trim().replace(/\.local$/i, "").toLowerCase();
}

function formatHostLabel(label: string): string {
  return label.trim().replace(/\.local$/i, "");
}

function selectAgent(agent: PluginAgentSnapshot) {
  return {
    title: agent.title,
    status: agent.status,
    backgroundWorkCount: agent.backgroundWork.count,
    requiresAttention: agent.requiresAttention,
    attentionReason: agent.attentionReason,
    cwd: agent.cwd,
    workspace: agent.workspace,
    hostId: agent.hostId,
    idleSince: agent.status === "idle" ? agent.lastActivityAt : null,
  };
}

type SelectedAgent = ReturnType<typeof selectAgent>;

function selectWorkspace(workspace: PluginWorkspaceSnapshot) {
  return {
    projectDisplayName: workspace.projectDisplayName,
    directory: workspace.directory,
    title: workspace.title,
    name: workspace.name,
    indicator: workspace.indicator,
  };
}

// Paseo clears an agent's attention once it is viewed, answered or not, so read the open question itself.
function useNeedsAnswer(
  reference: AgentRef,
  agent: SelectedAgent,
  workspaceNeedsInput: boolean,
  isHostReachable: boolean,
): boolean {
  const paseo = usePaseo();
  const idle = agent.idleSince !== null;
  const mayAsk = idle || workspaceNeedsInput;
  const { data } = useQuery({
    queryKey: [
      "flat-sessions",
      "needs-answer",
      reference.key,
      agent.idleSince,
      agent.requiresAttention,
      workspaceNeedsInput,
    ],
    enabled: mayAsk && isHostReachable,
    staleTime: Infinity,
    gcTime: 0,
    retry: 1,
    // Viewing a session changes the key; keep the answer meanwhile so its row does not jump out of the top group and back.
    placeholderData: (previous: boolean | undefined, previousQuery) =>
      previousQuery?.queryKey[3] === agent.idleSince ? previous : undefined,
    queryFn: async () => {
      const page = await paseo.agents
        .ref(reference)
        .timeline.refetch({ direction: "tail", limit: 20 });
      if ((page.agent?.pendingPermissions?.length ?? 0) > 0) return true;
      return idle && lastMessageAsksUser(page.entries.map((entry) => entry.item));
    },
  });
  if (agent.requiresAttention && agent.attentionReason === "permission") return true;
  return mayAsk && data === true;
}

function getDotStyle(
  agent: SelectedAgent,
  colors: PluginSidebarViewProps["theme"]["colors"],
): { backgroundColor: string; opacity: number } {
  if (agent.status === "error" || (agent.requiresAttention && agent.attentionReason === "error")) {
    return { backgroundColor: colors.statusDanger, opacity: 1 };
  }
  if (
    agent.status === "running" ||
    agent.status === "initializing" ||
    agent.backgroundWorkCount > 0
  ) {
    return { backgroundColor: colors.accent, opacity: 1 };
  }
  if (agent.requiresAttention && agent.attentionReason === "finished") {
    return { backgroundColor: colors.statusSuccess, opacity: 1 };
  }
  return { backgroundColor: colors.foregroundMuted, opacity: 0.4 };
}

function SessionRowContent({
  reference,
  agent,
  hostLabel,
  isLocalHost,
  isHostReachable,
  isSelected,
  onNeedsAnswerChange,
  navigation,
  theme,
  compact,
}: {
  reference: AgentRef;
  agent: SelectedAgent;
  hostLabel: string | null;
  isLocalHost: boolean;
  isHostReachable: boolean;
  isSelected: boolean;
  onNeedsAnswerChange: (agentKey: string, needsAnswer: boolean) => void;
  navigation: PluginSidebarViewProps["navigation"];
  theme: PluginSidebarViewProps["theme"];
  compact: boolean;
}) {
  const workspace = useWorkspace(agent.workspace, selectWorkspace);
  const [hovered, setHovered] = useState(false);
  const needsAnswer = useNeedsAnswer(
    reference,
    agent,
    workspace?.indicator === "needs_input",
    isHostReachable,
  );

  useEffect(() => {
    if (!needsAnswer) return;
    onNeedsAnswerChange(reference.key, true);
    return () => onNeedsAnswerChange(reference.key, false);
  }, [needsAnswer, onNeedsAnswerChange, reference.key]);

  const label = useMemo(() => {
    const agentTitle = agent.title?.trim();
    if (agentTitle) {
      return agentTitle;
    }
    const workspaceTitle = workspace?.title?.trim();
    if (workspaceTitle) {
      return workspaceTitle;
    }
    if (workspace?.name) {
      return workspace.name;
    }
    return basename(agent.cwd) || "Untitled session";
  }, [agent.title, agent.cwd, workspace?.title, workspace?.name]);

  const repoLabel = useMemo(() => {
    const raw =
      workspace?.projectDisplayName?.trim() ||
      basename(workspace?.directory || agent.cwd);
    if (!raw) {
      return null;
    }
    const formatted = formatRepoName(raw);
    if (!formatted || formatted === label || raw === label) {
      return null;
    }
    return formatted;
  }, [workspace?.projectDisplayName, workspace?.directory, agent.cwd, label]);

  const dotStyle = useMemo(() => getDotStyle(agent, theme.colors), [agent, theme.colors]);
  const isHighlighted =
    isSelected ||
    needsAnswer ||
    agent.status === "running" ||
    agent.status === "initializing" ||
    agent.status === "error" ||
    agent.backgroundWorkCount > 0 ||
    agent.requiresAttention;

  const fontSize = theme.fontSize?.sm ?? 12;
  const secondarySize = Math.max(10, fontSize - 1);
  const lineHeight = Math.round(fontSize * 1.35);

  const accessibilityLabel = [
    repoLabel,
    label,
    needsAnswer ? "waiting for your answer" : null,
    hostLabel ? (isHostReachable ? hostLabel : `${hostLabel} (unreachable)`) : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={() => navigation.openAgent(reference)}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        minHeight: compact ? 36 : 28,
        paddingHorizontal: 10,
        paddingVertical: compact ? 8 : 5,
        marginHorizontal: 4,
        borderRadius: 6,
        backgroundColor: isSelected
          ? theme.colors.surface2
          : hovered
            ? theme.colors.surface1
            : "transparent",
      }}
    >
      <View style={{ width: 16, flexShrink: 0, alignItems: "center", justifyContent: "center" }}>
        {needsAnswer ? (
          <View
            style={{
              width: 16,
              height: 16,
              borderRadius: 8,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: theme.colors.statusWarning,
            }}
          >
            <Text
              style={{
                color: theme.colors.surface0,
                fontSize: 12,
                lineHeight: 16,
                fontWeight: "700",
              }}
            >
              ?
            </Text>
          </View>
        ) : (
          <View
            style={{
              width: 7,
              height: 7,
              borderRadius: 3.5,
              backgroundColor: dotStyle.backgroundColor,
              opacity: dotStyle.opacity,
            }}
          />
        )}
      </View>
      <View
        style={{
          flex: 1,
          minWidth: 0,
          flexDirection: "row",
          alignItems: "baseline",
          gap: 6,
        }}
      >
        {repoLabel ? (
          <Text
            numberOfLines={1}
            ellipsizeMode="tail"
            style={{
              flexShrink: 0,
              maxWidth: "32%",
              color: theme.colors.foregroundMuted,
              opacity: 0.65,
              fontSize: secondarySize,
              lineHeight,
              fontWeight: "400",
            }}
          >
            {repoLabel}
          </Text>
        ) : null}
        <Text
          numberOfLines={1}
          ellipsizeMode="tail"
          style={{
            flexShrink: 1,
            color: theme.colors.foreground,
            opacity: isHighlighted ? 1 : 0.78,
            fontSize,
            lineHeight,
            fontWeight: isHighlighted ? "500" : "400",
          }}
        >
          {label}
        </Text>
        {hostLabel ? (
          <Text
            numberOfLines={1}
            ellipsizeMode="tail"
            style={{
              marginLeft: "auto",
              flexShrink: 0,
              maxWidth: "34%",
              color:
                isLocalHost && isHostReachable
                  ? theme.colors.foreground
                  : theme.colors.foregroundMuted,
              opacity: isHostReachable ? (isLocalHost ? 0.9 : 0.55) : 0.45,
              fontSize: secondarySize,
              lineHeight,
              fontWeight: isLocalHost && isHostReachable ? "500" : "400",
              textDecorationLine: isHostReachable ? "none" : "line-through",
            }}
          >
            {hostLabel}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

function SessionRow({
  reference,
  hostLabel,
  isLocalHost,
  isHostReachable,
  isSelected,
  onNeedsAnswerChange,
  navigation,
  theme,
  compact,
}: {
  reference: AgentRef;
  hostLabel: string | null;
  isLocalHost: boolean;
  isHostReachable: boolean;
  isSelected: boolean;
  onNeedsAnswerChange: (agentKey: string, needsAnswer: boolean) => void;
  navigation: PluginSidebarViewProps["navigation"];
  theme: PluginSidebarViewProps["theme"];
  compact: boolean;
}) {
  const agent = useAgent(reference, selectAgent);
  if (!agent) {
    return null;
  }
  return (
    <SessionRowContent
      reference={reference}
      agent={agent}
      hostLabel={hostLabel}
      isLocalHost={isLocalHost}
      isHostReachable={isHostReachable}
      isSelected={isSelected}
      onNeedsAnswerChange={onNeedsAnswerChange}
      navigation={navigation}
      theme={theme}
      compact={compact}
    />
  );
}

export function FlatSessionsView({ active, navigation, theme, layout }: PluginSidebarViewProps) {
  const hosts = useHosts();
  const [localServerId, setLocalServerId] = useState<string | null>(null);

  useEffect(() => {
    let activeEffect = true;
    void fetchLocalDesktopServerId().then((serverId) => {
      if (activeEffect) {
        setLocalServerId(serverId);
      }
    });
    return () => {
      activeEffect = false;
    };
  }, []);

  const localHostNames = useMemo(() => {
    return new Set(getLocalDesktopHostNames().map(normalizeHostName));
  }, []);

  const hostMetaById = useMemo(() => {
    const map = new Map<string, { label: string; isLocal: boolean; isReachable: boolean }>();
    for (const host of hosts) {
      const displayLabel = formatHostLabel(host.label);
      const isLocal =
        (localServerId !== null && host.serverId === localServerId) ||
        localHostNames.has(normalizeHostName(host.label));
      map.set(host.serverId, {
        label: displayLabel,
        isLocal,
        isReachable: host.status === "online",
      });
    }
    return map;
  }, [hosts, localServerId, localHostNames]);

  const workspacesByRepo = useWorkspaces({
    groupBy: (workspace) =>
      formatRepoName(workspace.projectDisplayName?.trim() || basename(workspace.directory)),
  });

  const repoByWorkspaceKey = useMemo(() => {
    const map = new Map<string, string>();
    for (const group of workspacesByRepo) {
      for (const workspaceRef of group.items) {
        map.set(workspaceRef.key, group.key);
      }
    }
    return map;
  }, [workspacesByRepo]);

  const agentsByWorkspace = useAgents({
    groupBy: (agent) => agent.workspace.key,
  });

  const workspaceKeyByAgentKey = useMemo(() => {
    const map = new Map<string, string>();
    for (const group of agentsByWorkspace) {
      for (const agentRef of group.items) {
        map.set(agentRef.key, group.key);
      }
    }
    return map;
  }, [agentsByWorkspace]);

  const where = useCallback(
    (agent: PluginAgentSnapshot) => isSession(agent, workspaceKeyByAgentKey),
    [workspaceKeyByAgentKey],
  );

  const isLocalHostId = useCallback(
    (hostId: string): boolean => {
      return (
        (localServerId !== null && hostId === localServerId) ||
        (hostMetaById.get(hostId)?.isLocal ?? false)
      );
    },
    [hostMetaById, localServerId],
  );

  const orderBy = useCallback(
    (a: PluginAgentSnapshot, b: PluginAgentSnapshot): number => {
      const aLocal = isLocalHostId(a.hostId);
      const bLocal = isLocalHostId(b.hostId);
      if (aLocal !== bLocal) {
        return aLocal ? -1 : 1;
      }
      const hostName = (agent: PluginAgentSnapshot) =>
        hostMetaById.get(agent.hostId)?.label ?? agent.hostId;
      const repo = (agent: PluginAgentSnapshot) =>
        repoByWorkspaceKey.get(agent.workspace.key) ?? formatRepoName(basename(agent.cwd));
      return (
        compareNames(hostName(a), hostName(b)) ||
        compareNames(repo(a), repo(b)) ||
        compareNames(a.title?.trim() ?? "", b.title?.trim() ?? "") ||
        a.id.localeCompare(b.id)
      );
    },
    [hostMetaById, isLocalHostId, repoByWorkspaceKey],
  );

  const agents = useAgents({ where, orderBy });

  // Whether a session needs an answer is only known once its row has read the timeline, so rows report it here.
  const [needsAnswerKeys, setNeedsAnswerKeys] = useState<ReadonlySet<string>>(new Set());
  const onNeedsAnswerChange = useCallback((agentKey: string, needsAnswer: boolean) => {
    setNeedsAnswerKeys((keys) => {
      if (keys.has(agentKey) === needsAnswer) return keys;
      const next = new Set(keys);
      if (needsAnswer) next.add(agentKey);
      else next.delete(agentKey);
      return next;
    });
  }, []);
  const orderedAgents = useMemo(
    () => [
      ...agents.filter((reference) => needsAnswerKeys.has(reference.key)),
      ...agents.filter((reference) => !needsAnswerKeys.has(reference.key)),
    ],
    [agents, needsAnswerKeys],
  );

  if (agents.length === 0) {
    return (
      <View
        style={{
          flex: 1,
          paddingHorizontal: 12,
          paddingVertical: 16,
        }}
      >
        <Text
          style={{
            color: theme.colors.foregroundMuted,
            fontSize: theme.fontSize?.sm ?? 12,
          }}
        >
          No sessions
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingVertical: 4, gap: 1 }}
    >
      {orderedAgents.map((reference) => {
        const hostMeta = hostMetaById.get(reference.hostId);
        return (
          <SessionRow
            key={reference.key}
            reference={reference}
            hostLabel={hostMeta?.label ?? null}
            isLocalHost={hostMeta?.isLocal ?? false}
            isHostReachable={hostMeta?.isReachable ?? false}
            isSelected={active.agent?.key === reference.key}
            onNeedsAnswerChange={onNeedsAnswerChange}
            navigation={navigation}
            theme={theme}
            compact={layout.compact}
          />
        );
      })}
    </ScrollView>
  );
}
