import type { PluginClientContext } from "@getpaseo/plugin/client";
import { FlatSessionsView } from "./client/flat-sessions-view";

const VIEW_ID = "flat-sessions";

export default function contribute(client: PluginClientContext) {
  const removeView = client.addSidebarView({
    id: VIEW_ID,
    title: "Flat Sessions",
    description: "Flat list of agent sessions with the ones waiting for your answer first, then in a fixed order.",
    Component: FlatSessionsView,
  });

  const removeCommand = client.addCommandCenterItem({
    id: "toggle-flat-sessions",
    title: "Toggle Flat Sessions sidebar",
    icon: "List",
    context: "global",
    onSelect: async () => {
      await client.sidebarView.toggle(VIEW_ID);
    },
  });

  return () => {
    removeCommand();
    removeView();
  };
}
