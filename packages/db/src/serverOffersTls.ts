import {connect} from 'node:net';

/** Asks as the PostgreSQL protocol does: an SSLRequest, answered with one byte, S or N. */
export function serverOffersTls(databaseUrl: string, timeoutMs = 5000): Promise<boolean> {
  const url = new URL(databaseUrl);
  // A socket directory, which never uses TLS
  if (url.searchParams.get('host')?.startsWith('/')) return Promise.resolve(false);

  return new Promise(resolve => {
    const socket = connect({
      host: url.searchParams.get('host') ?? decodeURIComponent(url.hostname).replace(/^\[|\]$/g, ''),
      port: Number(url.port || 5432),
    });
    const finish = (offered: boolean) => {
      socket.destroy();
      resolve(offered);
    };
    socket.setTimeout(timeoutMs, () => finish(false));
    // An unreachable server is reported by the connection that follows
    socket.once('error', () => finish(false));
    socket.once('connect', () => socket.write(Buffer.from([0, 0, 0, 8, 4, 210, 22, 47])));
    socket.once('data', answer => finish(answer.toString('latin1', 0, 1) === 'S'));
  });
}
