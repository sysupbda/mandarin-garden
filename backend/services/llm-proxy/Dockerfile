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
WORKDIR /app/services/llm-proxy
RUN cargo build --release
RUN rm -rf src

# Copy actual source code
COPY backend/services/llm-proxy/src ./src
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
COPY --from=builder /app/services/llm-proxy/target/release/llm-proxy /usr/local/bin/llm-proxy

# Set ownership
RUN chown appuser:appuser /usr/local/bin/llm-proxy

# Switch to non-root user
USER appuser

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:3000/health || exit 1

# Expose port
EXPOSE 3000

# Run the binary
CMD ["llm-proxy"]