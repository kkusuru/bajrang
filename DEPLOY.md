# Deploying to bajrangacadamy.com (Azure Ubuntu VM + Cloudflare Tunnel, free plan)

```
 You: git push ──► GitHub Actions: lint · types · unit · e2e ──(all pass)──► SSH ──► Azure VM (Ubuntu)
                                                                                   deploy/deploy.sh
 Visitor ──► https://bajrangacadamy.com ──► Cloudflare (DNS, HTTPS, DDoS protection)
                                               ▲  encrypted tunnel, opened *outbound* by the VM
                                               │
             Azure VM:  [cloudflared] ─► [app :3000] ─► [Postgres 18]    [nightly backup]
```

- **No web ports open on the VM.** Only SSH (22) is allowed in. Visitors reach the app through a **Cloudflare Tunnel**, which the VM opens outbound. HTTPS certificates come from Cloudflare; you don't install any.
- **Why a tunnel and not an A record pointing at the VM?** The app reads each visitor's real IP from Cloudflare's `CF-Connecting-IP` header, so login rate-limiting works per person. That is only safe when the app can't be reached any other way.
- **Everything runs in Docker:** the Next.js app, PostgreSQL, cloudflared and a backup job. The image is built **on the VM** (x86-64 or ARM both work), so no image registry is needed.
- **Deploys:** every push to `main` is tested. If everything passes, that exact commit is built and deployed on the VM.

**Time needed:** about an hour the first time, plus however long your domain's nameserver change takes (minutes to a few hours).

### Before you start

- [ ] The Azure VM's **public IP**, **admin username** (the one you chose when creating the VM, e.g. `azureuser` or `bajrang`) and its **SSH private key** (`.pem` file Azure let you download, or your own key)
- [ ] Login for the **registrar** where you bought `bajrangacadamy.com` (GoDaddy, Hostinger, Namecheap, BigRock, …)
- [ ] Your **Cloudflare** account (free plan) and the **GitHub** repo (`esskay01/academy`)
- [ ] A terminal on your PC: **Git Bash** or **PowerShell** (both have `ssh` and `scp`)

In the commands below, replace `<VM_IP>`, `<USER>` and `<KEY>` (path to the private key) with your values.

---

## Part 1 — Check the Azure VM

In the **Azure portal**, open your VM.

**1a. Size, disk and IP** (*Overview* page):

| Item | Recommended | Why |
|---|---|---|
| Size | **2 vCPU / 4 GB RAM or more** (e.g. `B2s`, `B2as_v2`) | Building the app needs ~2–3 GB of memory. A 1 GB size (`B1s`, free-tier `B2ats_v2`/`B2pts_v2`) works only with the swap file in Part 3, and builds are slow. |
| Image | **Ubuntu Server 24.04 LTS** | What the scripts are tested on. |
| OS disk | **64 GB** if possible | Docker images and build cache need space; Azure's default 30 GB fills up over time. *(Resize: stop the VM → Disks → OS disk → Size + performance.)* |
| Public IP | **Static** | GitHub deploys to this IP. *Networking → click the public IP → Configuration → Assignment: Static.* (Standard-SKU IPs are static by default.) |

**1b. Turn off auto-shutdown.** Azure often enables it on new VMs, which takes the site offline every night. *Operations → Auto-shutdown → Off → Save.*

**1c. Firewall (Network Security Group).** Open *Networking → Network settings* and look at the **inbound port rules**:

| Port | Rule |
|---|---|
| 22 (SSH) | **Allow.** GitHub Actions deploys over SSH from changing IPs, so the source must be *Any*. That's safe because only key logins are allowed (checked in Part 3). |
| 80, 443, 3000, 5432 | **Not needed — delete these rules if they exist.** |

Outbound stays at the default *Allow all* (cloudflared needs outbound 443 and 7844).

**1d. Connect from your PC:**

```bash
ssh -i <KEY> <USER>@<VM_IP>
```

If Windows says the key's permissions are too open, run this in PowerShell once and retry:

```powershell
icacls <KEY> /inheritance:r /grant:r "$($env:USERNAME):R"
```

Tip: add this to `C:\Users\<you>\.ssh\config` and from then on just type `ssh academy-vm`:

```
Host academy-vm
  HostName <VM_IP>
  User <USER>
  IdentityFile <KEY>
```

---

## Part 2 — Put bajrangacadamy.com on Cloudflare

Skip to Part 3 if the domain already shows **Active** in your Cloudflare dashboard.

