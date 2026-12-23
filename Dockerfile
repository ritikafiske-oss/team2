FROM node:20-alpine

WORKDIR /usr/src/app

# Copy package files and install production dependencies
COPY package*.json ./
RUN npm ci --only=production

# Copy the rest of the application source
COPY . .

# Expose the app port (adjust if your .env uses a different port)
EXPOSE 3000

# Run migrations and start the app
CMD ["sh", "-c", "npx knex migrate:latest && npm start"]
