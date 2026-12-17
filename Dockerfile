FROM node:24.22.3-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN printf 'GOOGLE_CLIENT_ID=build\nGOOGLE_CLIENT_SECRET=build\nAUTH_SECRET=build\nMONGO_URI=mongodb://localhost:27017/rezepte\nGEMINI_API_KEY=build\nBRING_EMAIL=build\nBRING_PASSWORD=build\n' > .env
RUN npm run build
RUN npm prune --production

FROM node:24.22.3-alpine
WORKDIR /app
# yt-dlp + instaloader (latest, via venv → PEP668-sicher) für Instagram-/TikTok-Import.
RUN apk add --no-cache python3 py3-pip su-exec \
 && python3 -m venv /opt/ytdlp \
 && /opt/ytdlp/bin/pip install --no-cache-dir -U yt-dlp instaloader pyotp \
 && ln -s /opt/ytdlp/bin/yt-dlp /usr/local/bin/yt-dlp \
 && yt-dlp --version
COPY --from=builder /app/build build/
COPY --from=builder /app/node_modules node_modules/
COPY scripts ./scripts
COPY package.json .
COPY docker-entrypoint.sh /usr/local/bin/
# App läuft als `node`, nicht als root (siehe docker-entrypoint.sh).
ENV HOME=/home/node
EXPOSE 3000
ENV NODE_ENV=production
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:3000/ || exit 1
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "build"]
