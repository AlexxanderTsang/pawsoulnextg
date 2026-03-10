# PawSoul NextG UAT Execution Guide

This guide deploys a UAT environment from this repository using Docker Compose:
- Web app (Nginx): `http://<server>:8080`
- Backend API: `http://<server>:3001`
- MQTT broker: `mqtt://<server>:1883`
- Web container proxies `/api/*` to backend, so browser traffic can stay same-origin.

## 1. Prerequisites

On the target VM (Ubuntu 22.04+ recommended):

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl gnupg openssl
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg
echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo $VERSION_CODENAME) stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker $USER
```

Re-login after adding your user to the `docker` group.

## 2. Prepare repository

```bash
git clone <your-repo-url> pawsoul-nextg-uat
cd pawsoul-nextg-uat
```

## 3. Prepare MQTT credentials

Generate a password file for broker auth (username must match backend env file):

```bash
mkdir -p deploy/mosquitto
docker run --rm -it \
  -v "$PWD/deploy/mosquitto:/mosquitto/config" \
  eclipse-mosquitto:2 \
  mosquitto_passwd -c /mosquitto/config/password.txt pawsoul_uat
```

## 4. Prepare backend UAT environment

```bash
cp backend/.env.uat.example backend/.env.uat
```

Set required secrets in `backend/.env.uat`:
- `JWT_SECRET`
- `ENCRYPTION_KEY`
- `MQTT_PASSWORD` (must match the password you created for `pawsoul_uat`)
- `FRONTEND_URL` (use your UAT domain when available)

## 5. Deploy

```bash
docker compose -f docker-compose.uat.yml build
docker compose -f docker-compose.uat.yml up -d
```

Check status:

```bash
docker compose -f docker-compose.uat.yml ps
docker compose -f docker-compose.uat.yml logs -f backend
```

## 6. Smoke tests

Health:

```bash
curl http://localhost:3001/health
curl http://localhost:8080/health
curl http://localhost:8080/healthz
```

Auth registration:

```bash
curl -X POST http://localhost:8080/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email":"uat-user@example.com",
    "password":"UatPassword123!",
    "confirmPassword":"UatPassword123!"
  }'
```

## 7. Domain / TLS (recommended for UAT)

Put an ALB, Nginx reverse proxy, or Cloudflare in front of:
- `:8080` for web
- `:3001` for API

Then set:
- `FRONTEND_URL=https://app-uat.<your-domain>`

Use managed certificates (ACM/Cloudflare) and only expose HTTPS publicly.

## 8. Update / rollback

Update to new version:

```bash
git pull
docker compose -f docker-compose.uat.yml build
docker compose -f docker-compose.uat.yml up -d
```

Rollback quickly:

```bash
git checkout <previous-tag-or-commit>
docker compose -f docker-compose.uat.yml build
docker compose -f docker-compose.uat.yml up -d
```

## 9. Notes

- Data persists in `backend/data` and Docker volumes (`mqtt_data`, `mqtt_log`).
- This UAT stack uses SQLite by design; keep a single backend replica for consistency.
- Full API integration in frontend is still partial in this codebase; UI includes prototype flows.
