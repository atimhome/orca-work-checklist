# Work Checklist: a to-do panel for Orca

Work Checklist adds a to-do list to Orca's right sidebar. You keep the list in one JSON file in your home folder, tick items off in the panel, and click an item to hand it to an agent.

| English | 繁體中文 |
|---------|----------|
| ![The panel in English, showing the built-in sample list](screenshots/panel-en.png) | ![The panel in Traditional Chinese, showing the built-in sample list](screenshots/panel-zh-TW.png) |

## What the panel does

- **Tick items yourself.** Each item has a checkbox. Your ticks are saved in the plugin's own storage, so they survive a restart.
- **Start work with one click.** Items marked ▷ are clickable. Clicking one sends a short command such as `Start working on this to-do item: "…".` to an agent. An item can carry its own command instead.
- **Choose who gets the work.** The "Assign to a new agent" switch at the top decides where a clicked item goes:
  - Off (the default): the command goes to the existing chat named in your list, as before.
  - On: Orca starts a new agent in the same workspace and gives it the command. It starts your default agent, the same one a new agent tab would start.
- **Remove what you no longer need.** The ✕ at the end of each item hides it. "Undo last removal" at the bottom brings items back one at a time.
- **Two languages.** The panel is in Traditional Chinese when Orca's interface is Chinese, and in English otherwise. The Language menu at the bottom of the panel overrides this and remembers your choice. The command sent to the agent uses the same language.

Section titles and item text are your own data and are shown as you wrote them.

## Requirements

- Orca 1.4.246 or newer.
- Windows. The plugin's worker calls Orca's own command line at `resources/bin/orca.exe`, and that path has only been tested on Windows.

## Install

```
orca plugin install atimhome/orca-work-checklist --json
```

Orca answers with `approval_required` and lists what the plugin asks for. Read that list first. To approve, run the same command again with the `--approve` value Orca printed.

Until you add a list of your own, the panel shows a built-in sample list in the panel's language and tells you where your file goes.

## What it asks for

| Access | Why |
|--------|-----|
| A worker that runs with your user account | The worker reads your list file, `.work-checklist/list.json` in your home folder. It only reads that one file and never writes it. Plugins also have no host API for sending a message to a chat, so the worker runs Orca's own command line: `orca agent list` and `orca agent send` for the existing chat, `orca agent installed` and `orca agent launch` for a new agent. It does nothing else. |
| The plugin's own storage | Your ticks, the items you removed, the assignment switch and the language choice. |

## Write your list

Your list is a JSON file outside the plugin folder, so updating the plugin never touches it:

- Windows: `C:\Users\<you>\.work-checklist\list.json`
- macOS and Linux: `~/.work-checklist/list.json`

```json
{
  "updated": "2026-01-05",
  "target": {
    "sessionId": "<the Orca session id of your working chat>",
    "workspace": "<the workspace name shown in Orca>"
  },
  "sections": [
    {
      "title": "1. Promised to the customer",
      "startable": true,
      "items": [
        { "id": "c1", "text": "Write the release notes for version 2.4" },
        { "id": "c2", "text": "Fix the login timeout", "done": true, "note": "Done 01/05, not deployed yet" },
        { "id": "c3", "text": "Ship the export hotfix", "prompt": "Deploy the export hotfix to staging." }
      ]
    }
  ]
}
```

- `target` says where a clicked item goes: the chat with that `sessionId` first, else the most recently used chat in that `workspace`. `sessionId` may be left out. `orca agent list --json` prints each chat's `orcaSessionId` and `workspace`.
- `id` identifies an item and must be unique in the file. Never change or reuse one: ticks and removals are stored by `id`.
- In a section with `"startable": true`, items that are not done are clickable. An item with its own `prompt` is always clickable and sends that text.
- `note` is shown under the item. `updated` is shown at the bottom of the panel.

After you change the file, press the reload button next to the progress badge. If the file is not valid JSON or has the wrong shape, the panel shows where the problem is (for example `sections[1].items[3].id`) instead of the list.

Ticks and removals made in the panel are not written back to your file. With the plugin loaded as a development plugin, read them, apply them to the file, then clear them:

```
orca plugin dev request local.work-checklist checks.get --json
orca plugin dev request local.work-checklist checks.clear --json
orca plugin dev request local.work-checklist removed.get --json
orca plugin dev request local.work-checklist removed.clear --json
```

## Develop

Clone the repository and load the folder as a development plugin. Orca asks for the same approval as an install:

```
orca plugin dev load <path-to-this-folder> --json
```

Then, after a change:

```
orca plugin test <path-to-this-folder>      # the tests in src/*.test.ts(x)
orca plugin check <path-to-this-folder>     # renders the sample list in both languages
npx -p typescript tsc -p .                  # type check
```

- `src/sample.ts` holds the built-in sample list, once per language with the same item ids. The tests run against it.
- `src/list.ts` holds the list types, the file location and the format check.
- All interface text is in `src/i18n.ts`. Add a language by adding one more table there and one more option to the Language menu in `src/panel.tsx`.

## License

[MIT](LICENSE)
