# syntax=docker/dockerfile:1
# Daugiapakopis atvaizdas (DG5): deps -> build -> runner (Next.js standalone).

FROM node:22-alpine AS deps
WORKDIR /app
RUN apk add --no-cache libc6-compat openssl
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci

FROM node:22-alpine AS build
WORKDIR /app
RUN apk add --no-cache libc6-compat openssl
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npx prisma generate && npm run build

# Prisma CLI migracijoms – atskirame kataloge su visomis jo priklausomybėmis
# (standalone node_modules turi tik programos vykdymui reikalingus failus).
FROM node:22-alpine AS prisma-cli
WORKDIR /prisma-cli
RUN apk add --no-cache openssl
COPY package-lock.json /tmp/package-lock.json
RUN npm init -y >/dev/null \
  && npm install --no-audit --no-fund \
     "prisma@$(node -p "require('/tmp/package-lock.json').packages['node_modules/prisma'].version")"

FROM node:22-alpine AS runner
WORKDIR /app
RUN apk add --no-cache openssl
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S app && adduser -S app -G app
COPY --from=build /app/public ./public
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
COPY --from=build /app/prisma ./prisma
# Prisma klientas programai; CLI – migracijoms paleidžiant (prisma migrate deploy)
COPY --from=build /app/node_modules/@prisma ./node_modules/@prisma
COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=prisma-cli /prisma-cli/node_modules ./prisma-cli/node_modules
# Vietinė nuotraukų saugykla (IMAGE_STORAGE=local); production naudoja Supabase Storage
RUN mkdir -p /app/uploads && chown app:app /app/uploads
USER app
EXPOSE 3000
CMD ["sh", "-c", "node prisma-cli/node_modules/prisma/build/index.js migrate deploy --schema prisma/schema.prisma && node server.js"]
