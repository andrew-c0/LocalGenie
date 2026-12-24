# LocalGenie Privacy Policy

Effective date: 2026-12-20

LocalGenie is a Windows desktop app that runs AI models on your own computer. Your chats, files and settings stay on your computer. This policy says what is stored where, every case where the app connects to the internet, and how to remove your data.

## Two ways to get the app

LocalGenie is published in two builds. They run the same features and handle your data the same way, except where this policy marks a difference as "Store version" or "Direct installer".

- **Direct installer (.exe)**: downloaded from the project's GitHub releases page. The app checks GitHub for new releases and can install them after you agree. This is the only build that does so.
- **Microsoft Store (MSIX package)**: installed from the Microsoft Store. Package family name `AndreiCoroeanu.LocalGenie_vqyt5vxmxwwj0`, publisher display name Andrei Coroeanu. The Microsoft Store installs and updates this build. Microsoft's own privacy statement applies to the Store, to installing the app and to Store updates.

Anything in this policy that is not marked applies to both builds.

## 1. What LocalGenie is

LocalGenie is a desktop front end for the GenieX runtime, which runs language models on your device's CPU, GPU or NPU. Image, speech and OCR features use optional local engines. The app does not have a server that receives your data. The only internet addresses it contacts are listed in section 3.

## 2. What stays on your computer

These items are stored locally. None of them is uploaded by the app.

| Data | Where it is kept (direct installer) |
|---|---|
| Chats, Dispatch conversations, Dispatch skills, memory and schedules, saved settings, and model settings | `localGenie.db` in the app data folder, `%APPDATA%\com.localgenie.app` |
| Benchmark prompts, suites, runs and the files you attach to them | The database, and copies of files in `%APPDATA%\com.localgenie.app\benchmark-files` |
| Server logs | `%APPDATA%\com.localgenie.app\logs`, one file per day, kept for 7 days |
| Playground models and the speech lexicon | `%APPDATA%\com.localgenie.app\playground-models` |
| Optional engines you install (GenieX, image and speech engines) | `%APPDATA%\com.localgenie.app\runtimes`; GenieX itself is installed by its own setup under your user profile (`%LOCALAPPDATA%\GenieX CLI`) |
| Chat models | The GenieX model cache, `%USERPROFILE%\.cache\geniex\models`, or the folder named by the `GENIEX_DATADIR` variable |
| Model downloads in progress | A folder under your Downloads folder, named after the model. It is removed after a successful import; a failed import keeps it so you can retry |
| Generated images | `Pictures\LocalGenie` |
| Generated or processed audio | `Music\LocalGenie` |
| Chat attachments | The database stores each file's name, size and path, not its contents. The file itself stays where it is |
| Theme choice | The browser storage of the app window (`localgenie.theme`) |

Store version: the app data folder and the other items under `%APPDATA%\com.localgenie.app` are kept in the package's `LocalState` folder instead, `%LOCALAPPDATA%\Packages\AndreiCoroeanu.LocalGenie_vqyt5vxmxwwj0\LocalState`. The GenieX CLI is installed under `%LOCALAPPDATA%\GenieX CLI` in both builds. Windows removes the package folder when the app is uninstalled; GenieX and its model cache stay. The exact sub-folders are not listed here. Settings > Storage shows the real location of each item and opens it. The folders outside the package (Pictures, Music, Downloads, the GenieX model cache and any folder you chose for models) are the same in both builds.

Chat messages are sent only to the GenieX model server on your own computer (127.0.0.1). The model runs on your device.

## 3. When the app contacts the internet

The app connects to the internet only in the cases below. Nothing else is sent.

