import {
  atom,
  Badge,
  Box,
  Button,
  Callout,
  Checkbox,
  Collapsible,
  env,
  Heading,
  IconButton,
  List,
  ListItem,
  plugin,
  read,
  Row,
  Select,
  set,
  Spinner,
  Stack,
  storage,
  Switch,
  Text,
  update,
} from 'orca'
import { isLanguageChoice, messages, resolveLanguage, type Language, type LanguageChoice } from './i18n'
import type { Checklist, Item, Section, Target } from './list'
import './protocol'
import { samples } from './sample'

const CHECKS = 'checks'
const REMOVED = 'removed'
const ASSIGN_NEW = 'assignNew'
const LANGUAGE = 'language'

/** 清單從背景程式讀進來；list 是 null 表示使用者還沒有清單檔，畫面改用目前語言的內建範例。 */
type Loaded =
  | { state: 'loading' }
  | { state: 'ready'; list: Checklist | null; path: string }
  | { state: 'failed'; message: string }

const loaded = atom<Loaded>({ state: 'loading' })
// 不用 persist: 'storage' 的 atom：它寫入後的回寫通知會蓋掉緊接著的下一次勾選。
/** 使用者自己改過的勾選；和清單資料不同的才記。存在外掛的儲存區，背景程式也讀得到。 */
const checks = atom<Record<string, boolean>>({})
/** 使用者按 ✕ 移除的項目代號，依移除順序。存在外掛的儲存區；整理清單時才從清單檔刪掉。 */
const removed = atom<string[]>([])
/** 點項目時交給誰：false 照舊送進原本的對話，true 另開一個新的 agent。存在外掛的儲存區。 */
const assignNew = atom(false)
/** 使用者選的介面語言。存在外掛的儲存區。 */
const language = atom<LanguageChoice>('auto')
/** 這次開著面板期間各項目的送出狀態。 */
const sending = atom<Record<string, 'sending' | 'sent' | 'launched'>>({})
const sendError = atom<string | null>(null)

function currentLanguage(): Language {
  return resolveLanguage(read(language), env.locale)
}

function isDone(item: Item, overrides: Record<string, boolean>): boolean {
  return overrides[item.id] ?? item.done === true
}

/** 點這一項的文字要送出的指令；沒有就不能點。 */
export function promptOf(section: Section, item: Item, done: boolean, lang: Language): string | undefined {
  return item.prompt ?? (section.startable && !done ? messages[lang].startPrompt(item.text) : undefined)
}

/** 移除紀錄裡，目前這份清單還有的那些；清單裡已經沒有的代號不算，免得數字和畫面對不上。 */
function removedIn(list: Checklist): string[] {
  const known = new Set(list.sections.flatMap((section) => section.items.map((item) => item.id)))
  return read(removed).filter((id) => known.has(id))
}

async function load(): Promise<void> {
  try {
    const answer = await plugin.request('list.get', { language: currentLanguage() })
    set(loaded, { state: 'ready', list: answer.list, path: answer.path })
  } catch (error) {
    set(loaded, { state: 'failed', message: error instanceof Error ? error.message : String(error) })
  }
}

function toggle(item: Item, checked: boolean): void {
  const next = { ...read(checks) }
  if (checked === (item.done === true)) delete next[item.id]
  else next[item.id] = checked
  set(checks, next)
  void storage.set(CHECKS, next)
}

function setRemoved(next: string[]): void {
  set(removed, next)
  void storage.set(REMOVED, next)
}

function remove(item: Item): void {
  setRemoved([...read(removed).filter((id) => id !== item.id), item.id])
}

function restoreLast(list: Checklist): void {
  setRemoved(removedIn(list).slice(0, -1))
}

function setAssignNew(next: boolean): void {
  set(assignNew, next)
  void storage.set(ASSIGN_NEW, next)
}

function setLanguage(next: string): void {
  if (!isLanguageChoice(next)) return
  set(language, next)
  void storage.set(LANGUAGE, next)
}

async function send(item: Item, prompt: string, target: Target, lang: Language): Promise<void> {
  if (read(sending)[item.id]) return
  const newAgent = read(assignNew)
  set(sendError, null)
  update(sending, (previous) => ({ ...previous, [item.id]: 'sending' as const }))
  try {
    if (newAgent) {
      // 另開 agent 要等它啟動，比送訊息久，所以放寬等待時間。
      await plugin.request('chat.send', { prompt, ...target, newAgent, language: lang }, { timeoutMs: 100000 })
    } else {
      await plugin.request('chat.send', { prompt, ...target, language: lang })
    }
    update(sending, (previous) => ({ ...previous, [item.id]: newAgent ? ('launched' as const) : ('sent' as const) }))
  } catch (error) {
    update(sending, (previous) => {
      const next = { ...previous }
      delete next[item.id]
      return next
    })
    set(sendError, error instanceof Error ? error.message : String(error))
  }
}

