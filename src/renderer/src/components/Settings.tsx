import { useEffect, useState, type ReactNode } from 'react'
import type { SettingsView } from '../../../shared/types'

const MODEL_SUGGESTIONS = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-3.6-flash',
  'gemini-3.8-flash',
  'gemini-flash-lite-latest',
  'gemini-flash-latest'
]

interface Draft {
  model: string
  hotkey: string
  autoLaunch: boolean
  speakReplies: boolean
  defaultEditor: string
  favoriteBrowser: string
  allowedSearchDirs: string[]
  aliases: [string, string][]
  workflowsJson: string
}

function toDraft(view: SettingsView): Draft {
  return {
    model: view.model,
    hotkey: view.hotkey,
    autoLaunch: view.autoLaunch,
    speakReplies: view.speakReplies,
    defaultEditor: view.defaultEditor,
    favoriteBrowser: view.favoriteBrowser,
    allowedSearchDirs: view.allowedSearchDirs,
    aliases: Object.entries(view.aliases),
    workflowsJson: view.workflowsJson
  }
}

const inputClass =
  'w-full rounded-lg border border-white/10 bg-white/[0.05] px-3 py-1.5 text-sm text-neutral-100 outline-none placeholder:text-neutral-500 focus:border-sky-400/60 focus:ring-2 focus:ring-sky-400/20'
const buttonClass =
  'rounded-lg border border-white/10 bg-white/[0.07] px-3 py-1.5 text-sm text-neutral-100 hover:bg-white/[0.13] focus-visible:ring-2 focus-visible:ring-sky-400/60 focus-visible:outline-none disabled:opacity-40'
const primaryClass =
  'rounded-lg bg-sky-500 px-4 py-1.5 text-sm font-medium text-white hover:bg-sky-400 focus-visible:ring-2 focus-visible:ring-sky-300 focus-visible:outline-none disabled:opacity-40'

function Section({
  title,
  hint,
  children
}: {
  title: string
  hint?: string
  children: ReactNode
}): React.JSX.Element {
  return (
    <section className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4">
      <h2 className="text-sm font-semibold text-neutral-100">{title}</h2>
      {hint && <p className="mt-0.5 text-xs text-neutral-400">{hint}</p>}
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  )
}

function Field({
  label,
  htmlFor,
  children
}: {
  label: string
  htmlFor: string
  children: ReactNode
}): React.JSX.Element {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1 block text-xs font-medium text-neutral-300">
        {label}
      </label>
      {children}
    </div>
  )
}

function Toggle({
  id,
  label,
  checked,
  onChange
}: {
  id: string
  label: string
  checked: boolean
  onChange: (value: boolean) => void
}): React.JSX.Element {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-center gap-2 text-sm text-neutral-200">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-4 accent-sky-500"
      />
      {label}
    </label>
  )
}

