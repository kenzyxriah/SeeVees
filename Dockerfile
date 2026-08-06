# --- Stage 1: Build the React Frontend ---
# We use a Node.js image to build the static React assets.
FROM node:20-alpine AS frontend-builder
WORKDIR /frontend

# Copy package files and install dependencies (including axios and react-router-dom)
COPY frontend/package*.json ./
RUN npm install

# Copy the rest of the frontend source code and compile
COPY frontend/ ./
RUN npm run build

# --- Stage 2: Build the FastAPI Backend & Bundle Frontend ---
FROM python:3.11-slim-bookworm

# Set environment variables
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

# Install system dependencies
RUN apt-get update && \
    apt-get install -y --fix-missing --no-install-recommends \
    wget ca-certificates curl && \
    update-ca-certificates && \
    rm -rf /var/lib/apt/lists/*

# Copy and install Python dependencies
COPY backend/requirements.txt .
RUN --mount=type=cache,target=/root/.cache/pip \
    pip install --upgrade pip && \
    pip install -r requirements.txt

# Copy backend code to working directory
COPY backend/ .
RUN chmod +x ./entrypoint.sh

# Copy the compiled static frontend files from Stage 1 into the backend's directory
COPY --from=frontend-builder /frontend/dist /app/frontend/dist

# Expose port
EXPOSE 8080
CMD ["./entrypoint.sh"]