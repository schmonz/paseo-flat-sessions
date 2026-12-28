import { Platform } from "react-native";

type PaseoDesktopBridge = {
  deviceName?: string | null;
  browserHostLabel?: string | null;
  invoke?: (command: string, args?: unknown) => Promise<unknown>;
};

declare const window: { paseoDesktop?: PaseoDesktopBridge } | undefined;

export function getLocalDesktopHostNames(): readonly string[] {
  if (Platform.OS !== "web" || typeof window === "undefined") {
    return [];
  }
  const desktop = window.paseoDesktop;
  if (!desktop) {
    return [];
  }
  const names: string[] = [];
  if (typeof desktop.deviceName === "string" && desktop.deviceName.trim()) {
    names.push(desktop.deviceName.trim());
  }
  if (typeof desktop.browserHostLabel === "string" && desktop.browserHostLabel.trim()) {
    names.push(desktop.browserHostLabel.trim());
  }
  return names;
}

export async function fetchLocalDesktopServerId(): Promise<string | null> {
  if (Platform.OS !== "web" || typeof window === "undefined") {
    return null;
  }
  const invoke = window.paseoDesktop?.invoke;
  if (typeof invoke !== "function") {
    return null;
  }
  try {
    const status = await invoke("desktop_daemon_status");
    if (status && typeof status === "object" && "serverId" in status) {
      const serverId = (status as { serverId?: unknown }).serverId;
      if (typeof serverId === "string" && serverId.trim()) {
        return serverId.trim();
      }
    }
  } catch {
    // Ignore when desktop daemon status is unavailable.
  }
  return null;
}
