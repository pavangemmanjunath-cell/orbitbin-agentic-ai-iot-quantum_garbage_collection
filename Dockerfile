# The server version: one shared world for all phones. Set HTTPS=1 behind an https address.
FROM node:22-slim AS web
WORKDIR /app
COPY . .
ARG SITE=http://localhost:8080
RUN npm ci --prefix frontend && node tools/build.mjs --base "$SITE"

FROM python:3.13-slim
WORKDIR /app
COPY backend backend
RUN pip install --no-cache-dir -r backend/requirements.txt
COPY --from=web /app/dist dist
COPY --from=web /app/backend/app/shared.json backend/app/shared.json
ENV DATA=/data/orbitbin.db
VOLUME /data
EXPOSE 8080
CMD ["uvicorn", "backend.app.main:app", "--host", "0.0.0.0", "--port", "8080"]
