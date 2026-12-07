FROM node:20-bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive \
    PYTHONUNBUFFERED=1 \
    LGBM_DEVICE=cpu \
    TZ=Asia/Kolkata

RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    python3-pip \
    libgomp1 \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# 1. Install Python ML dependencies
COPY ml/requirements.txt /app/ml/requirements.txt
RUN pip3 install --no-cache-dir --break-system-packages -r /app/ml/requirements.txt

# 2. Install Backend dependencies
COPY backend/package*.json /app/backend/
RUN cd /app/backend && npm ci --omit=dev

# 3. Install Frontend dependencies & build static bundle
COPY frontend/package*.json /app/frontend/
RUN cd /app/frontend && npm ci
COPY frontend/ /app/frontend/
RUN cd /app/frontend && npm run build && rm -rf /app/frontend/node_modules

# 4. Copy Backend & ML source
COPY backend/ /app/backend/
COPY ml/ /app/ml/
COPY start-railway.sh /app/start-railway.sh
RUN sed -i 's/\r$//' /app/start-railway.sh && chmod +x /app/start-railway.sh

EXPOSE 5000
CMD ["/app/start-railway.sh"]
