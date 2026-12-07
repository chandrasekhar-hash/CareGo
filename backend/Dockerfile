FROM node:24-slim

WORKDIR /app/backend

ENV NODE_ENV=production
ENV PORT=8787

COPY backend/package.json ./
RUN npm install --omit=dev --no-audit --no-fund

COPY shared /app/shared
COPY backend/tsconfig.json ./
COPY backend/data ./data
COPY backend/src ./src

RUN mkdir -p /app/backend/.cache/private-documents

EXPOSE 8787

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8787) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "--experimental-strip-types", "src/server.ts"]
