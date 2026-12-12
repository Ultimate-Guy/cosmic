# Deployment

[Production](https://cosmicv2.v75ultimate.workers.dev/) runs on Cloudflare Workers Static Assets. The repository can stay private: the deployment workflow publishes the site independently of GitHub Pages. GitHub Pages is an optional mirror, not a prerequisite. The build excludes Worker source, deployment configuration, and test tooling from the public static bundle. Cosmic's Entry gate still controls access to protected site routes.

## Private source, playable site

Keep the repository private if the goal is to keep new source revisions out of public forks. The Cloudflare site remains the user-facing deployment and uses its existing Entry and account checks. The repository's visibility does not change an existing fork's visibility or remove earlier copies. Browser-delivered HTML, JavaScript, and game assets remain readable to the users that receive them; they must not contain credentials or privileged authorization logic.

Keep the admin password, Entry code, and backup credentials in GitHub/Cloudflare secrets. Owner checks belong in the Worker; a regular Entry cookie is not an admin session. The asset ignore file excludes Worker source, database setup files, deployment tools, internal docs, and CI probes. The optional Pages mirror, if configured on a public repository, filters the same paths out of its artifact.
