# PawSoul NextG - UAT Quick Start

Use the executable runbook:
- [DEPLOYMENT_EXECUTION_GUIDE.md](/Users/alextsang/Documents/IOS/pawsoulNextg/DEPLOYMENT_EXECUTION_GUIDE.md)

Fast path:

```bash
cp backend/.env.uat.example backend/.env.uat
# Fill required secrets in backend/.env.uat
cp .env.uat.example .env.local

docker run --rm -it \
  -v "$PWD/deploy/mosquitto:/mosquitto/config" \
  eclipse-mosquitto:2 \
  mosquitto_passwd -c /mosquitto/config/password.txt pawsoul_uat

docker compose -f docker-compose.uat.yml build
docker compose -f docker-compose.uat.yml up -d

curl http://localhost:3001/health
curl http://localhost:8080/health
curl http://localhost:8080/healthz
```