1. In the **Cloudflare dashboard** (dash.cloudflare.com), click **Add → Connect a domain** (older screens: *Add a site*). Enter `bajrangacadamy.com` (no `www`), keep *Quick scan for DNS records*, and choose the **Free** plan.
2. Cloudflare shows the DNS records it found. **Delete any `A`, `AAAA` or `CNAME` records for `bajrangacadamy.com` (`@`) and `www`** — usually the registrar's parking page. The tunnel creates its own records in Part 5, and it refuses if one already exists. Keep `MX`/`TXT` records if you use email on this domain.
3. Cloudflare gives you **two nameservers** like `xxx.ns.cloudflare.com` and `yyy.ns.cloudflare.com`.
4. At your **registrar**, find the domain's *Nameservers* setting, choose *custom nameservers*, and replace the existing ones with Cloudflare's two. Turn **DNSSEC off** at the registrar if it's on (you can re-enable it later from Cloudflare).
5. Back in Cloudflare, click **Check nameservers**. When the domain's status becomes **Active** (you also get an email), continue. This usually takes minutes, occasionally up to 24 hours. You can do Parts 3–4 meanwhile.
6. Under the domain, open **SSL/TLS → Edge Certificates** and turn on **Always Use HTTPS**.

---

## Part 3 — Prepare the server

**3a. Confirm SSH is key-only.** On the VM:

```bash
sudo sshd -T | grep -E '^(passwordauthentication|permitrootlogin)'
```

You want `passwordauthentication no`. If it says `yes` (you created the VM with a password), make sure your key login works, then:

```bash
echo 'PasswordAuthentication no' | sudo tee /etc/ssh/sshd_config.d/99-no-password.conf
sudo systemctl restart ssh
```

**3b. Add swap if the VM has less than 4 GB of RAM** (`free -h` shows the total):

```bash
sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
free -h        # Swap: 4.0Gi
```