| When | Address | What is sent | Why |
|---|---|---|---|
| You browse, download or import a Hugging Face model, or open a Hugging Face model in the Playground | `huggingface.co` | The repository and file names you ask for, and standard web request information (your IP address and the app's user agent). The app never sends a Hugging Face token | Download models |
| You open the Qualcomm AI Hub tab or download an AI Hub model | Qualcomm's public AI Hub asset bucket (`qaihub-public-assets`, Amazon S3) and `raw.githubusercontent.com` | Requests for the catalogue, model details, READMEs and the asset you choose, with standard request information | Browse the catalogue and download runtime 11 zips and runtime 12 GGUF files |
| You install or update an optional engine, or the GenieX CLI | `github.com` and `api.github.com` (GenieX, `andrew-c0/stable-diffusion.cpp`, `k2-fsa/sherpa-onnx`) | Release lookups and the download of the release file, with standard request information | Install and update the GenieX CLI, the image engine and the speech engine |
| Runtime update checks | `api.github.com` | Release lookups for each installed runtime | Show update notices. These checks run at start-up, when the runtime list changes, and every 6 hours |
| Speech and upscaler model lists | `api.github.com` (`k2-fsa/sherpa-onnx`) and `huggingface.co` (`wbruna/upscalers-sdcpp-gguf`) | Release and file lookups, with standard request information | Show the speech and upscaler models you can download |
| App update check | `github.com` (the latest release file, `latest.json`, of `andrew-c0/LocalGenie`) | Standard request information | Check for a new LocalGenie version. The check runs about 10 seconds after start and then hourly. The app's settings have no switch to turn this check off; the switch for runtime update notices only controls the notices. Direct installer: when you accept an update, the installer is downloaded from GitHub and its signature is checked before it runs. Store version: see the notes below the table |
| You turn on the `web_fetch` tool, and a chat or Dispatch task calls it | The web address the model asks for, and its `robots.txt` file | The address, and the app's user agent (`LocalGenie/<version>`, with a link to the project page). Pages that need JavaScript may be opened in a hidden WebView2 window that makes its own requests | Read a web page for the model. Private and local addresses are refused |
| You turn on one or more web search sources, and a chat or Dispatch task searches | Only the sources you turned on: Wikipedia (`en.wikipedia.org`), Hacker News (`hn.algolia.com`), Stack Overflow (`api.stackexchange.com`), npm (`registry.npmjs.org`), crates.io (`crates.io`), DuckDuckGo (`html.duckduckgo.com`, `lite.duckduckgo.com`) | The search text the model writes, and standard request information | Web search. No search source is on until you turn one on |
| You add an MCP server and turn it on | The address you enter for a web (HTTP) server. A local (stdio) server is a program the app starts on your computer, and that program may use the network | The tool calls the model makes, the arguments it writes, and any headers you configured (for example an API key). Anything the server does with that data is up to the server | Use the tools that server provides |

The app does not send your chat text, your files or the model's answers to any address in the table, except as the tool you turned on requires (a search query, a web address, or an MCP tool call).

Blocked or unreachable networks: the app shows an error and keeps your data on your computer.

Store version notes for the app update check:

- The Store version never contacts GitHub to look for, download or install updates to the app itself (runtime and model downloads in section 3 are separate). Updates come only from the Microsoft Store.
- The app only shows a button that opens the Microsoft Store page for LocalGenie.

## 4. No account, no telemetry, no analytics

- LocalGenie has no account and no sign-in. It has no server that receives your data.
- LocalGenie sends no telemetry, usage statistics or crash reports, in either build. Its direct dependencies and its Rust crates include no analytics or crash-reporting package.
- The only address that receives requests from the app and is operated by the project is the GitHub release location in section 3, which the direct installer uses for update checks and downloads. The Store version does not use it for updates.
- Microsoft Store only: Microsoft collects acquisition data and crash and usage data for Store apps under its own privacy statement. LocalGenie does not add to that data and cannot see it.

## 5. Models and AI output

- All language, image, speech and OCR models run on your device. LocalGenie does not send prompts to a cloud AI service.
- AI output can be wrong, incomplete or invented. Check important output before you rely on it, especially for health, legal, financial or safety decisions.
- Tools that work with files only use the folders you allow. Tools that write files are off until you turn them on.

## 6. Deleting your data

Inside the app:

- Delete a chat from the chat history list. This removes its messages and errors. There is no separate search index to clean.
- Delete a Dispatch conversation from its history list. This removes its task, its session and the session's messages. Saved schedules are not removed with it; they remain until you delete them.
- Delete Dispatch skills, memory entries and schedules from Dispatch.
- Remove a model from the Models page, or use Clean cache to remove cached files. Delete Playground models from their tab.
- Delete benchmark prompts, suites and runs from the Benchmarks page.
- Settings > Storage shows how much space each item uses and opens its folder.

Outside the app (the app never removes these by itself):

- Pictures\LocalGenie and Music\LocalGenie hold generated files. Delete them in File Explorer.
- A Downloads folder left by a failed model import can be deleted in File Explorer.

Uninstalling the direct installer:

- The uninstaller always removes the app, the runtimes folder and the GenieX CLI.
- It asks separately whether to delete the app data folder (the database, logs, Playground models and benchmark files) and the GenieX model cache. Tick "Delete the application data" to remove them. A silent uninstall keeps them.

Uninstalling the Store version:

- Settings > About > Data has a "Delete app data" action. It deletes the app's own data (conversations, Dispatch tasks and schedules, settings, benchmark results, downloaded runtimes and logs) and closes the app. It does not delete the GenieX CLI, downloaded models, Pictures, Music or Downloads.
- Removing LocalGenie from Windows removes the app's package data, which includes the app data folder described in section 2.
- Files the app saved outside the package are not removed automatically: Pictures\LocalGenie, Music\LocalGenie, any Downloads folder left by a failed import, any folder you chose for models, and the GenieX model cache. Delete them in File Explorer if you want them gone.

To remove everything by hand from the direct installer, delete `%APPDATA%\com.localgenie.app`, the folders in Pictures and Music named LocalGenie, and `%USERPROFILE%\.cache\geniex\models` (this last folder belongs to GenieX and may be used by other GenieX tools).

## 7. Third-party services

LocalGenie uses Hugging Face, Qualcomm AI Hub, GitHub and, only when you turn them on, the web search sources listed in section 3. The Store version also uses the Microsoft Store to install and update the app. Any MCP server you add is run by you and is not a LocalGenie service. These services receive the requests described above and handle them under their own privacy policies, which apply to what they receive and keep. Read those policies for how they store and use that data.

## 8. Children

LocalGenie does not collect personal information from anyone, including children, because it does not send data to its maintainers. The services in section 7 have their own rules for children's use.

## 9. Changes to this policy

When the app's behaviour changes in a way that affects data, this policy is updated and its effective date changes. The change history is kept in the project's Git repository. Release notes describe changes that affect users.

## 10. Contact

Questions or concerns: https://github.com/andrew-c0/LocalGenie/issues. This is the contact for both the direct installer and the Microsoft Store version.
