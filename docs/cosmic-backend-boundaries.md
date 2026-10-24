# Cosmic backend responsibility map
- \`worker.js\` is the existing Worker router and static-asset front door.
- \`USERNAME_REGISTRY\` is the existing account/session Durable Object and owns account-backed feature data; the feature suite does not add a Durable Object class or migration.
- \`/api/chat\`, \`/api/rooms/:code\`, and \`/api/cosmic-events\` remain the existing Chat, Rooms, and event entry points.
- Account-backed writes use the existing authenticated account and canonical server-side username. Client flags, UI state, and game-reported scores are not authorization or proof of achievement.
- User preference choices do not overwrite synced/local data automatically. Public profiles are opt-in, and support replies/review changes are ownership-checked server-side.
