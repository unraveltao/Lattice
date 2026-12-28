# Lattice Debug Stage 0 Acceptance Archive

> This archive records the first desktop launch and limited UI acceptance of Lattice in an isolated Debug environment.
>
> Passing this limited acceptance does not mean every desktop feature has been accepted.

## 1. Summary

| Item | Record |
|---|---|
| Project | Lattice |
| Stage | Debug Stage 0 |
| Acceptance date | 2026-11-05 |
| Result | LIMITED ACCEPTANCE — PASS |
| Build | Debug |
| Baseline branch | `main` |
| Baseline commit | `66d3cdd1c5bb43779193bb2f915c3df859818b70` |
| Execution environment | Windows 11 PowerShell |
| Observed real-user `state.json` metadata/hash changes | None |

This archive preserves the GPT A-approved acceptance record and its stated scope. The local-only asset inventory is kept outside the repository; it does not expand the acceptance claim.

## 2. Test Baseline

### 2.1 Source snapshot

The source snapshot was created from commit `66d3cdd1c5bb43779193bb2f915c3df859818b70` and contains 633 tracked files plus one additional file. It has no `.git` directory and is an archive snapshot, not a Git worktree. No Release build was used.

The snapshot's `package-lock.json` SHA-256 was:

```text
C5A2482A118F10F796CA893CD816EB30731D5EAEE0842ECE321E06B19141709C
```

The snapshot path and retained test assets are recorded in the local-only asset inventory.

### 2.2 Test-only instance-lock change

Only the isolated test snapshot's `src-tauri/src/instance.rs` used separate single-instance Mutex and Wake names:

```rust
Local\Lattice.DebugStage0.66d3.Instance
Local\Lattice.DebugStage0.66d3.Wake
```

This prevents the test instance from sharing the single-instance lock and wake event with the everyday Lattice instance. This test-only change is not product code and must not be merged or committed to a product branch.

### 2.3 Build environment

| Component | Version |
|---|---|
| Node.js | 26.12.0 |
| npm | 10.7.0 |
| Cargo | 1.99.1 |
| Rust | 1.99.1 |
| Tauri CLI | 2.12.4 |
| Rust Tauri | 2.12.5 |

The build used the isolated Cargo target `<Debug data root>\cargo-target-stage0-attempt-2` and the prepared toolchain outside the repository.

## 3. Isolation Configuration

The Debug data root is separate from the real user data directory. The local-only asset inventory records its absolute path.

| Use | Resolved location |
|---|---|
| Tauri app config | `<Debug data root>\app-data` |
| Tauri app data | `<Debug data root>\app-data` |
| Tauri local data | `<Debug data root>\app-data` |
| Tauri cache | `<Debug data root>\app-data\caches` |
| Tauri log | `<Debug data root>\app-data\logs` |
| WebView2 profile | `<Debug data root>\app-data\EBWebView` |
| `TEMP` / `TMP` | `<Debug data root>\os-temp-stage0-attempt-2` |
| `APPDATA` | `<Debug data root>\env\roaming` |
| `LOCALAPPDATA` | `<Debug data root>\env\local` |
| npm cache | `<Debug data root>\env\local\npm-cache-stage0-attempt-2` |
| Cargo target | `<Debug data root>\cargo-target-stage0-attempt-2` |

The launch used `tauri.isolation.json` with `appDirectoriesOverride` set to `<Debug data root>\app-data`. Environment overrides applied only to the launched child process. `LATTICE_LLM_*` and `WEBVIEW2_*` were cleared for that process.

## 4. Path Isolation

### 4.1 Tauri Path Probe

The independent Path Probe used the Debug snapshot's isolation configuration. It did not call Lattice's full startup hook and did not create a WebView.

| Tauri path API | Observed path | Result |
|---|---|---|
| `app_config_dir` | `<Debug data root>\app-data` | PASS |
| `app_data_dir` | `<Debug data root>\app-data` | PASS |
| `app_local_data_dir` | `<Debug data root>\app-data` | PASS |
| `app_cache_dir` | `<Debug data root>\app-data\caches` | PASS |
| `app_log_dir` | `<Debug data root>\app-data\logs` | PASS |

All five resolved paths were inside the dedicated test root.

### 4.2 WebView2

An independent WebView Probe had previously confirmed that a WebView2 profile could be created under an isolated data root. After the full Debug Lattice launch, the profile was observed under:

```text
<Debug data root>\app-data\EBWebView\Default
```

The full application's WebView2 profile was inside the isolated directory.

### 4.3 Isolated application data

The acceptance report recorded these entries in the isolated data directory after the full application launch:

```text
app-data/
├── agent/
├── catalogue-cache/
├── EBWebView/
├── pets/
├── widgets/
└── state.json
```