export function setup(): void {
  void storage.get(CHECKS).then((stored) => {
    if (stored && typeof stored === 'object' && !Array.isArray(stored)) set(checks, stored as Record<string, boolean>)
  })
  void storage.get(REMOVED).then((stored) => {
    if (Array.isArray(stored)) set(removed, stored.filter((id): id is string => typeof id === 'string'))
  })
  void storage.get(ASSIGN_NEW).then((stored) => {
    if (typeof stored === 'boolean') set(assignNew, stored)
  })
  // 先知道使用者選的語言再讀清單，讀不出來時錯誤訊息才會是對的語言。
  void storage
    .get(LANGUAGE)
    .then((stored) => {
      if (isLanguageChoice(stored)) set(language, stored)
    })
    .finally(() => void load())
}

export default function Panel() {
  const current = read(loaded)
  const choice = read(language)
  const lang = resolveLanguage(choice, env.locale)
  const t = messages[lang]
  const languageMenu = (
    <Select
      label={t.language}
      value={choice}
      options={[
        { value: 'auto', label: t.languageAuto },
        { value: 'zh-TW', label: '繁體中文' },
        { value: 'en', label: 'English' },
      ]}
      onChange={setLanguage}
    />
  )
  const reload = <IconButton icon="refresh" label={t.reload} variant="ghost" size="xs" onPress={load} />
  if (current.state !== 'ready') {
    return (
      <Stack gap="md">
        <Row justify="between" align="center">
          <Heading>{t.heading}</Heading>
          {current.state === 'failed' ? reload : null}
        </Row>
        {current.state === 'loading' ? (
          <Spinner label={t.loading} />
        ) : (
          <Callout tone="danger" title={t.listFailed}>
            <Text size="xs">{current.message}</Text>
          </Callout>
        )}
        {languageMenu}
      </Stack>
    )
  }

  const { path } = current
  const isSample = current.list === null
  const list = current.list ?? samples[lang]
  const overrides = read(checks)
  const states = read(sending)
  const failure = read(sendError)
  const newAgent = read(assignNew)
  const gone = new Set(removedIn(list))
  const shown = list.sections
    .map((section) => ({ ...section, items: section.items.filter((item) => !gone.has(item.id)) }))
    .filter((section) => section.items.length > 0)
  const all = shown.flatMap((section) => section.items)
  const done = all.filter((item) => isDone(item, overrides)).length
  return (
    <Stack gap="md">
      <Row justify="between" align="center">
        <Heading>{t.heading}</Heading>
        <Row align="center" gap="xs">
          <Badge tone={done === all.length ? 'success' : 'accent'}>{t.progress(done, all.length)}</Badge>
          {reload}
        </Row>
      </Row>
      {isSample ? (
        <Callout tone="accent" title={t.sampleTitle}>
          <Text size="xs">{t.sampleHint(path)}</Text>
        </Callout>
      ) : null}
      <Stack gap="xs">
        <Switch label={t.assignNew} checked={newAgent} onChange={setAssignNew} />
        <Text muted size="xs">
          {newAgent ? t.assignNewHint : t.assignExistingHint}
        </Text>
      </Stack>
      {failure ? (
        <Callout tone="danger" title={t.notSent}>
          <Text size="xs">{failure}</Text>
        </Callout>
      ) : null}
      {shown.map((section) => {
        const sectionDone = section.items.filter((item) => isDone(item, overrides)).length
        return (
          <Collapsible
            key={section.title}
            title={t.sectionTitle(section.title, sectionDone, section.items.length)}
            defaultOpen={sectionDone < section.items.length}
          >
            <Stack gap="none">
              {section.items.map((item) => {
                const itemDone = isDone(item, overrides)
                const state = states[item.id]
                const prompt = state ? undefined : promptOf(section, item, itemDone, lang)
                const hints = [
                  item.note,
                  state ? t[state] : undefined,
                  item.id in overrides ? t.changedByYou : undefined,
                ].filter((hint) => hint !== undefined)
                return (
                  <Row key={item.id} align="center" gap="xs">
                    {/* Checkbox 一定要有 label，空字串會被拒絕；文字另外畫才能單獨點，所以這裡給一個空白。 */}
                    <Checkbox label=" " checked={itemDone} onChange={(checked) => toggle(item, checked)} />
                    <Box grow>
                      <List label={item.text}>
                        <ListItem
                          title={item.text}
                          description={hints.length > 0 ? hints.join(t.hintSeparator) : undefined}
                          icon={prompt ? 'play' : state === 'sent' || state === 'launched' ? 'check' : undefined}
                          onPress={prompt ? () => send(item, prompt, list.target, lang) : undefined}
                        />
                      </List>
                    </Box>
                    <IconButton icon="close" label={t.remove} variant="ghost" size="xs" onPress={() => remove(item)} />
                  </Row>
                )
              })}
            </Stack>
          </Collapsible>
        )
      })}
      {gone.size > 0 ? (
        <Row justify="between" align="center" gap="sm">
          <Text muted size="xs">
            {t.removedCount(gone.size)}
          </Text>
          <Button variant="ghost" size="xs" onPress={() => restoreLast(list)}>
            {t.restoreLast}
          </Button>
        </Row>
      ) : null}
      {languageMenu}
      <Text muted size="xs">
        {t.footer(list.updated)}
      </Text>
    </Stack>
  )
}
