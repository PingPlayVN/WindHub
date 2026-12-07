# Render Free Tier / Container Deployment for WindHub Rust P2P Signaling Server
FROM rust:1.85-slim AS builder
WORKDIR /app
COPY Cargo.toml Cargo.lock* ./
COPY crates ./crates
RUN cargo build --release -p windhub-server

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=builder /app/target/release/windhub-server /usr/local/bin/windhub-server
ENV PORT=10000
EXPOSE 10000
CMD ["windhub-server"]
