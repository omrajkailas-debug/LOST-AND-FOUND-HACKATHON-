FROM node:24-alpine AS client-build
WORKDIR /app/client
COPY client/package.json client/package-lock.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

FROM node:24-alpine
ENV NODE_ENV=production
ENV PORT=5000
ENV DATABASE_PATH=/data/detective.sqlite
ENV UPLOADS_PATH=/data/uploads
ENV DEMO_MODE=false
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev
COPY server/ ./
COPY --from=client-build /app/client/dist /app/client/dist
RUN mkdir -p /data/uploads /app/server/uploads && chown -R node:node /data /app/server/uploads
USER node
EXPOSE 5000
CMD ["npm","start"]