function Settings(): React.JSX.Element {
  const [view, setView] = useState<SettingsView | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [apiKey, setApiKey] = useState('')
  const [keyStatus, setKeyStatus] = useState<{ text: string; error: boolean } | null>(null)
  const [saveStatus, setSaveStatus] = useState<{ text: string; error: boolean } | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    document.title = 'Pengaturan Jarvis'
    void window.jarvis.settings.get().then((loaded) => {
      setView(loaded)
      setDraft(toDraft(loaded))
    })
  }, [])

  if (!view || !draft) {
    return <div className="grid h-screen place-items-center text-sm text-neutral-400">Memuat…</div>
  }

  const patch = (partial: Partial<Draft>): void => setDraft({ ...draft, ...partial })

  const saveKey = async (): Promise<void> => {
    const result = await window.jarvis.settings.setApiKey(apiKey)
    if (result.ok) {
      setApiKey('')
      setView({ ...view, hasApiKey: true })
      setKeyStatus({ text: 'API key tersimpan terenkripsi di Keychain.', error: false })
    } else {
      setKeyStatus({ text: result.error, error: true })
    }
  }

  const removeKey = async (): Promise<void> => {
    await window.jarvis.settings.clearApiKey()
    setView({ ...view, hasApiKey: false })
    setKeyStatus({ text: 'API key dihapus.', error: false })
  }

  const save = async (): Promise<void> => {
    setSaving(true)
    setSaveStatus(null)
    const aliases = Object.fromEntries(
      draft.aliases.filter(([name, path]) => name.trim() && path.trim())
    )
    const result = await window.jarvis.settings.update({
      model: draft.model,
      hotkey: draft.hotkey,
      autoLaunch: draft.autoLaunch,
      speakReplies: draft.speakReplies,
      defaultEditor: draft.defaultEditor,
      favoriteBrowser: draft.favoriteBrowser,
      allowedSearchDirs: draft.allowedSearchDirs,
      aliases,
      workflowsJson: draft.workflowsJson
    })
    setSaving(false)
    if (result.ok) {
      setView(result.settings)
      setDraft(toDraft(result.settings))
      setSaveStatus({ text: 'Pengaturan disimpan.', error: false })
    } else {
      setSaveStatus({ text: result.error, error: true })
    }
  }

  const addFolder = async (): Promise<void> => {
    const picked = await window.jarvis.settings.pickFolder()
    if (picked && !draft.allowedSearchDirs.includes(picked)) {
      patch({ allowedSearchDirs: [...draft.allowedSearchDirs, picked] })
    }
  }

  const pickAliasFolder = async (index: number): Promise<void> => {
    const picked = await window.jarvis.settings.pickFolder()
    if (picked) {
      patch({ aliases: draft.aliases.map((row, i) => (i === index ? [row[0], picked] : row)) })
    }
  }

  return (
    <div className="h-screen overflow-y-auto bg-neutral-900 text-neutral-100">
      <div className="mx-auto max-w-xl space-y-4 p-5">
        <h1 className="text-lg font-semibold">Pengaturan Jarvis</h1>

        <Section
          title="API key Gemini"
          hint="Disimpan terenkripsi lewat Keychain macOS dan tidak pernah dikirim ke tampilan ini."
        >
          <p className="text-sm text-neutral-300">
            Status:{' '}
            <span className={view.hasApiKey ? 'text-emerald-400' : 'text-amber-300'}>
              {view.hasApiKey ? 'Tersimpan' : 'Belum diatur'}
            </span>
          </p>
          {!view.encryptionAvailable && (
            <p className="text-xs text-amber-300">
              Enkripsi Keychain tidak tersedia di sistem ini, jadi API key tidak bisa disimpan.
            </p>
          )}
          <Field label="API key baru" htmlFor="api-key">
            <input
              id="api-key"
              type="password"
              autoComplete="off"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="Tempel API key dari Google AI Studio"
              className={inputClass}
            />
          </Field>
          <div className="flex gap-2">
            <button
              type="button"
              className={primaryClass}
              disabled={!apiKey.trim()}
              onClick={() => void saveKey()}
            >
              Simpan key
            </button>
            <button
              type="button"
              className={buttonClass}
              disabled={!view.hasApiKey}
              onClick={() => void removeKey()}
            >
              Hapus key
            </button>
          </div>
          {keyStatus && (
            <p className={`text-xs ${keyStatus.error ? 'text-amber-300' : 'text-emerald-400'}`}>
              {keyStatus.text}
            </p>
          )}
        </Section>

        <Section title="Model dan hotkey">
          <Field label="Model Gemini" htmlFor="model">
            <input
              id="model"
              list="model-suggestions"
              value={draft.model}
              onChange={(e) => patch({ model: e.target.value })}
              className={inputClass}
            />
            <datalist id="model-suggestions">
              {MODEL_SUGGESTIONS.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </Field>
          <Field label="Hotkey global" htmlFor="hotkey">
            <input
              id="hotkey"
              value={draft.hotkey}
              onChange={(e) => patch({ hotkey: e.target.value })}
              placeholder="CommandOrControl+Shift+Space"
              className={inputClass}
            />
            <p className="mt-1 text-xs text-neutral-500">
              Contoh: CommandOrControl+Shift+Space, Alt+Space. Tidak boleh sama dengan shortcut
              sistem seperti Cmd+Space.
            </p>
          </Field>
          <Toggle
            id="auto-launch"
            label="Jalankan Jarvis saat login (hanya untuk aplikasi hasil build)"
            checked={draft.autoLaunch}
            onChange={(autoLaunch) => patch({ autoLaunch })}
          />
          <Toggle
            id="speak"
            label="Bacakan balasan dengan suara (voice Damayanti)"
            checked={draft.speakReplies}
            onChange={(speakReplies) => patch({ speakReplies })}
          />
        </Section>

        <Section title="Preferensi">
          <Field label="Editor default" htmlFor="editor">
            <input
              id="editor"
              value={draft.defaultEditor}
              onChange={(e) => patch({ defaultEditor: e.target.value })}
              placeholder="Visual Studio Code"
              className={inputClass}
            />
          </Field>
          <Field label="Browser favorit" htmlFor="browser">
            <input
              id="browser"
              value={draft.favoriteBrowser}
              onChange={(e) => patch({ favoriteBrowser: e.target.value })}
              placeholder="Kosong = browser default sistem, mis. Google Chrome"
              className={inputClass}
            />
          </Field>
        </Section>

        <Section
          title="Folder yang diizinkan"
          hint="Pencarian dan pembukaan file hanya berlaku di folder ini (dan folder alias proyek)."
        >
          {draft.allowedSearchDirs.map((dir, i) => (
            <div key={dir} className="flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-md bg-white/[0.05] px-2 py-1 text-xs">
                {dir}
              </code>
              <button
                type="button"
                className={buttonClass}
                onClick={() =>
                  patch({ allowedSearchDirs: draft.allowedSearchDirs.filter((_, j) => j !== i) })
                }
              >
                Hapus
              </button>
            </div>
          ))}
          <button type="button" className={buttonClass} onClick={() => void addFolder()}>
            Tambah folder…
          </button>
        </Section>

        <Section title="Alias proyek" hint='Contoh: "skripsi" → ~/Projects/skripsi'>
          {draft.aliases.map(([name, path], i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                aria-label="Nama alias"
                value={name}
                onChange={(e) =>
                  patch({
                    aliases: draft.aliases.map((row, j) =>
                      j === i ? [e.target.value, row[1]] : row
                    )
                  })
                }
                placeholder="nama"
                className={`${inputClass} max-w-[9rem]`}
              />
              <input
                aria-label="Path alias"
                value={path}
                onChange={(e) =>
                  patch({
                    aliases: draft.aliases.map((row, j) =>
                      j === i ? [row[0], e.target.value] : row
                    )
                  })
                }
                placeholder="~/Projects/…"
                className={inputClass}
              />
              <button type="button" className={buttonClass} onClick={() => void pickAliasFolder(i)}>
                Pilih…
              </button>
              <button
                type="button"
                className={buttonClass}
                aria-label={`Hapus alias ${name}`}
                onClick={() => patch({ aliases: draft.aliases.filter((_, j) => j !== i) })}
              >
                ✕
              </button>
            </div>
          ))}
          <button
            type="button"
            className={buttonClass}
            onClick={() => patch({ aliases: [...draft.aliases, ['', '']] })}
          >
            Tambah alias
          </button>
        </Section>

        <Section
          title="Workflow"
          hint='JSON: nama workflow → daftar langkah {"tool", "args"}. Tool yang boleh: open_app, quit_app, open_url, open_in_editor, open_file, run_applescript.'
        >
          <textarea
            aria-label="Workflow (JSON)"
            value={draft.workflowsJson}
            onChange={(e) => patch({ workflowsJson: e.target.value })}
            rows={9}
            spellCheck={false}
            className={`${inputClass} font-mono text-xs`}
          />
        </Section>

        <div className="sticky bottom-0 -mx-5 flex items-center gap-3 border-t border-white/[0.08] bg-neutral-900/95 px-5 py-3">
          <button
            type="button"
            className={primaryClass}
            disabled={saving}
            onClick={() => void save()}
          >
            {saving ? 'Menyimpan…' : 'Simpan pengaturan'}
          </button>
          {saveStatus && (
            <p
              role="status"
              className={`min-w-0 text-xs whitespace-pre-wrap ${saveStatus.error ? 'text-amber-300' : 'text-emerald-400'}`}
            >
              {saveStatus.text}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

export default Settings
