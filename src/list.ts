import type { Messages } from './i18n'

export type Item = { id: string; text: string; done?: boolean; note?: string; prompt?: string }
export type Section = { title: string; startable?: boolean; items: Item[] }
/** 點項目文字時送進哪個對話：先找這個對話，找不到就找同一個工作區裡最近用過的對話。 */
export type Target = { sessionId: string; workspace: string }
export type Checklist = { updated: string; target: Target; sections: Section[] }

/** 使用者自己的清單放在家目錄底下的這個位置；外掛資料夾裡只有範例。 */
export const LIST_FOLDER = '.work-checklist'
export const LIST_FILE = 'list.json'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(value: unknown, where: string): string {
  if (typeof value !== 'string' || value === '') throw new Error(where)
  return value
}

function optionalText(value: unknown, where: string): string | undefined {
  if (value !== undefined && typeof value !== 'string') throw new Error(where)
  return value
}

function optionalFlag(value: unknown, where: string): boolean | undefined {
  if (value !== undefined && typeof value !== 'boolean') throw new Error(where)
  return value
}

/**
 * 檢查清單檔讀進來的內容，只留認得的欄位。格式不對就丟出錯誤，訊息是出問題的位置，
 * 例如 `sections[1].items[3].id`；代號重複時是 `sections[1].items[3].id (c2)`。
 */
export function parseChecklist(value: unknown): Checklist {
  if (!isRecord(value)) throw new Error('(root)')
  if (!isRecord(value.target)) throw new Error('target')
  if (!Array.isArray(value.sections)) throw new Error('sections')
  const seen = new Set<string>()
  const sections = value.sections.map((section: unknown, s): Section => {
    const at = `sections[${s}]`
    if (!isRecord(section)) throw new Error(at)
    if (!Array.isArray(section.items)) throw new Error(`${at}.items`)
    const items = section.items.map((item: unknown, i): Item => {
      const here = `${at}.items[${i}]`
      if (!isRecord(item)) throw new Error(here)
      const id = text(item.id, `${here}.id`)
      if (seen.has(id)) throw new Error(`${here}.id (${id})`)
      seen.add(id)
      const parsed: Item = { id, text: text(item.text, `${here}.text`) }
      const done = optionalFlag(item.done, `${here}.done`)
      const note = optionalText(item.note, `${here}.note`)
      const prompt = optionalText(item.prompt, `${here}.prompt`)
      if (done) parsed.done = true
      if (note) parsed.note = note
      if (prompt) parsed.prompt = prompt
      return parsed
    })
    const parsed: Section = { title: text(section.title, `${at}.title`), items }
    if (optionalFlag(section.startable, `${at}.startable`)) parsed.startable = true
    return parsed
  })
  return {
    updated: text(value.updated, 'updated'),
    target: {
      sessionId: optionalText(value.target.sessionId, 'target.sessionId') ?? '',
      workspace: text(value.target.workspace, 'target.workspace'),
    },
    sections,
  }
}

/** 把清單檔的文字轉成清單；讀不懂時丟出使用者看得懂的錯誤（用 text 的語言）。 */
export function readChecklist(raw: string, path: string, text: Messages): Checklist {
  let value: unknown
  try {
    // 有些編輯器存檔會在最前面加 BOM，JSON.parse 不吃。
    value = JSON.parse(raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw)
  } catch (error) {
    throw new Error(text.listNotJson(path, error instanceof Error ? error.message : String(error)))
  }
  try {
    return parseChecklist(value)
  } catch (error) {
    throw new Error(text.listInvalid(path, error instanceof Error ? error.message : String(error)))
  }
}
