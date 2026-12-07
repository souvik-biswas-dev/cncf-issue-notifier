# CNCF Issue Notifier (focused v3)

A small GitHub Actions service that watches **10 selected repositories** and emails you the issues worth acting on. It polls every **5 minutes** (GitHub Actions' minimum scheduled interval), uses the built-in `GITHUB_TOKEN`, and persists deduplication state through the Actions cache.

> **Timing:** this is polling, not a GitHub webhook. GitHub may delay scheduled workflow runs, so an email is not guaranteed to arrive within exactly five minutes. Use **Actions → CNCF issue notifier → Run workflow** for an immediate manual check.

## Repositories monitored

| Area | GitHub repository |
|---|---|
| Kubernetes SIG CLI | [`kubernetes/kubectl`](https://github.com/kubernetes/kubectl) |
| OpenTelemetry Collector | [`open-telemetry/opentelemetry-collector`](https://github.com/open-telemetry/opentelemetry-collector) |
| Flux | [`fluxcd/flux2`](https://github.com/fluxcd/flux2) |
| Grafana | [`grafana/grafana`](https://github.com/grafana/grafana) |
| Kyverno | [`kyverno/kyverno`](https://github.com/kyverno/kyverno) |
| Prometheus | [`prometheus/prometheus`](https://github.com/prometheus/prometheus) |
| containerd | [`containerd/containerd`](https://github.com/containerd/containerd) |
| Helm | [`helm/helm`](https://github.com/helm/helm) |
| Envoy | [`envoyproxy/envoy`](https://github.com/envoyproxy/envoy) |
| Istio | [`istio/istio`](https://github.com/istio/istio) |

**Kubernetes SIG CLI note:** `kubernetes/kubectl` is the kubectl issue tracker/mirror. Its repository notes that code changes are submitted to `kubernetes/kubernetes`; the monitor watches the kubectl issue tracker specifically.

## What this version does (v3.1: two lanes)

Each repo has a watch mode in `config.json` -> `repoModes`:

| Mode | You get an email for | Used for |
|---|---|---|
| `all` | every newly opened issue | repos where maintainers respond to outside contributors (OpenTelemetry, Flux, Grafana, Istio trial) |
| `labeled` | only issues with a beginner / help-wanted label, **including old issues that get labeled later** | crowded or slow repos (kubectl, containerd, Helm, Kyverno, Prometheus, Envoy): you only see maintainer-approved work |

In both modes the notifier skips closed issues, bot-authored issues, assigned issues and `excludeLabels`, flags issues where someone already asked to work on them, and ranks focus repos and beginner-labeled issues first. Emails show comment counts and badges.

- Polls every 5 minutes, dedupes through `state.json` in the Actions cache, uses ETags, and never advances the checkpoint after a failed fetch or email.
- Manual runs and a test-email mode are available from the Actions tab.
- The older keyword/AI scoring path still exists for repos set to `scored`.

### Alternatives (added next to the quiet-lane repos)

| Original | Alternative | Why |
|---|---|---|
| Kyverno | `open-policy-agent/gatekeeper` | Same policy-engine space, Go |
| Prometheus | `cortexproject/cortex` | Prometheus-based, you already have a PR there |
| Envoy | `envoyproxy/gateway` | Same ecosystem but Go instead of C++ |
| kubectl | `kubernetes-sigs/kind` | Local-cluster tool like minikube, Go |
| containerd | `podman-container-tools/podman` | Container runtime, you already have a PR there |
| Helm | `kubernetes-sigs/kustomize` | Same job (manifest management), Go |
| Istio | `linkerd/linkerd2` | Service mesh alternative |

They start in `all` mode. If one floods your inbox, set it to `labeled` in `repoModes`; run `npm run health` to compare them with the originals.

### Choosing repos with data

```bash
GITHUB_TOKEN="$(gh auth token)" npm run health            # all configured repos
GITHUB_TOKEN="$(gh auth token)" npm run health -- owner/repo   # any repo
```

Shows, per repo, how many outside-contributor PRs were merged in 90 days, the median time-to-merge, and how many outside PRs are rotting open. Promote a repo to `all` when it merges outsiders quickly; demote it to `labeled` when PRs sit for weeks.

## Required GitHub setup

The workflow uses the automatic `GITHUB_TOKEN` for public GitHub API reads. For email notifications, configure these repository secrets:

1. Open your repository on GitHub → **Settings → Secrets and variables → Actions**.
2. Add `GMAIL_USER` (the Gmail address that sends and receives notifications).
3. Add `GMAIL_APP_PASSWORD` (a Google App Password, not your normal Gmail password).
4. Optional: add `NOTIFY_TO` as a repository variable or environment variable if you want a different destination. By default, mail goes to `GMAIL_USER`.

No Gemini API key is required in this focused configuration.

## Run locally on Ubuntu

Requires Node.js 26.x and npm. The `.nvmrc` file selects Node.js 26 with nvm.

```bash
npm ci
GITHUB_TOKEN="$(gh auth token)" DRY_RUN=1 npm start
```

`DRY_RUN=1` prints matching issue links instead of sending email. The local run writes `state.json` in the current directory; it is intentionally ignored by Git.

Validate the configured repository names:

```bash
GITHUB_TOKEN="$(gh auth token)" npm run validate
```

## Run on GitHub

- Go to **Actions → CNCF issue notifier → Run workflow** to scan immediately. A manual scan sends email only when it finds issues created since the last checkpoint.
- To verify Gmail independently, select **Send a test email** in the manual workflow form. This sends one test message and does not scan repositories or change `state.json`.
- Scheduled checks run every five minutes on the repository's default branch.
- Check the workflow run logs if no email arrives. Confirm the Gmail secrets are present and that the workflow is enabled.

## Change the monitored repositories

Edit `repos` and `repoModes` in `config.json` (`owner/repository` format). `focusRepos` only controls the star marker and ranking in email.

## Runtime versions

- The notifier runs on Node.js 26.x. The GitHub-maintained workflow actions (`checkout`, `setup-node`, and `cache`) currently declare the Node.js 24 action runtime internally; this is separate from the Node.js 26 runtime used by `src/index.mjs`.
- A successful scan with zero new issues intentionally sends no email. The run log prints this explicitly.

## Important limitations

- GitHub Actions schedules are best-effort and may start late, especially during periods of high GitHub load. Five minutes is the minimum supported schedule interval, not a delivery-time guarantee.
- Only open issues are fetched. An issue opened and closed between two polls is not reported (nothing to pick up anyway).
- The first run checks the last 60 minutes (`firstRunLookbackMinutes`). Later runs use the saved last-successful-run timestamp with a two-minute overlap. After a longer outage, the notifier catches up from that checkpoint instead of truncating history to six hours.
- Do not commit Gmail credentials or personal access tokens. Use GitHub Actions secrets.


## Getting notifications faster than GitHub Actions

GitHub Actions cannot guarantee sub-five-minute starts. The code now catches up safely after delays, but it still runs only when the scheduled workflow starts. For faster and more predictable checks, run this same Node.js notifier as a continuously running process on an always-on VPS/server (or on your Ubuntu laptop while it is powered on and connected), using a systemd service/timer at a one-minute interval. A webhook cannot simply be installed on these upstream projects because you do not administer their repositories; their maintainers would have to configure a webhook for you.
