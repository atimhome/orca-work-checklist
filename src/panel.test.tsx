import type { JsonValue, PluginRequestOutput } from 'orca'
import { assert, mockHost, mount, test } from 'orca/testing'
import { messages, resolveLanguage, type Language } from './i18n'
import { parseChecklist, readChecklist, type Checklist } from './list'
import * as panel from './panel'
import { samples } from './sample'

// 測試用的主機預設沒有清單檔，所以面板畫的是內建的範例清單（照介面語言選一份）。
const LIST_PATH = 'C:/Users/me/.work-checklist/list.json'

/** 某個語言的範例清單裡，測試會用到的幾樣東西。 */
function fixture(lang: Language) {
  const { sections, target } = samples[lang]
  const all = sections.flatMap((section) => section.items)
  const startable = sections.find((section) => section.startable)!
  return {
    sections,
    target,
    all,
    /** 可開始分區裡還沒完成、沒有自己帶指令的一項。 */
    open: startable.items.find((item) => !item.done && !item.prompt)!,
    /** 已經完成、沒有自己帶指令的一項。 */
    closed: all.find((item) => item.done && !item.prompt)!,
  }
}

const sample = samples['zh-TW']
const { sections, target, all, open, closed } = fixture('zh-TW')
const english = fixture('en')
const doneInData = all.filter((item) => item.done).length
const badge = (done: number) => `完成 ${done}／${all.length}`
const indexOf = (id: string) => all.findIndex((item) => item.id === id)
const startPrompt = `開始做待辦清單的「${open.text}」。`

type View = Awaited<ReturnType<typeof mount>>
type Sent = PluginRequestOutput<'chat.send'>
type Listed = PluginRequestOutput<'list.get'>

/** 假的 Orca 主機：list 決定清單檔讀到什麼（預設沒有清單檔），answer 決定送指令的回答。 */
function makeHost(options: { storage?: Record<string, JsonValue>; list?: () => Listed; answer?: () => Sent } = {}) {
  const sent: unknown[] = []
  const host = mockHost({
    storage: options.storage,
    requests: {
      'list.get': options.list ?? (() => ({ path: LIST_PATH, list: null })),
      'chat.send': (input) => {
        sent.push(input)
        return options.answer ? options.answer() : { sessionId: target.sessionId, title: '測試對話', sent: true }
      },
    },
  })
  return { host, sent }
}

/** 以繁體中文的 Orca 介面打開面板；測英文的測試自己給 locale。 */
const mountZh = (options: Parameters<typeof mount>[1] = {}) =>
  mount(panel, { locale: 'zh-TW', host: makeHost().host, ...options })
const row = (view: View, text: string) => view.find({ type: 'ListItem', label: text })!
const progress = (view: View) => view.find({ type: 'Badge' })?.text
/** 目前可以點的項目文字，依畫面順序。 */
const clickable = (view: View) =>
  view
    .findAll({ type: 'ListItem' })
    .filter((item) => item.props?.onPress !== undefined)
    .map((item) => item.label)
const crosses = (view: View) => view.findAll({ type: 'IconButton', label: /移除這一項|Remove this item/ })
/** 畫面上這一項最後的 ✕。 */
const cross = (view: View, text: string) => {
  const titles = view.findAll({ type: 'ListItem' }).map((item) => item.label)
  return crosses(view)[titles.indexOf(text)]
}

test('每個項目各畫一個勾選框，完成數與資料一致', async () => {
  const view = await mountZh()

  assert.equal(view.findAll({ role: 'checkbox' }).length, all.length)
  assert.equal(progress(view), badge(doneInData))
  assert.deepEqual(view.errors, [])
  assert.deepEqual(view.warnings, [])
  assert.deepEqual(view.refusals, [])
  await view.unmount()
})