The test `state.json` existed. Its size was recorded as 500 bytes at the initial post-launch inspection. It remained present after final exit, but its final size was not recorded in the acceptance report. The file contents were not read.

## 5. Debug Launch

The command used was:

```powershell
npm run tauri:dev -- --config tauri.isolation.json
```

| Item | Result |
|---|---|
| Process count | 1 |
| PID | 28944 |
| Executable | `<Debug data root>\cargo-target-stage0-attempt-2\debug\lattice.exe` |
| Build type | Debug |
| Launch | Successful |
| Exit | Normal |

The user exited through Lattice's own **Quit Lattice** action. PID 28944 was no longer present after exit.

## 6. Real-User Data Integrity

The real user's `%APPDATA%\com.iron-tom.lattice\state.json` was checked only by metadata and SHA-256. Its contents were not read.

| Attribute | Before | After exit |
|---|---|---|
| File size | 6636 bytes | 6636 bytes |
| Modification time | `2026-11-04T16:01:09.8308901Z` | Unchanged |
| SHA-256 | Unchanged | Unchanged |

SHA-256:

```text
37ADAE038497F4C4B8E5E68DE4AB56EFEFD49B09E91935D2413C39D2C4C8E8C2
```

The report found no observable changes to the real user's `state.json`. It did not access the real user's `secrets.bin`, read the state file contents, or access the registry.

## 7. UI Acceptance

The following results were confirmed by the user through manual interaction:

| Test | Action | Result |
|---|---|---|
| Dashboard | Initial page load | PASS |
| Sidebar | Navigation display | PASS |
| Search | `Ctrl+Shift+F` | PASS |
| Search | Open and close | PASS |
| Assistant | `Ctrl+K` | PASS |
| Assistant | Open and close | PASS |
| Workspace | Navigate between pages | PASS |
| Dashboard Quick Actions | Global Search | PASS |
| Dashboard Quick Actions | Open Assistant | PASS |

The Dashboard screenshot inspection reported no obvious blank screen, layout displacement, or component rendering failure.

Data-source status at acceptance time:

- My Widgets was not connected to a real Widget data source.
- Recent Projects was not connected to a real project data source.
- Agent Overview displayed `DEMO · NOT CONNECTED`.

These were data-integration states, not evidence that real Agent or project services had passed acceptance.

## 8. Not Tested

The following were not authorized or executed in this stage:

- Actual Agent task execution.
- Agent Shell or file operations.
- Dictation voice input.
- Pet window and Presence.
- Runtime permission for Pet `event.listen`.
- Widget installation, removal, or export.
- An actual Assistant model request.
- Release startup.
- Registry changes for launch at startup.
- Multi-monitor and DPI behavior.
- TTS output.

## 9. Risks and Follow-up

1. Release startup remains unverified. The registry-read restriction was not resolved; this stage only validated the Debug path.
2. Pet capability changes require separate runtime acceptance.
3. P0.4 architecture documentation must follow its independent review and PR process.
4. Pet windows, Quick Chat placement, character configuration, and Agent lifecycle remain subject to their architecture decisions and future implementation.
5. This report does not authorize P1.3 coding.

## 10. Retained Local Test Assets

The following assets must remain in place and must not be automatically deleted, moved, overwritten, or cleaned:

- Debug source snapshot.
- `tauri.isolation.json`.
- Debug data root.
- Independent Path Probe project and Cargo target.
- Independent WebView Probe project and test data.
- WebView2 profiles.
- Debug Cargo target.
- npm cache and Node compile cache.
- Test logs and build outputs.
- Any retained acceptance screenshots and records.

Do not copy large WebView2 profiles, Cargo targets, `node_modules`, or other temporary build outputs into the Git repository. The absolute paths and current existence status are recorded in a separate local-only asset inventory, outside Git.

## 11. Git and Change Boundaries

This Debug Stage 0 acceptance:

- Did not modify the product's main worktree.
- Did not modify another Git worktree.
- Did not commit product code.
- Did not push, merge, or rebase.
- Did not modify a product branch.
- Kept the test-only `instance.rs` difference inside the isolated snapshot.

## 12. Conclusion

**Debug Stage 0: LIMITED ACCEPTANCE — PASS**

This stage completed:

- Isolated Debug environment launch.
- Verification of the five Tauri application paths.
- WebView2 profile isolation verification.
- Basic Dashboard desktop UI acceptance.
- Search and Assistant shortcut acceptance.
- Workspace page navigation acceptance.
- Real-user state-file integrity check.
- Normal Debug process exit.

This result applies only to the limited Debug desktop acceptance recorded here. It does not mean Release, Pet, Agent, Dictation, or all desktop capabilities have passed acceptance.
