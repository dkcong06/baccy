FROM node:24-bookworm-slim AS check
WORKDIR /app
COPY package.json server.js ./
COPY scripts ./scripts
COPY src ./src
COPY test ./test
RUN npm run lint && npm test && npm run build

FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=check --chown=node:node /app/dist ./dist
COPY --from=check --chown=node:node /app/package.json /app/server.js ./
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s CMD node -e "fetch('http://127.0.0.1:8080/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
