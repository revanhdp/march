# Jarvis

Asisten desktop macOS berbasis Electron. Tekan **⌘⇧Space**, ketik atau ucapkan perintah dalam bahasa natural, dan Jarvis menjalankannya di Mac Anda lewat Google Gemini (function calling).

Contoh: "buka github.com di Chrome", "cari file proposal lalu buka", "mulai mode fokus", "tutup Slack".

## Menjalankan

```bash
npm install
npm run dev        # main process ikut restart otomatis saat file berubah (--watch)
```

Buka **Pengaturan** (ikon ⚙ di overlay, atau menu bar) lalu tempel API key Gemini dari Google AI Studio. Key disimpan terenkripsi lewat Keychain macOS (`safeStorage`) dan tidak pernah dikirim ke renderer.

## Perintah

| Perintah            | Fungsi                                |
| ------------------- | ------------------------------------- |
| `npm run typecheck` | Cek tipe (main, preload, renderer)    |
| `npm run lint`      | ESLint                                |
| `npm test`          | Unit test (Vitest)                    |
| `npm run build:mac` | Build `.dmg` arm64 dan x64 ke `dist/` |

## Tool yang tersedia

`open_app`, `open_in_editor`, `open_url`, `open_file`, `search_files`, `list_projects`, `add_project_alias`\*, `quit_app`\*, `run_applescript` (template terbatas), `run_workflow`\*.

\* meminta konfirmasi lewat UI sebelum dijalankan.

Tidak ada tool shell generik. Setiap argumen dari model divalidasi dengan Zod, dan proses hanya dijalankan lewat `execFile` dengan array argumen.

## Suara

Tombol mikrofon merekam, berhenti otomatis saat Anda diam, lalu audio (WAV 16 kHz) dikirim ke Gemini untuk transkripsi. Balasan bisa dibacakan dengan `say` (voice Damayanti) lewat Pengaturan.

Mode "Jangan Ganggu" memakai Shortcut bernama `Jarvis DND On` dan `Jarvis DND Off` yang perlu Anda buat sekali di aplikasi Shortcuts.

## Struktur

```
src/main/       window, tray, IPC, store, confirm, speech
src/main/ai/    klien Gemini + loop function calling, prompt, daftar model
src/main/tools/ satu file per tool + registry
src/preload/    contextBridge (API kecil: window.jarvis)
src/renderer/   overlay dan halaman pengaturan (React + Tailwind)
src/shared/     tipe yang dipakai bersama
```

## Catatan distribusi

Build tidak ditandatangani, jadi Gatekeeper akan memblokirnya di Mac lain. Untuk pemakaian pribadi: klik kanan aplikasi, pilih **Open**. Izin Mikrofon dan Automation akan diminta macOS saat pertama dipakai.
