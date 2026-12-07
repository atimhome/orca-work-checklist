import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { OrcaWorkerApi } from 'orca/worker'
import { pickAgent, pickChat, type AgentRow, type InstalledAgent } from './chat'
import { messages } from './i18n'
import { LIST_FILE, LIST_FOLDER, readChecklist } from './list'
import './protocol'

const CHECKS = 'checks'
const REMOVED = 'removed'

type OrcaAnswer<Result> = { ok?: boolean; result?: Result; error?: { message?: string } }

// 外掛的主機 API 沒有「送訊息進對話」的方法，只有 orca 指令有，所以由背景程式呼叫 orca 指令。
// 背景程式是以 ELECTRON_RUN_AS_NODE 啟動的 Orca.exe，工作目錄在安裝資料夾：直接叫 orca 會跑到 Orca.exe 本身，
// 所以用完整路徑，並且不把 ELECTRON_RUN_AS_NODE 傳下去。
function runOrca<Result>(args: readonly string[], noAnswer: string, timeout = 20000): Promise<OrcaAnswer<Result>> {
  const cli = `${process.resourcesPath}/bin/orca.exe`
  const { ELECTRON_RUN_AS_NODE: _runAsNode, ...env } = process.env
  return new Promise((resolve, reject) => {
    execFile(cli, args, { encoding: 'utf8', windowsHide: true, timeout, maxBuffer: 8 * 1024 * 1024, env }, (error, stdout, stderr) => {
      let answer: OrcaAnswer<Result> | null = null
      try {
        answer = JSON.parse(stdout)
      } catch {
        answer = null
      }
      if (answer?.ok) resolve(answer)
      else reject(new Error((answer?.error?.message || stderr || error?.message || noAnswer).trim().slice(0, 300)))
    })
  })
}

export default function activate(orca: OrcaWorkerApi): void {
  orca.panels.handle('list.get', async (input) => {
    const text = messages[input?.language ?? 'zh-TW']
    const path = join(homedir(), LIST_FOLDER, LIST_FILE)
    let raw: string
    try {
      raw = await readFile(path, 'utf8')
    } catch (error) {
      if ((error as { code?: string }).code === 'ENOENT') return { path, list: null }
      throw new Error(text.listUnreadable(path, error instanceof Error ? error.message : String(error)))
    }
    return { path, list: readChecklist(raw, path, text) }
  })

  orca.panels.handle('chat.send', async ({ prompt, sessionId, workspace, dryRun, newAgent, language }) => {
    const text = messages[language ?? 'zh-TW']
    if (newAgent) {
      const installed = await runOrca<{ agents?: InstalledAgent[] }>(['agent', 'installed', '--json'], text.noAnswer)
      const agent = pickAgent(installed.result?.agents ?? [])
      if (!agent) throw new Error(text.noAgent)
      if (dryRun) return { title: workspace, sent: false, agent }
      // 啟動要等 agent 起來才回應，比送訊息久。
      await runOrca(['agent', 'launch', '--agent', agent, '--worktree', `name:${workspace}`, '--prompt', prompt, '--json'], text.noAnswer, 90000)
      orca.log(`已在工作區「${workspace}」另開 ${agent} 來做：${prompt}`)
      return { title: workspace, sent: true, agent }
    }
    const listed = await runOrca<{ agents?: AgentRow[] }>(['agent', 'list', '--json'], text.noAnswer)
    const chat = pickChat(listed.result?.agents ?? [], sessionId, workspace)
    if (!chat) throw new Error(text.noChat(workspace))
    if (dryRun) return { ...chat, sent: false }
    await runOrca(['agent', 'send', '--id', `orca_session_id:${chat.sessionId}`, '--text', prompt, '--json'], text.noAnswer)
    orca.log(`已送進對話「${chat.title}」：${prompt}`)
    return { ...chat, sent: true }
  })

  orca.panels.handle('checks.get', async () => {
    const stored = await orca.storage.get(CHECKS)
    return stored && typeof stored === 'object' && !Array.isArray(stored) ? (stored as Record<string, boolean>) : {}
  })

  orca.panels.handle('checks.clear', async () => {
    const stored = await orca.storage.get(CHECKS)
    const cleared = stored && typeof stored === 'object' && !Array.isArray(stored) ? Object.keys(stored).length : 0
    await orca.storage.set(CHECKS, {})
    return { cleared }
  })

  const readRemoved = async (): Promise<string[]> => {
    const stored = await orca.storage.get(REMOVED)
    return Array.isArray(stored) ? stored.filter((id): id is string => typeof id === 'string') : []
  }

  orca.panels.handle('removed.get', readRemoved)

  orca.panels.handle('removed.clear', async () => {
    const cleared = (await readRemoved()).length
    await orca.storage.set(REMOVED, [])
    return { cleared }
  })
}
