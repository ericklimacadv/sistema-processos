# Build only in the administrator-approved Cloudflare deployment workflow.
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends clamav-daemon clamav-freshclam ca-certificates && rm -rf /var/lib/apt/lists/*
# Force a new official signature download for each dated release; no network at runtime.
ARG SIGNATURE_DAY
RUN test -n "$SIGNATURE_DAY" && mkdir -p /run/clamav /var/lib/clamav && chown clamav:clamav /run/clamav /var/lib/clamav && freshclam --stdout
WORKDIR /opt/scanner
COPY service.mjs clamd.mjs ./
COPY clamd.conf.example ./clamd.conf
COPY cloudflare/container-service.mjs ./container-service.mjs
USER clamav
EXPOSE 8788
CMD ["node","/opt/scanner/container-service.mjs"]
