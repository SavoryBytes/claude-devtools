/**
 * Shared logic for turning an active SSH connection into a registered,
 * active ServiceContext.
 *
 * Extracted so the IPC (`ssh:connect`, renderer-initiated) and HTTP sidecar
 * (`POST /api/ssh/connect`, externally-initiated) paths build the context
 * identically instead of drifting — the HTTP path previously skipped this
 * step entirely, leaving `SshConnectionManager` "connected" while the
 * registry (and therefore every session/project read) stayed on whatever
 * context was active before.
 */

import { createLogger } from '@shared/utils/logger';
import { dirname, join } from 'path';

import { ServiceContext } from './ServiceContext';

import type { ServiceContextRegistry } from './ServiceContextRegistry';
import type { SshConnectionManager } from './SshConnectionManager';

const logger = createLogger('Service:SshServiceContext');

/**
 * Builds (or rebuilds) the `ssh-<host>` ServiceContext from the connection
 * manager's current connection, registers it, and switches the registry's
 * active context to it. Destroys any stale context of the same id first
 * (reconnection case).
 */
export function createSshServiceContext(
  connectionManager: SshConnectionManager,
  registry: ServiceContextRegistry,
  host: string
): ServiceContext {
  const provider = connectionManager.getProvider();
  const remoteProjectsPath = connectionManager.getRemoteProjectsPath() ?? undefined;
  const remoteTodosPath = remoteProjectsPath ? join(dirname(remoteProjectsPath), 'todos') : undefined;

  const contextId = `ssh-${host}`;

  if (registry.has(contextId)) {
    logger.info(`Destroying existing SSH context: ${contextId}`);
    registry.destroy(contextId);
  }

  const sshContext = new ServiceContext({
    id: contextId,
    type: 'ssh',
    fsProvider: provider,
    projectsDir: remoteProjectsPath,
    todosDir: remoteTodosPath,
  });

  registry.registerContext(sshContext);
  sshContext.start();
  registry.switch(contextId);

  return sshContext;
}
