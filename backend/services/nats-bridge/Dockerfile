# Multi-stage build for Rust service
FROM rust:1.75-slim AS builder

# Install build dependencies
RUN apt-get update && apt-get install -y \
    pkg-config \
    libssl-dev \
    && rm -rf /var/lib/apt/lists/*

# Create app directory
WORKDIR /app

# Copy workspace Cargo files
COPY backend/Cargo.toml /app/Cargo.toml
COPY backend/services/llm-proxy/Cargo.toml /app/services/llm-proxy/Cargo.toml
COPY backend/services/nats-bridge/Cargo.toml /app/services/nats-bridge/Cargo.toml
COPY backend/shared/models/Cargo.toml /app/shared/models/Cargo.toml

# Create dummy source files for caching dependencies
RUN mkdir -p services/llm-proxy/src services/nats-bridge/src shared/models/src && \
    echo "fn main() {}" > services/llm-proxy/src/main.rs && \
    echo "fn main() {}" > services/nats-bridge/src/main.rs && \
    echo "" > shared/models/src/lib.rs

# Build dependencies (cached layer)
WORKDIR /app/services/nats-bridge
RUN cargo build --release
RUN rm -rf src

# Copy actual source code
COPY backend/services/nats-bridge/src ./src
COPY backend/shared /app/shared

# Build the actual application
RUN touch src/main.rs && cargo build --release

# Runtime stage
FROM debian:bookworm-slim

# Install runtime dependencies
RUN apt-get update && apt-get install -y \
    ca-certificates \
    libssl3 \
    && rm -rf /var/lib/apt/lists/*

# Create non-root user
RUN useradd -m -u 1000 appuser

# Copy binary from builder
COPY --from=builder /app/services/nats-bridge/target/release/nats-bridge /usr/local/bin/nats-bridge

# Set ownership
RUN chown appuser:appuser /usr/local/bin/nats-bridge

# Switch to non-root user
USER appuser

# No exposed ports (connects to NATS as client)

# Run the binary
CMD ["nats-bridge"]