FROM node:24 AS builder

# Install curl for health checks
RUN apt-get update && apt-get install -y curl && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./
COPY tsconfig.json ./

RUN npm ci
COPY src/ ./src/

RUN npm run build

EXPOSE 3000

CMD ["npm", "start"]
