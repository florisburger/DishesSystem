FROM node:20-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm install --production

# Copy application files
COPY . .

# Create data and uploads directories
RUN mkdir -p /app/data /app/public/uploads

# Set environment variables
ENV NODE_ENV=production
ENV PORT=3000
ENV DB_PATH=/app/data/dishes.db

# Expose port
EXPOSE 3000

# Start the application
CMD ["node", "server.js"]
