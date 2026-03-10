FROM node:20-slim

WORKDIR /app

COPY package*.json ./
RUN npm install --no-audit --no-fund

COPY tsconfig.json ./
COPY src ./src

RUN mkdir -p /app/data

ENV NODE_ENV=uat
ENV PORT=3001

EXPOSE 3001

CMD ["npx", "tsx", "src/index.ts"]
