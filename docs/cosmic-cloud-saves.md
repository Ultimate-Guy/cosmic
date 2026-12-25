# Cosmic Cloud save contract

Cosmic Studio Cloud is the account store. Ordinary saves and restores are automatic; exported files are optional recovery copies. A feature does not need its own Cloud endpoint.

## Add a game, app, or feature

1. **Choose the owner of the data.** If it already lives under the Cosmic account on the server (for example, chat), use that API and don't mirror it into localStorage. Provider-owned state needs a supported provider integration. Do not send Cosmic account credentials to another origin.
2. **Give first-party browser progress a slot.** Load `scripts/cosmic-cloud-profile.js` on standalone pages. A same-origin game/app inside the Cosmic wrappers can use `window.parent.CosmicCloudProfile`. The wrapper restores Cloud state before mounting the iframe. On a standalone page, await `hydrateForLaunch()` once before initializing your state; a `false` result means the account was rejected or changed. An offline browser can use its existing local copy.
3. **Save at each durable checkpoint.** Use a stable surface and slot name (lowercase letters, digits, hyphens; starts with a letter). Call `read()` before the first `write()`. `openSaveSlot` returns `null` for guests, who should use a separate local path. Keep a small JSON document (up to 256 KiB including the envelope); the existing account snapshot has its own aggregate limit. Use an explicit empty state for a reset. Missing keys are not deletions.
4. **Review coverage.** Add an entry to [`cosmic-save-coverage.json`](cosmic-save-coverage.json) and a regression test. PR checks require a declaration for added root HTML pages, game launcher pages, and conventional game/app `index.html` entry points. Reviewers must also check features added inside an existing page and nonstandard routes. Upstream provider listings are not proof of save support.

```js
// After authentication/hydration and before initializing the game:
const slot = cloud.openSaveSlot('my-game', 'campaign', {schema: 1});
const saved = slot?.read();
const campaign = saved ?? emptyCampaign();

// After the game commits a checkpoint:
slot?.write(serializeCampaign(campaign));
```

A write persists locally first, schedules Cloud sync, and queues offline work. A stale handle cannot overwrite a changed slot, switch to another account, or replace an unknown schema. Treat such an error as a cue to stop saving and reload/reconcile deliberately, not to re-read and blindly overwrite. Disjoint managed slot edits can reconcile when the legacy snapshot hasn't diverged; concurrent changes to the same slot keep both copies for the existing conflict review. When replacing an older schema, migrate and test the previous data deliberately (for example, read the old slot and write a separate new slot); don't reuse slot names for unrelated state.

## Native storage adapter pattern

Read only the feature's known progress records/files from IndexedDB, OPFS, or a virtual filesystem. On boot, hydrate first, validate the slot payload, and import it into that account's native storage **before** the runtime reads its save. On a successful native commit, serialize that record into the slot. Make native storage account-specific too; never attribute an old unscoped device save to whichever account happens to sign in. Preserve a conflicting native copy for recovery. Do not enumerate or upload arbitrary databases, asset caches, ROMs, downloads, sessions, mailbox vaults, or credentials.

| Surface | Coverage |
| --- | --- |
| Same-origin game/app wrappers | Prelaunch restore and automatic existing localStorage saves; new features should use account-scoped slots. Legacy game keys may still share browser storage across accounts. |
| NoKrillion | Managed slot for new Cloud saves; existing legacy progress retains the previous save route. |
| Music, YouTube, settings | Existing supported metadata and settings sync. Downloaded media stays local. |
| Chat and other server-owned data | Existing account APIs remain authoritative. |
| Native games | Animal Crossing's GCI cards are distinct from its ROM, but need a dedicated adapter. Hollow Knight's asset cache is not progress. Geometry Dash's isolated origin requires a separately supported save bridge; its existing manual backup remains available. |
| External games/apps, including Unreliable Games | No Cosmic capture of private provider state. A listed title is not necessarily a supported Cloud save. |
