import {type AddressInfo, createServer, type Server} from 'node:net';

import {afterEach, describe, expect, it} from 'vitest';

import {serverOffersTls} from '../serverOffersTls.js';

describe('serverOffersTls', () => {
  let server: Server | undefined;
  afterEach(() => server?.close());

  const listen = async (answer: string) => {
    const running = createServer(socket => socket.once('data', () => socket.write(answer)));
    server = running;
    await new Promise<void>(resolve => running.listen(0, '127.0.0.1', resolve));
    return `postgresql://u:p@127.0.0.1:${(running.address() as AddressInfo).port}/db`;
  };

  it.each([
    ['S', true],
    ['N', false],
  ])('reads the answer %s', async (answer, offered) => {
    expect(await serverOffersTls(await listen(answer))).toBe(offered);
  });

  it('says no when nothing listens or answers', async () => {
    expect(await serverOffersTls('postgresql://u:p@127.0.0.1:1/db')).toBe(false);
    expect(await serverOffersTls(await listen(''), 50)).toBe(false);
  });
});
