# The main checker (server.js) as an image. Built on GitHub's runner by .github/workflows/image-web.yml, never on uk-vps
# (the 19 Oct 2026 OOM outage came from docker builds on the production box). Secrets come from the box .env at run
# time, never from this repo (it is public).
#   docker build -t ghcr.io/jagat-it-uk-ltd/veh-bike-mot-check:<sha7> --build-arg BUILD_COMMIT=<sha> .
#
# Since 12 Dec 2026 the paid report needs four packages: pdfkit (the PDF), pdfjs-dist and @napi-rs/canvas (the blurred
# page pictures, drawn on the server so no clear text reaches a browser before payment), nodemailer (the report email).
# Orders live in Node's own SQLite (node:sqlite, Node 22.13+) on the /app/data volume.
#
# Pinned to the node:22-alpine release (Node 22.23.4, Alpine 3.24.3) whose layers other containers on uk-vps already
# run on (SLIM-RECIPE R9). Bump only with the other sites.
ARG NODE_IMAGE=node:22-alpine@sha256:fe4f6d74e20370acb04ad889077d14d0f64a9c8ea6a42bc60cddf1e844699914

FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --fetch-retries=5 --fetch-retry-mintimeout=20000 --fetch-retry-maxtimeout=120000 --omit=dev --no-audit --no-fund && rm -rf /root/.npm

FROM ${NODE_IMAGE}
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json server.js client.js guides-data.json assets.b64 ./
COPY lib ./lib
COPY report ./report
COPY assets/fonts ./assets/fonts
RUN mkdir -p /app/data && chown node:node /app/data
ARG BUILD_COMMIT=unknown
# /healthz prints this, so a deploy can be checked against the git sha from outside.
ENV BUILD_COMMIT=$BUILD_COMMIT
ENV NODE_ENV=production
ENV PORT=8080
ENV DATA_DIR=/app/data
ENV NODE_OPTIONS=--disable-warning=ExperimentalWarning
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 CMD wget -qO- http://127.0.0.1:8080/healthz >/dev/null || exit 1
CMD ["node", "server.js"]
