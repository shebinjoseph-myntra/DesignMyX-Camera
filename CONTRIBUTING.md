# Working on DesignMyX Camera

Use Node 24 and the committed npm lockfile. After cloning, run `npm ci` and `npm run setup:git` to enable the local commit guard.

Keep app edits in this repository. Run `git pull --ff-only` before starting work and `npm run check` before committing. Review `git diff --cached` before pushing. For team changes, use a feature branch and a pull request into `main` so CI can validate the change before deployment.

Never commit attendee photos, names or stored wall records; `.env` files; moderator codes; credentials; dependency directories; generated builds; or backups. Store deployed secrets in the host's environment and attendee data on its persistent disk.

The repository guard checks common credential patterns and forbidden runtime paths. It is a guardrail, not proof that every possible secret or privacy issue has been detected. If a real secret is ever committed, revoke/rotate it and coordinate removing it from Git history; deleting it in a later commit alone does not remove the old copy.

The final host is selected by the hosting team. See `docs/DEPLOYMENT.md` for the contract and auto-deploy setup.
