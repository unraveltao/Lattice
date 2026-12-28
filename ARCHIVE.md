# Lattice retirement and recovery record

**Lifecycle:** Retired from active development on 2026-12-28 (UTC+8). The existing releases, source history, and recoverable branches are preserved. This record does not assert that unfinished work shipped or passed acceptance.

## Verified baseline

- Last public release: [v0.4.0](https://github.com/unraveltao/Lattice/releases/tag/v0.4.0), tag commit `55aa75ed7df056e3e0d748e2e8f9ed231591a851`. Six release assets include the installer, signature and update manifest.
- Default-branch engineering baseline before this documentation-only retirement: [`4bced7bcd5bf53a1f30d16db6214b07189d66e39`](https://github.com/unraveltao/Lattice/commit/4bced7bcd5bf53a1f30d16db6214b07189d66e39). Existing history, tags and open pull requests are retained for reference; no feature integration is implied.
- Lattice is a Windows desktop widget platform. It contains no built-in widgets. The separate [widget catalogue](https://github.com/unraveltao/lattice-registry) and [registry endpoint](https://unraveltao.github.io/lattice-registry/registry.json) remain available and are not part of this retirement switch.

## Local recovery snapshots

The owner requested consolidation of old local work before retirement. These branches are historical recovery references, not releases, and they have not been merged into `main`.

| Scope | GitHub snapshot | Verified tree |
| --- | --- | --- |
| Reviewed workspace UI baseline | [archive/local-workspace-20261228](https://github.com/unraveltao/Lattice/tree/archive/local-workspace-20261228) | `513d27a3b21b1614d86197d1d78f999d970ab3e4` |
| Xinglong pet source and documentation snapshot | [archive/local-pet-20261228](https://github.com/unraveltao/Lattice/tree/archive/local-pet-20261228) | `eb691d5200cc5adb93d150d73c5aaca526ff4e00` |
| Uncommitted historical worktree changes (reviewed engineering files) | [archive/local-working-20261228](https://github.com/unraveltao/Lattice/tree/archive/local-working-20261228) | `7df6a7fd0bd4b5b10c051f6b785569438bf1159c` |

The first snapshot preserves the original local tree exactly; the pet and worktree snapshots omit non-public local-only material and redact local-development paths in documentation. Exact original commit identities and other private recovery material are kept separately by the owner, not in the public repository. Signing material and personal runtime data are not part of the public archive. The snapshots have undergone source identity and basic publication-safety checks; no new application runtime or installer acceptance is claimed.

## Known gaps and recovery

- Inspect [architecture](docs/ARCHITECTURE.md), [roadmap](docs/ROADMAP.md), [widget specification](docs/WIDGET_SPEC.md) and [the release history](CHANGELOG.md) before reviving development.
- Begin with a fresh checkout of the release tag or the engineering baseline. Compare the recovery branches individually; their historical bases differ, so do not merge them blindly.
- Follow the existing repository build instructions and run the documented tests on an isolated Windows environment. Use a fresh profile for testing. The published v0.4.0 release notes identify an end-to-end updater check as an outstanding limitation; do not infer a newer runtime result from the archival commits.
- Preserve the public widget registry when reviving the app. Recover owner-held private records separately if required, without copying credentials into source control.

## Revival history

No revival is recorded. Append future work only after the owner approves a new objective and a verified baseline.
