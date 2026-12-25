#!/usr/bin/env bash
# One time move of bikemotcheckuk.cloud onto the image path, run FROM THE MAC (nothing is printed but env NAMES):
#   scp docker-compose.web.yml uk-vps:/root/bikemotcheck.compose.tmp
#   ssh uk-vps bash -s < ops/box-setup.sh
# Then: gh workflow run image-web.yml -R JAGAT-IT-UK-LTD/veh-bike-mot-check --ref main
# Then the webhook (Manager tool create-webhook-from-box.sh, events checkout.session.completed
# checkout.session.async_payment_succeeded, charge.refunded, account acct_1Uje6rBVCyX961Fp, url https://bikemotcheckuk.cloud/api/stripe/webhook).
# SHOP_OPEN=1 is added by hand once the keys are in place. Never prove it with a real supplier lookup (R, 14 Dec 2026:
# no paid call while testing); lib/guard.js refuses any supplier call without a live paid Stripe session.
# Rollback: cd /docker/bikemotcheck && docker compose up -d
set -euo pipefail
umask 077
mkdir -p /root/bikemotcheck/data
chown 1000:1000 /root/bikemotcheck/data
chmod 700 /root/bikemotcheck/data
[ -f /root/bikemotcheck.compose.tmp ] && mv /root/bikemotcheck.compose.tmp /root/bikemotcheck/docker-compose.web.yml
chmod 644 /root/bikemotcheck/docker-compose.web.yml
[ -e /root/bikemotcheck/.env ] && cp -p /root/bikemotcheck/.env /root/bikemotcheck/.env.before-setup-$(date -u +%Y%m%d%H%M)
python3 - <<'PY'
import os
def read(p):
    d = {}
    for l in open(p).read().split("\n"):
        if "=" in l and not l.lstrip().startswith("#"):
            k, v = l.split("=", 1); d[k.strip()] = v.strip().strip('"').strip("'")
    return d
old = read("/docker/bikemotcheck/.env"); geo = read("/root/jagatgeo/.env"); mq = read("/root/motorquote/.env")
out = {}
for k in ["DVSA_CLIENT_ID", "DVSA_CLIENT_SECRET", "DVSA_API_KEY", "DVSA_TOKEN_URL", "DVSA_SCOPE", "HISTORY_ENDPOINT"]:
    if old.get(k): out[k] = old[k]
out["STRIPE_SECRET_KEY"] = geo["STRIPE_SECRET_KEY"]      # shared GB account
out["HISTORY_API_KEY"] = mq["ONEAUTO_API_KEY"]           # One Auto, the only key on the box
out["ICO_NUMBER"] = "ZC257468"
for k in ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS"]: out[k] = mq[k]
p = "/root/bikemotcheck/.env"
fd = os.open(p + ".new", os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
os.write(fd, "".join(k + "=" + v + "\n" for k, v in out.items()).encode()); os.close(fd)
os.replace(p + ".new", p)
print("names:", " ".join(out), "| empty:", [k for k, v in out.items() if not v] or "none",
      "| stripe live:", out["STRIPE_SECRET_KEY"].startswith(("sk_live_", "rk_live_")))
PY
