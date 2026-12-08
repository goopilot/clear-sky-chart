FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production PORT=4173 HOST=0.0.0.0

COPY --chown=node:node package.json server.js app.js core.js styles.css index.html ./

USER node
EXPOSE 4173

CMD ["npm", "start"]
