# Container image of the Nuluvium MCP server (stdio), for the Docker MCP Catalog and any other
# container setup. It installs the published npm package at a pinned version and bakes in the
# circuit files, so the server starts in seconds and needs no download at run time.
#
#   docker build -t nuluvium-mcp mcp
#   docker run -i --rm -e NULUVIUM_MNEMONIC -v nuluvium-data:/data nuluvium-mcp
#
# The agent's secret comes from NULUVIUM_MNEMONIC (never baked into the image). The order schedule
# lives in /data: mount a volume there, or pending pieces are lost when the container stops.

FROM node:22-slim

ARG NULUVIUM_MCP_VERSION=0.6.0
RUN npm install -g "@nuluvium/mcp@${NULUVIUM_MCP_VERSION}" && npm cache clean --force

ENV NULUVIUM_ARTIFACTS=/opt/nuluvium/artifacts \
    NULUVIUM_HOME=/data
# Download the circuit files once, at build time; the SDK checks each against its pinned hash.
RUN mkdir -p /opt/nuluvium /data && nuluvium-mcp --prepare && chown -R node:node /data

USER node
VOLUME ["/data"]
ENTRYPOINT ["nuluvium-mcp"]
