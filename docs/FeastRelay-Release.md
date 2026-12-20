# Operator guide

The workflow builds and tests pull requests and pushes to main. It publishes an archive for successful main runs. An operator on WSL chooses when to deploy. This keeps the SSH private key on the laptop, allows manual GitHub merges and requires no CloudShell session.

## First run

Use the existing GitHub CLI login with repository and workflow access. Confirm that the repository allows GitHub Actions. Review changes under ops and .github/workflows before merging. Require the check job on main where branch rules allow it. Keep pinned action revisions reviewed and up to date.

After merging the pull request, open Actions → FeastRelay CI and release. Wait for the main build to succeed. For an expired artifact, use Run workflow on main. Rerun the preview before promotion.

Run in WSL from the repository root.

```bash
git switch main
git pull --ff-only origin main
export EC2_HOST=52.62.127.83
export EC2_KEY="$HOME/.ssh/aws-learning-key.pem"
bash ops/review.sh
bash ops/deploy.sh --preview
```

Use the current verified public IP. The SSH host key must already be trusted. If SSH reports a mismatch, independently verify the key in the EC2 console before updating your local entry. Do not disable host verification.

The preview downloads the successful main artifact, checks its commit and checksum and inspects the host. It makes no release change. It expects one existing static FeastRelay root under /var/www with index.html and assets. If discovery fails, inspect only root and proxy_pass directives with sudo nginx -T on EC2. Adapt the check after confirming the actual site layout. Avoid guessing a path. Check disk headroom and keep the previous working release.

## Promote a reviewed release

Use a quiet period. The current release must already run DynamoDB with the production namespace. The new code must support the existing table schema. Never use this workflow for the first migration. Do not run old deployment scripts that default to memory. Avoid changes to Vite asset paths without updating the installer.

```bash
bash ops/deploy.sh --deploy
bash ops/review.sh
```

The command verifies the main SHA against GitHub, downloads the successful build, verifies archive integrity, copies it via SCP, and starts a transient systemd unit as ubuntu. It uses the existing standalone Node binary and checks the major version. The package adapts the compiled entry points to bind loopback and serve static assets on the private port. It fails on unexpected entry point changes. A checksum detects corruption. Anyone who controls the trusted workflow can change the release and checksum, so review workflow changes carefully.

The probe on 3081 uses the production store with the scheduler disabled and only requests reads. The script stages static assets, changes the current symlink, restarts the service and verifies the unit, API, runtime settings and HTTPS index. Previous assets remain for cached pages. Traffic can receive brief errors during restart.

## When a check fails

- Before the switch the existing service remains active. An incomplete release directory may remain.
- After the switch a failed host-side check attempts to restore the prior release and index. A failed final external check from WSL does not automatically roll back a healthy host. Confirm which version is running before retrying.
- If SSH drops during transfer, no activation starts until SCP succeeds. If it drops after systemd starts, use the unit name printed in WSL. Inspect the journal and current release before another attempt.
- After a successful deployment with a subsequent application bug, revert the offending change through a reviewed PR and redeploy the compatible main build. Code rollback cannot reverse writes or schema changes.

Read-only EC2 diagnostics

```bash
readlink -f ~/feastrelay/current
sudo systemctl is-active feastrelay nginx
sudo journalctl -u feastrelay -n 40 --no-pager
curl -fsS http://127.0.0.1:3080/api/health
df -h /
```

Retain the last working version and its static assets. No automatic pruning is enabled. Review old archives after verification. The deployment does not install Node, change IAM or Nginx configuration, provision alarms, or create database backups.
