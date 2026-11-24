FROM oven/bun:1.4.4 AS dependencies
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

FROM postgres:17-bookworm
COPY --from=dependencies /usr/local/bin/bun /usr/local/bin/bun
RUN groupadd --system gehad && useradd --system --gid gehad --groups postgres --home-dir /app gehad
WORKDIR /app
COPY --from=dependencies /app/node_modules ./node_modules
COPY package.json server.ts firebase-applet-config.json ./
COPY src ./src
COPY deploy/pg_hba.conf /opt/gehad/pg_hba.conf
COPY deploy/migrations /opt/gehad/migrations
COPY deploy/start.sh /usr/local/bin/gehad-start
RUN chmod 0755 /usr/local/bin/gehad-start
ENTRYPOINT ["/usr/local/bin/gehad-start"]
