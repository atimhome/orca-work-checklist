export type AgentRow = {
  orcaSessionId?: string | null
  kind?: string
  workspace?: string
  title?: string | null
  updatedAt?: number
}

export type Chat = { sessionId: string; title: string }

export type InstalledAgent = { id?: string; default?: boolean }

/** 另開新 agent 時啟動哪一種：使用者在 Orca 設成預設的那個，沒有預設就用第一個裝好的。 */
export function pickAgent(installed: readonly InstalledAgent[]): string | null {
  const usable = installed.filter((agent) => typeof agent.id === 'string' && agent.id !== '')
  return (usable.find((agent) => agent.default) ?? usable[0])?.id ?? null
}

/** 先找指定的對話；不在了就找同一個工作區裡最近用過的對話（機器人群組的座位不算）。 */
export function pickChat(agents: readonly AgentRow[], sessionId: string, workspace: string): Chat | null {
  const chats = agents.filter((agent) => agent.kind === 'chat' && typeof agent.orcaSessionId === 'string')
  const picked =
    chats.find((agent) => agent.orcaSessionId === sessionId) ??
    chats
      .filter((agent) => agent.workspace === workspace && !agent.orcaSessionId!.startsWith('bot-'))
      .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))[0]
  return picked ? { sessionId: picked.orcaSessionId!, title: picked.title || picked.workspace || '' } : null
}