**3c. Install Docker and clone the repo.** From your PC, in the project folder, copy the setup script to the VM. Note the **`:~`** at the end — without it `scp` just makes a local copy named after the server (that's what the stray file `bajrang@20.41.219.217` in the project folder is; you can delete it).

```bash
scp -i <KEY> deploy/setup-server.sh <USER>@<VM_IP>:~
```

Then on the VM:

```bash
bash setup-server.sh git@github.com:esskay01/academy.git
```

The script updates Ubuntu, installs Docker, and creates a **read-only deploy key**, which it prints before pausing:
1. On GitHub open **esskay01/academy → Settings → Deploy keys → Add deploy key**.
2. Title `azure-vm`, paste the printed `ssh-ed25519 …` line, leave **Allow write access unticked**, click **Add key**.
3. Back on the VM, press **Enter**. The repo is cloned to `~/bajrang`.

**3d. Log out and back in** so your user can run Docker, and check it:

```bash
exit
ssh -i <KEY> <USER>@<VM_IP>
docker run --rm hello-world        # prints "Hello from Docker!"
```

---

## Part 4 — Make sure GitHub's `main` has this code

The pipeline deploys only from **`main`**. On your PC:

```bash
git status                  # commit anything outstanding first
git push origin main
```

The push starts a run in GitHub's **Actions** tab. Its **Deploy** job fails until Part 7 is done; that's expected.

---

## Part 5 — Create the Cloudflare Tunnel

Since February 2026, tunnels are managed in the **main Cloudflare dashboard**, not the separate Zero Trust dashboard. If your account still shows the old layout, the same screens are under *Zero Trust → Networks → Tunnels*.

**5a. Create the tunnel**
1. In the Cloudflare dashboard's left menu, open **Networking → Tunnels** and click **Create a tunnel**.
2. Choose **Cloudflared**, name it `bajrang-academy`, and save.
3. On the *Install and run connectors* screen, pick **Docker**. The command shown ends in `--token eyJ…`. **Copy only the token** (the long `eyJ…` string) and keep it for Part 6.
4. **Don't run the command shown** — our Docker Compose file runs cloudflared for you. Click **Next** / **Continue**.

**5b. Route the domain to the app.** Open the tunnel's **Routes** tab → **Add route** → **Published application** (older screens call this *Public hostname*). Create **two** routes:

| Field | Route 1 | Route 2 |
|---|---|---|
| Subdomain | *(leave empty)* | `www` |
| Domain | `bajrangacadamy.com` | `bajrangacadamy.com` |
| Path | *(empty)* | *(empty)* |
| Service type | **HTTP** | **HTTP** |
| Service URL | **`app:3000`** | **`app:3000`** |

Use `app:3000` exactly: `app` is the container's name on the Docker network, not `localhost`. Cloudflare creates the proxied DNS records for both names automatically. If it says a record already exists, delete that record under the domain's **DNS → Records** and try again.

**5c. Send `www` to the main address.** The app accepts logins only on one origin, so redirect `www` to the bare domain:
1. Open the domain → **Rules → Overview** → **Create rule → Redirect Rule**, and pick the template **Redirect from WWW to root**.
2. Check it targets `https://bajrangacadamy.com` with status **301** and *Preserve query string* on, then **Deploy**.

---

## Part 6 — Production settings on the VM

```bash
cd ~/bajrang
cp .env.production.example .env
openssl rand -hex 24        # copy → POSTGRES_PASSWORD
openssl rand -base64 32     # copy → BETTER_AUTH_SECRET
nano .env
chmod 600 .env
```

Fill in:

| Setting | Value |
|---|---|
| `PUBLIC_URL` | `https://bajrangacadamy.com` — **exactly this**: https, no `www`, no trailing slash. Login cookies, security checks and the QR codes on ID cards use it. |
| `POSTGRES_PASSWORD` | the `openssl rand -hex 24` output |
| `BETTER_AUTH_SECRET` | the `openssl rand -base64 32` output |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | the first admin account, created on the first deploy. Use a strong password. |
| `CLOUDFLARE_TUNNEL_TOKEN` | the `eyJ…` token from Part 5a |

Save in nano with **Ctrl+O, Enter, Ctrl+X**. Keep a copy of these values in a password manager: you need the database password and auth secret to restore on a new server. `.env` is git-ignored; never commit it.

---

## Part 7 — First deploy, then automatic deploys

**7a. First deploy, by hand on the VM:**

```bash
bash ~/bajrang/deploy/deploy.sh origin/main
```

The first build takes 5–15 minutes (longer on a 1 GB VM). When it prints `Deployed … — healthy`:

```bash
docker compose -f docker-compose.prod.yml ps        # db, app, tunnel, backup: Up; migrate: Exited (0)
docker compose -f docker-compose.prod.yml logs tunnel | grep -i "registered tunnel connection"
```

Then open **https://bajrangacadamy.com** and log in on the **Admin login** tab with `ADMIN_EMAIL` / `ADMIN_PASSWORD`. Also try **https://www.bajrangacadamy.com** — it should land on the bare domain. In Cloudflare, the tunnel's status should now say **Healthy**.

**7b. Let GitHub deploy for you.** On your PC (Git Bash), create a key used only by GitHub Actions:

```bash
ssh-keygen -t ed25519 -f gh_actions_deploy -N "" -C "github-actions"
cat gh_actions_deploy.pub | ssh -i <KEY> <USER>@<VM_IP> 'cat >> ~/.ssh/authorized_keys'
ssh-keyscan -t ed25519 <VM_IP>          # copy the line that starts with the IP → DEPLOY_KNOWN_HOSTS
```

On GitHub: **repo → Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Value |
|---|---|
| `DEPLOY_HOST` | the VM's public IP |
| `DEPLOY_USER` | your VM username |
| `DEPLOY_SSH_KEY` | the **entire** contents of `gh_actions_deploy` (the private key, including the `BEGIN`/`END` lines) |
| `DEPLOY_KNOWN_HOSTS` | the `ssh-keyscan` output line |

Delete the local `gh_actions_deploy` files once they're saved. Then **Actions → the failed run → Re-run all jobs** (or push any change). From now on, **every push to `main` that passes all tests goes live automatically**, and the workflow finishes by checking `https://bajrangacadamy.com/api/auth/ok`.

Optional: to approve each release by hand, use *Settings → Environments → production → Required reviewers*.

---

## Part 8 — Off-server backups (recommended)

The `backup` service already writes a compressed dump every night after 02:00 IST to `~/bajrang/backups` and keeps 14 days. Uploaded photos live in the database, so they're included. To also keep copies off the VM in **Azure Blob Storage** (a few rupees a month at this size):

1. Azure portal → **Storage accounts → Create**: same resource group and region as the VM, *Standard*, **LRS** redundancy. Create it.
2. In the storage account: **Data storage → Containers → + Container**, name `bajrang-backups`, access level **Private**.
3. Auto-delete old copies: **Data management → Lifecycle management → Add a rule** → *Base blobs*, **Delete** blobs **30 days** after creation.
4. Open the container → **Shared access tokens**: permissions **Create** and **Write** only, expiry e.g. 1 year (set a calendar reminder to renew), **Generate SAS token and URL**. Copy the **Blob SAS URL** (`https://<account>.blob.core.windows.net/bajrang-backups?sv=…`).
5. On the VM, add it to `.env` as `BACKUP_UPLOAD_URL=…` (paste it as-is; quoting isn't needed), then:

   ```bash
   cd ~/bajrang
   docker compose -f docker-compose.prod.yml up -d backup
   docker compose -f docker-compose.prod.yml exec backup sh /backup.sh now    # should say "uploaded"
   ```

**Restore a backup** (overwrites the current data):

```bash
cd ~/bajrang
gunzip -c backups/bajrang-YYYY-MM-DD.sql.gz | \
  docker compose -f docker-compose.prod.yml exec -T db psql -U bajrang -d bajrang
```

---

## Day-to-day operations (on the VM, in `~/bajrang`)

| Task | Command |
|---|---|
| Status | `docker compose -f docker-compose.prod.yml ps` |
| Logs | `docker compose -f docker-compose.prod.yml logs -f app` (or `tunnel`, `backup`, `migrate`) |
| Restart the app | `docker compose -f docker-compose.prod.yml restart app` |
| Deploy a specific commit | `bash deploy/deploy.sh <commit-sha>` |
| Roll back | `bash deploy/deploy.sh <previous-good-sha>`* |
| Backup now | `docker compose -f docker-compose.prod.yml exec backup sh /backup.sh now` |
| Free disk space | `docker system prune -af --filter "until=168h"` (old images/build cache; data volumes are kept) |

\*Database migrations only go forward. Rolling back code across a migration may need a restore.

Ubuntu security updates install automatically (`unattended-upgrades`). Reboot now and then when `ls /var/run/reboot-required` exists; all containers restart on their own.

## Troubleshooting

| Symptom | Fix |
|---|---|
| Browser shows Cloudflare **Error 1033** | The tunnel isn't connected. `docker compose -f docker-compose.prod.yml logs tunnel` — usually an incomplete token in `.env`. Fix it, then `docker compose -f docker-compose.prod.yml up -d tunnel`. |
| **502 Bad Gateway** from Cloudflare | The route's service URL is wrong (must be `HTTP` + `app:3000`) or the app container isn't healthy (`ps`, `logs app`). |
| Site doesn't resolve at all | The domain isn't **Active** in Cloudflare yet (nameservers), or the route in Part 5b wasn't saved. |
| Admin saves fail with *"Invalid Server Actions request"* | Next.js requires the request's host to match the browser's origin. In the tunnel route → *Additional application settings → HTTP Settings*, set **HTTP Host Header** = `bajrangacadamy.com`. |
| Login works but you're immediately logged out, or login fails on `www` | `PUBLIC_URL` must be exactly `https://bajrangacadamy.com`, and the `www` redirect (Part 5c) must be on. After changing `.env`, run `deploy.sh` again. |
| Build killed / `exit code 137` | Out of memory. Add swap (Part 3b) or resize the VM. |
| `no space left on device` | `docker system prune -af`, or enlarge the OS disk (Part 1a). |
| Deploy job: `Host key verification failed` | `DEPLOY_KNOWN_HOSTS` doesn't match the VM (e.g. IP changed). Re-run `ssh-keyscan -t ed25519 <VM_IP>` and update the secret. |
| Deploy job: `Permission denied (publickey)` | The `gh_actions_deploy.pub` line isn't in the VM's `~/.ssh/authorized_keys`, or `DEPLOY_USER` is wrong. |
| Deploy job: `Connection timed out` | NSG doesn't allow port 22 from *Any*, the VM is stopped (auto-shutdown?), or the IP changed. |
| Site down every night | Azure auto-shutdown is on (Part 1b). |

## Security notes

- **Only SSH is exposed, key-only.** The app listens on `127.0.0.1:3000` on the VM; never add an NSG rule for 3000 or 5432. If you did, the app's per-visitor rate limiting (which trusts `CF-Connecting-IP`) could be bypassed.
- **Optional extra lock on the admin area:** Cloudflare **Zero Trust → Access → Applications → Add → Self-hosted**, hostname `bajrangacadamy.com`, path `admin`, with a policy allowing only your email (one-time PIN login). Free for up to 50 users.
- **Never commit `.env`.** Rotate `ADMIN_PASSWORD` from the app after the first login if you shared it with anyone.
