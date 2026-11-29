# DataServer — zero-dependency Node host for the canonical Laegna number databases.
#
# The image is Alpine-based and runs as the unprivileged "node" user. The server
# only reads the repository (canonical JSON in LaeGOS-Skydrive/Examples and the
# static site at the repo root); it never writes to the data files.

FROM node:26-alpine

# Refresh the OS packages so the final image carries current security fixes.
RUN echo "os-refresh 2026-11-29" && apk upgrade --no-cache

WORKDIR /app

# No npm install step is needed: DataServer uses Node built-ins only.
COPY . .

ENV NODE_ENV=production \
    PORT=3000

EXPOSE 3000

USER node

CMD ["node", "LaeGOS-Skydrive/DataServer/server.js"]
