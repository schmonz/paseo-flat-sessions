Flat Sessions puts sessions from connected Paseo hosts in one sidebar. Sessions
waiting for a permission or an answer appear first. Within each group the local
host comes first when identified, followed by the other hosts in name order.
Sessions on each host are sorted by project and title. Project labels omit a leading `mavergreen-` prefix.

Choose **Flat Sessions** in the sidebar settings or use **Toggle Flat Sessions
sidebar** in the Command Center. Background agents and subagents sharing their
parent’s workspace are hidden.

The view reads session and workspace details from Paseo. To spot unanswered
questions it checks up to 20 recent timeline entries for each eligible session.
It looks for English prompts and question marks, so it can miss requests or
flag a rhetorical question. The plugin runs in the client and sends no data
to a separate service.
