FROM node:24.13.0-alpine3.23@sha256:cd6fb7efa6490f039f3471a189214d5f548c11df1ff9e5b181aa49e22c14383e AS build

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .

# Vite embeds public configuration at build time. Never pass backend credentials.
ARG VITE_API_BASE_URL
ARG VITE_GOOGLE_CLIENT_ID
ARG VITE_UPLOAD_RIGHTS_STATEMENT
ARG VITE_UPLOAD_RIGHTS_VERSION
ARG VITE_UPLOAD_MAX_BYTES
RUN test -n "$VITE_API_BASE_URL" || (echo "VITE_API_BASE_URL must specify the public Gateway origin" >&2; exit 1)
# MSW's dependency-install hook can recreate this file after context filtering.
RUN rm -f public/mockServiceWorker.js && VITE_API_MOCKING=false npm run build

FROM nginx:1.30.6-alpine@sha256:583b7f2fce1cdb8da5ad5c39ebd3c33b98b87d493190e548bdee1fa8c619c311 AS runtime

COPY docker/nginx.conf /etc/nginx/nginx.conf
RUN rm -rf /usr/share/nginx/html/*
COPY --from=build /app/dist /usr/share/nginx/html

USER nginx
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
ENTRYPOINT ["nginx"]
CMD ["-g", "daemon off;"]
