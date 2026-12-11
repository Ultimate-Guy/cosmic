# Deployment

[Production](https://cosmicv2.v75ultimate.workers.dev/) runs on Cloudflare Workers Static Assets. The repository can stay private: the deployment workflow publishes the site independently of GitHub Pages. GitHub Pages is an optional mirror, not a prerequisite. The build excludes Worker source, deployment configuration, and test tooling from the public static bundle. Cosmic's Entry gate still controls access to protected site routes.
