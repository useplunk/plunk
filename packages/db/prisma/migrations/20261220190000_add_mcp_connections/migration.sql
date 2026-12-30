-- The hosted MCP server: its OAuth state, and the AI apps users connected.
--
-- api_requests is large and written on every request. Adding a nullable column without a default only
-- touches the catalog, so it does not rewrite the table. No lock_timeout, matching the other
-- migrations: the container entrypoint runs `migrate deploy`, and a failed one keeps the service down.

-- AlterTable
ALTER TABLE "api_requests" ADD COLUMN     "mcpConnectionId" TEXT;

-- CreateTable
CREATE TABLE "oauth_records" (
    "id" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "grantId" TEXT,
    "expiresAt" TIMESTAMP(3),
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "oauth_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mcp_connections" (
    "id" TEXT NOT NULL,
    "grantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "clientName" TEXT NOT NULL,
    "allProjects" BOOLEAN NOT NULL DEFAULT false,
    "readOnly" BOOLEAN NOT NULL DEFAULT false,
    "canCreateProjects" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "mcp_connections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mcp_connection_projects" (
    "connectionId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,

    CONSTRAINT "mcp_connection_projects_pkey" PRIMARY KEY ("connectionId","projectId")
);

-- CreateIndex
CREATE INDEX "oauth_records_grantId_idx" ON "oauth_records"("grantId");

-- CreateIndex
CREATE INDEX "oauth_records_expiresAt_idx" ON "oauth_records"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "mcp_connections_grantId_key" ON "mcp_connections"("grantId");

-- CreateIndex
CREATE INDEX "mcp_connections_userId_revokedAt_idx" ON "mcp_connections"("userId", "revokedAt");

-- CreateIndex
CREATE INDEX "mcp_connections_clientId_idx" ON "mcp_connections"("clientId");

-- CreateIndex
CREATE INDEX "mcp_connection_projects_projectId_idx" ON "mcp_connection_projects"("projectId");

-- AddForeignKey
ALTER TABLE "mcp_connections" ADD CONSTRAINT "mcp_connections_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mcp_connection_projects" ADD CONSTRAINT "mcp_connection_projects_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "mcp_connections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mcp_connection_projects" ADD CONSTRAINT "mcp_connection_projects_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

