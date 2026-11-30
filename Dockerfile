# Stage 1: the release gate. If the content check fails, the build stops and nothing deploys.
FROM node:22-alpine AS check
ARG RELEASE_CHANNEL=release
WORKDIR /app
COPY . .
RUN node scripts/check-content.mjs --channel=${RELEASE_CHANNEL}

# Stage 2: static files only, served by Caddy with strict headers and no access log.
FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=check /app/index.html /srv/index.html
COPY --from=check /app/trace /srv/trace
COPY --from=check /app/boxes /srv/boxes
COPY --from=check /app/blend /srv/blend
COPY --from=check /app/src /srv/src
COPY --from=check /app/content /srv/content
COPY --from=check /app/audio /srv/audio
COPY --from=check /app/fonts /srv/fonts
COPY --from=check /app/vendor /srv/vendor
