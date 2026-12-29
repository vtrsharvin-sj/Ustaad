# Reporting a security concern

Please keep private details out of public issues, pull requests and screenshots. This includes account tokens, API keys, raw learner backups, audio and sketches containing credentials.

Use **Security → Report a vulnerability** on [the repository security page](https://github.com/vtrsharvin-sj/Ustaad/security) if that option is available. Otherwise, [open a public issue](https://github.com/vtrsharvin-sj/Ustaad/issues/new) asking the maintainer for a private reporting channel. Include only the general area, such as “account sync”, in that request.

In private, include the affected version or commit, the feature involved, the impact and a minimal example using synthetic data. Please omit other people’s records.

## What leaves the browser

- Guest progress and projects use browser storage. Choosing sign-in can add guest work to an account snapshot.
- The tutor can send the question, relevant code, circuit details and topic context to the backend. Voice input sends audio for transcription.
- Cloud compilation sends sketch files to the compiler service. Keep secrets out of sketches and chat.
- The hosted Pages build includes Cloudflare Web Analytics. Clerk handles account sign-in.

Frontend variables prefixed with `VITE_` are public. Store provider secrets on the server. If a secret is exposed, revoke it with its issuer before sharing a redacted report.
