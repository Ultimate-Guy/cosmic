# Cosmic Game Bridge
The optional bridge uses protocol \`cosmic.game-bridge\`, version 1. Packets contain only \`protocol\`, \`version\`, \`type\`, and \`payload\`, with a maximum serialized size of 4,096 characters.

Supported events are \`ready\`, \`capabilities\`, \`score\`, \`game-over\`, \`pause\`, \`resume\`, and \`error\`. The wrapper checks both the iframe window reference and the explicit HTTP(S) origin and never sends replies to a wildcard target.

**Game telemetry is untrusted.** It cannot prove user identity, grant XP, unlock achievements, or be treated as a verified score. Only pause and resume are exposed as host-to-game commands. Cross-origin redirects may disable the bridge; ordinary games that do not opt into this protocol continue loading normally.