test('還沒有自己的清單檔時畫內建的範例，並說清單檔要放在哪裡', async () => {
  const view = await mountZh()

  assert.ok(view.find({ text: /這是範例清單/ }))
  assert.ok(view.find({ text: new RegExp(LIST_PATH) }))
  assert.deepEqual(
    view.findAll({ type: 'ListItem' }).map((item) => item.label),
    all.map((item) => item.text),
  )
  await view.unmount()
})

test('有自己的清單檔時畫那一份，指令送到那份清單指定的對話，不顯示範例提示', async () => {
  const mine: Checklist = {
    updated: '2026-12-07',
    target: { sessionId: 'my-chat', workspace: '我的工作區' },
    sections: [
      {
        title: '我的分區',
        startable: true,
        items: [
          { id: 'a1', text: '我的第一件事' },
          { id: 'a2', text: '我的第二件事', done: true },
        ],
      },
    ],
  }
  const { host, sent } = makeHost({ list: () => ({ path: LIST_PATH, list: mine }) })
  const view = await mountZh({ host })

  assert.deepEqual(
    view.findAll({ type: 'ListItem' }).map((item) => item.label),
    ['我的第一件事', '我的第二件事'],
  )
  assert.equal(progress(view), '完成 1／2')
  assert.equal(view.find({ text: /這是範例清單/ }), null)
  assert.ok(view.find({ text: /^2026-12-07 更新。/ }))

  await view.press(row(view, '我的第一件事'))
  assert.deepEqual(sent, [
    { prompt: '開始做待辦清單的「我的第一件事」。', sessionId: 'my-chat', workspace: '我的工作區', language: 'zh-TW' },
  ])
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('清單讀不出來時顯示原因；按重新讀取再讀一次', async () => {
  let attempts = 0
  const { host } = makeHost({
    list: () => {
      attempts += 1
      if (attempts === 1) throw new Error('清單檔的格式不對，問題在 sections[0].items[1].id')
      return { path: LIST_PATH, list: null }
    },
  })
  const view = await mountZh({ host })

  assert.ok(view.find({ text: /問題在 sections\[0\]\.items\[1\]\.id/ }))
  assert.equal(view.findAll({ type: 'ListItem' }).length, 0)

  await view.press({ type: 'IconButton', label: '重新讀取清單' })
  assert.equal(attempts, 2)
  assert.equal(view.find({ text: /問題在/ }), null)
  assert.equal(view.findAll({ type: 'ListItem' }).length, all.length)
  await view.unmount()
})

test('點勾選框只改勾選、不送指令；改回清單原本的狀態就不再記', async () => {
  const { host, sent } = makeHost()
  const view = await mountZh({ host })
  const box = (id: string) => view.findAll({ role: 'checkbox' })[indexOf(id)]

  await view.toggle(box(open.id))
  assert.equal(progress(view), badge(doneInData + 1))
  assert.deepEqual(host.data().storage.checks, { [open.id]: true })

  await view.toggle(box(closed.id))
  assert.equal(progress(view), badge(doneInData))
  assert.deepEqual(host.data().storage.checks, { [open.id]: true, [closed.id]: false })

  await view.toggle(box(open.id))
  await view.toggle(box(closed.id))
  assert.deepEqual(host.data().storage.checks, {})
  assert.deepEqual(sent, [])
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('上次存下來的勾選，重開面板還在', async () => {
  const { host } = makeHost({ storage: { checks: { [open.id]: true } } })
  const view = await mountZh({ host })

  assert.equal(progress(view), badge(doneInData + 1))
  assert.equal(view.valueOf(view.findAll({ role: 'checkbox' })[indexOf(open.id)]), true)
  await view.unmount()
})

test('點可開始分區裡未完成項目的文字，送出「開始做」的指令，送出後不能再點', async () => {
  const { host, sent } = makeHost()
  const view = await mountZh({ host })

  await view.press(row(view, open.text))

  assert.deepEqual(sent, [{ prompt: startPrompt, ...target, language: 'zh-TW' }])
  assert.equal(clickable(view).includes(open.text), false)
  assert.match(String(row(view, open.text).props?.description), /已送進對話/)
  assert.equal(progress(view), badge(doneInData))
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('哪些文字可以點：可開始分區的未完成項目，加上自己帶指令的項目', async () => {
  const view = await mountZh()
  const expected = sections.flatMap((section) =>
    section.items.filter((item) => item.prompt || (section.startable && !item.done)).map((item) => item.text),
  )

  assert.deepEqual(clickable(view), expected)
  assert.ok(expected.length > 0 && expected.length < all.length)
  await view.unmount()
})

test('自己帶指令的項目送那句指令（完成後、不可開始的分區也一樣）；沒帶的只在可開始分區且未完成時送「開始做」', () => {
  const startableSection = { title: '可開始', startable: true, items: [] }
  const plainSection = { title: '不可開始', items: [] }
  const custom = { id: 'x', text: '標題', prompt: '幫我上板' }
  const plain = { id: 'y', text: '標題' }

  assert.equal(panel.promptOf(startableSection, custom, true, 'zh-TW'), '幫我上板')
  assert.equal(panel.promptOf(plainSection, custom, false, 'en'), '幫我上板')
  assert.equal(panel.promptOf(startableSection, plain, false, 'zh-TW'), '開始做待辦清單的「標題」。')
  assert.equal(panel.promptOf(startableSection, plain, false, 'en'), 'Start working on this to-do item: "標題".')
  assert.equal(panel.promptOf(startableSection, plain, true, 'zh-TW'), undefined)
  assert.equal(panel.promptOf(plainSection, plain, false, 'zh-TW'), undefined)
})

test('自己帶指令的項目，點了送的是那句指令', async () => {
  const custom = all.find((item) => item.prompt)!
  const { host, sent } = makeHost()
  const view = await mountZh({ host })

  await view.press(row(view, custom.text))

  assert.deepEqual(sent, [{ prompt: custom.prompt, ...target, language: 'zh-TW' }])
  await view.unmount()
})

test('勾成完成後文字就不能點', async () => {
  const view = await mountZh()

  await view.toggle(view.findAll({ role: 'checkbox' })[indexOf(open.id)])

  assert.equal(clickable(view).includes(open.text), false)
  await view.unmount()
})

test('送不出去時顯示原因，可以再點一次', async () => {
  let attempts = 0
  const { host } = makeHost({
    answer: () => {
      attempts += 1
      if (attempts === 1) throw new Error('找不到開著的對話')
      return { sessionId: target.sessionId, title: '測試對話', sent: true }
    },
  })
  const view = await mountZh({ host })

  await view.press(row(view, open.text))
  assert.ok(view.find({ text: /找不到開著的對話/ }))

  await view.press(row(view, open.text))
  assert.equal(attempts, 2)
  assert.equal(view.find({ text: /找不到開著的對話/ }), null)
  await view.unmount()
})

test('每一項最後有 ✕：按了從面板消失、不再算進總數、記進儲存區，不送指令', async () => {
  const { host, sent } = makeHost()
  const view = await mountZh({ host })

  assert.equal(crosses(view).length, all.length)
  assert.equal(view.find({ text: /已移除/ }), null)

  await view.press(cross(view, open.text))

  assert.equal(view.find({ type: 'ListItem', label: open.text }), null)
  assert.equal(view.findAll({ role: 'checkbox' }).length, all.length - 1)
  assert.equal(progress(view), `完成 ${doneInData}／${all.length - 1}`)
  assert.ok(view.find({ text: '已移除 1 項' }))
  assert.deepEqual(host.data().storage.removed, [open.id])

  await view.press(cross(view, closed.text))

  assert.equal(progress(view), `完成 ${doneInData - 1}／${all.length - 2}`)
  assert.deepEqual(host.data().storage.removed, [open.id, closed.id])
  assert.deepEqual(sent, [])
  assert.deepEqual(view.errors, [])
  assert.deepEqual(view.warnings, [])
  await view.unmount()
})

test('「復原上一項」從最後移除的開始一項一項放回來，連原本的勾選一起', async () => {
  const { host } = makeHost({ storage: { checks: { [open.id]: true } } })
  const view = await mountZh({ host })

  await view.press(cross(view, open.text))
  await view.press(cross(view, closed.text))

  await view.press({ type: 'Button', text: '復原上一項' })
  assert.ok(view.find({ type: 'ListItem', label: closed.text }))
  assert.equal(view.find({ type: 'ListItem', label: open.text }), null)
  assert.deepEqual(host.data().storage.removed, [open.id])

  await view.press({ type: 'Button', text: '復原上一項' })
  assert.ok(view.find({ type: 'ListItem', label: open.text }))
  assert.equal(progress(view), badge(doneInData + 1))
  assert.equal(view.find({ text: /已移除/ }), null)
  assert.deepEqual(host.data().storage.removed, [])
  assert.deepEqual(host.data().storage.checks, { [open.id]: true })
  await view.unmount()
})

test('上次移除的項目，重開面板還是不顯示；清單裡已經沒有的代號不算，復原時也不會卡住', async () => {
  const { host } = makeHost({ storage: { removed: [open.id, '清單裡沒有的代號'] } })
  const view = await mountZh({ host })

  assert.equal(view.find({ type: 'ListItem', label: open.text }), null)
  assert.equal(progress(view), `完成 ${doneInData}／${all.length - 1}`)
  assert.ok(view.find({ text: '已移除 1 項' }))

  await view.press({ type: 'Button', text: '復原上一項' })
  assert.ok(view.find({ type: 'ListItem', label: open.text }))
  assert.deepEqual(host.data().storage.removed, [])
  await view.unmount()
})

test('整個分區的項目都移除後，那個分區不顯示', async () => {
  const last = sections[sections.length - 1]
  const { host } = makeHost({ storage: { removed: last.items.map((item) => item.id) } })
  const view = await mountZh({ host })

  assert.equal(view.findAll({ type: 'Collapsible' }).length, sections.length - 1)
  assert.equal(view.find({ text: new RegExp(last.title.replace(/[.?]/g, '\\$&')) }), null)
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('指派開關預設照舊；打開後點項目改成另開新的 agent，並記進儲存區', async () => {
  const { host, sent } = makeHost({ answer: () => ({ title: target.workspace, sent: true, agent: 'claude' }) })
  const view = await mountZh({ host })

  assert.equal(view.valueOf({ type: 'Switch' }), false)
  assert.ok(view.find({ text: /照舊/ }))

  await view.toggle({ type: 'Switch' })

  assert.equal(view.valueOf({ type: 'Switch' }), true)
  assert.deepEqual(host.data().storage.assignNew, true)
  assert.ok(view.find({ text: /另開一個新的 agent/ }))
  assert.equal(view.find({ text: /照舊/ }), null)

  await view.press(row(view, open.text))

  assert.deepEqual(sent, [{ prompt: startPrompt, ...target, newAgent: true, language: 'zh-TW' }])
  assert.match(String(row(view, open.text).props?.description), /已交給新的 agent/)
  assert.equal(clickable(view).includes(open.text), false)
  assert.deepEqual(view.errors, [])
  assert.deepEqual(view.warnings, [])
  await view.unmount()
})

test('上次打開的指派開關，重開面板還是開著；關掉就回到照舊', async () => {
  const view = await mountZh({ host: makeHost({ storage: { assignNew: true } }).host })
  assert.equal(view.valueOf({ type: 'Switch' }), true)
  await view.unmount()

  const { host, sent } = makeHost()
  const again = await mountZh({ host })
  await again.toggle({ type: 'Switch' })
  await again.toggle({ type: 'Switch' })
  assert.deepEqual(host.data().storage.assignNew, false)

  await again.press(row(again, open.text))
  assert.deepEqual(sent, [{ prompt: startPrompt, ...target, language: 'zh-TW' }])
  assert.match(String(row(again, open.text).props?.description), /已送進對話/)
  await again.unmount()
})

test('Orca 介面不是中文時整個面板用英文，送出的指令也是英文', async () => {
  const { host, sent } = makeHost()
  const view = await mount(panel, { host, locale: 'en-US' })

  assert.ok(view.find({ type: 'Heading', text: 'To-do checklist' }))
  assert.equal(progress(view), `${doneInData}/${all.length} done`)
  assert.ok(view.find({ type: 'Switch', label: 'Assign to a new agent' }))
  assert.ok(view.find({ text: /^Updated / }))
  assert.ok(view.find({ text: /This is a sample list/ }))
  assert.equal(view.find({ type: 'Heading', text: '待辦清單' }), null)
  assert.equal(view.find({ type: 'Switch', label: '指派給新的 agent' }), null)
  assert.equal(view.find({ text: /更新。勾選框|範例清單/ }), null)

  assert.deepEqual(
    view.findAll({ type: 'ListItem' }).map((item) => item.label),
    english.all.map((item) => item.text),
  )

  await view.press(row(view, english.open.text))
  assert.deepEqual(sent, [
    { prompt: `Start working on this to-do item: "${english.open.text}".`, ...english.target, language: 'en' },
  ])
  assert.match(String(row(view, english.open.text).props?.description), /Sent to the chat/)

  await view.press(cross(view, english.closed.text))
  assert.ok(view.find({ text: '1 removed' }))
  assert.ok(view.find({ type: 'Button', text: 'Undo last removal' }))
  assert.deepEqual(view.errors, [])
  assert.deepEqual(view.warnings, [])
  await view.unmount()
})

test('語言選單可以蓋過 Orca 的語言，選了會記住', async () => {
  const { host } = makeHost()
  const view = await mount(panel, { host, locale: 'en-US' })
  assert.equal(view.valueOf({ type: 'Select' }), 'auto')

  await view.select({ type: 'Select' }, 'zh-TW')
  assert.ok(view.find({ type: 'Heading', text: '待辦清單' }))
  assert.equal(progress(view), badge(doneInData))
  assert.deepEqual(host.data().storage.language, 'zh-TW')
  await view.unmount()

  const again = await mount(panel, { host, locale: 'en-US' })
  assert.ok(again.find({ type: 'Heading', text: '待辦清單' }))
  await again.select({ type: 'Select' }, 'en')
  assert.ok(again.find({ type: 'Heading', text: 'To-do checklist' }))
  assert.deepEqual(host.data().storage.language, 'en')
  await again.unmount()

  const chinese = await mountZh({ host })
  assert.ok(chinese.find({ type: 'Heading', text: 'To-do checklist' }))
  await chinese.unmount()
})

test('沒有清單檔時範例跟著介面語言換；兩份範例的代號一樣，所以勾選和移除留在同一項', async () => {
  const shape = (lang: Language) =>
    samples[lang].sections.map((section) => ({
      startable: section.startable === true,
      items: section.items.map((item) => ({ id: item.id, done: item.done === true, prompt: item.prompt !== undefined })),
    }))
  assert.deepEqual(shape('en'), shape('zh-TW'))

  const { host } = makeHost()
  const view = await mountZh({ host })
  await view.toggle(view.findAll({ role: 'checkbox' })[indexOf(open.id)])
  await view.press(cross(view, closed.text))

  await view.select({ type: 'Select' }, 'en')

  const kept = english.all.filter((item) => item.id !== closed.id)
  assert.deepEqual(
    view.findAll({ type: 'ListItem' }).map((item) => item.label),
    kept.map((item) => item.text),
  )
  assert.equal(view.valueOf(view.findAll({ role: 'checkbox' })[kept.findIndex((item) => item.id === open.id)]), true)
  assert.ok(view.find({ text: '1 removed' }))
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('跟著 Orca 時：中文介面用繁體中文，其他語言用英文；自己選了就照選的', () => {
  assert.equal(resolveLanguage('auto', 'zh-TW'), 'zh-TW')
  assert.equal(resolveLanguage('auto', 'zh-Hant-TW'), 'zh-TW')
  assert.equal(resolveLanguage('auto', 'en-US'), 'en')
  assert.equal(resolveLanguage('auto', 'ja-JP'), 'en')
  assert.equal(resolveLanguage('en', 'zh-TW'), 'en')
  assert.equal(resolveLanguage('zh-TW', 'en-US'), 'zh-TW')
})

test('清單檔的內容照格式讀進來，只留認得的欄位；內建的範例本身也合格', () => {
  const parsed = parseChecklist({
    updated: '2026-12-07',
    target: { workspace: '工作區', extra: 1 },
    sections: [
      { title: '分區', startable: true, color: 'red', items: [{ id: 'a1', text: '一件事', done: true, note: '備註', owner: 'x' }] },
      { title: '空的分區', items: [] },
    ],
  })

  assert.deepEqual(parsed, {
    updated: '2026-12-07',
    target: { sessionId: '', workspace: '工作區' },
    sections: [
      { title: '分區', startable: true, items: [{ id: 'a1', text: '一件事', done: true, note: '備註' }] },
      { title: '空的分區', items: [] },
    ],
  })
  assert.deepEqual(parseChecklist(JSON.parse(JSON.stringify(samples['zh-TW']))), samples['zh-TW'])
  assert.deepEqual(parseChecklist(JSON.parse(JSON.stringify(samples.en))), samples.en)
})

test('清單檔格式不對時，指出問題在哪裡', () => {
  const where = (value: unknown) => {
    try {
      parseChecklist(value)
      return null
    } catch (error) {
      return (error as Error).message
    }
  }
  const good = { updated: '2026-12-07', target: { workspace: 'w' } }

  assert.equal(where([]), '(root)')
  assert.equal(where({ ...good, target: 'w', sections: [] }), 'target')
  assert.equal(where({ ...good, target: {}, sections: [] }), 'target.workspace')
  assert.equal(where({ ...good }), 'sections')
  assert.equal(where({ ...good, updated: 7, sections: [] }), 'updated')
  assert.equal(where({ ...good, sections: [{ title: '分區' }] }), 'sections[0].items')
  assert.equal(where({ ...good, sections: [{ title: '分區', items: [{ id: 'a1', text: 'x' }, { text: 'y' }] }] }), 'sections[0].items[1].id')
  assert.equal(where({ ...good, sections: [{ title: '分區', items: [{ id: 'a1', text: 'x', done: 'yes' }] }] }), 'sections[0].items[0].done')
  assert.equal(
    where({ ...good, sections: [{ title: '一', items: [{ id: 'a1', text: 'x' }] }, { title: '二', items: [{ id: 'a1', text: 'y' }] }] }),
    'sections[1].items[0].id (a1)',
  )
})

test('清單檔的文字：開頭有 BOM 也讀得懂；不是 JSON 或格式不對時，訊息帶檔案位置', () => {
  const raw = JSON.stringify(sample)

  assert.deepEqual(readChecklist(raw, LIST_PATH, messages['zh-TW']), sample)
  assert.deepEqual(readChecklist(String.fromCharCode(0xfeff) + raw, LIST_PATH, messages.en), sample)
  assert.throws(() => readChecklist('{ "updated": ', LIST_PATH, messages['zh-TW']), /list\.json 不是正確的 JSON/)
  assert.throws(() => readChecklist('{}', LIST_PATH, messages.en), /list\.json has the wrong shape at target/)
})
