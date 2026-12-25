import {createHash, generateKeyPairSync, type KeyObject, randomBytes, sign} from 'node:crypto';

import type {PasskeyResponse} from '@plunk/shared';
import {isoCBOR} from '@simplewebauthn/server/helpers';

const sha256 = (data: string | Buffer) => createHash('sha256').update(data).digest();

interface Ceremony {
  challenge: string;
  origin: string;
}

/** Stands in for a browser and its authenticator: makes one passkey and signs with it. */
export class SoftwarePasskey {
  public readonly id = randomBytes(32).toString('base64url');
  private readonly privateKey: KeyObject;
  private readonly publicKey: Uint8Array;
  private counter = 0;

  public constructor(private readonly rpId: string) {
    const pair = generateKeyPairSync('ec', {namedCurve: 'P-256'});
    const {x, y} = pair.publicKey.export({format: 'jwk'});
    this.privateKey = pair.privateKey;
    // A COSE key: EC2, ES256, P-256
    this.publicKey = isoCBOR.encode(
      new Map<number, number | Uint8Array>([
        [1, 2],
        [3, -7],
        [-1, 1],
        [-2, new Uint8Array(Buffer.from(x!, 'base64url'))],
        [-3, new Uint8Array(Buffer.from(y!, 'base64url'))],
      ]),
    );
  }

  /** The answer to navigator.credentials.create() */
  public create({challenge, origin}: Ceremony): PasskeyResponse {
    const id = Buffer.from(this.id, 'base64url');
    const length = Buffer.alloc(2);
    length.writeUInt16BE(id.length);
    // User present, credential data included
    const authData = Buffer.concat([this.authData(0x41), Buffer.alloc(16), length, id, this.publicKey]);
    const attestation = isoCBOR.encode(
      new Map<string, unknown>([
        ['fmt', 'none'],
        ['attStmt', new Map()],
        ['authData', new Uint8Array(authData)],
      ]) as Parameters<typeof isoCBOR.encode>[0],
    );

    return this.envelope({
      clientDataJSON: this.clientData('webauthn.create', challenge, origin).toString('base64url'),
      attestationObject: Buffer.from(attestation).toString('base64url'),
      transports: ['internal'],
    });
  }

  /** The answer to navigator.credentials.get(). User present, not verified: a security key's touch. */
  public get({challenge, origin}: Ceremony): PasskeyResponse {
    this.counter += 1;
    const authData = this.authData(0x01);
    const clientData = this.clientData('webauthn.get', challenge, origin);

    return this.envelope({
      clientDataJSON: clientData.toString('base64url'),
      authenticatorData: authData.toString('base64url'),
      signature: sign('sha256', Buffer.concat([authData, sha256(clientData)]), this.privateKey).toString('base64url'),
    });
  }

  private authData(flags: number): Buffer {
    const counter = Buffer.alloc(4);
    counter.writeUInt32BE(this.counter);
    return Buffer.concat([sha256(this.rpId), Buffer.from([flags]), counter]);
  }

  private clientData(type: string, challenge: string, origin: string): Buffer {
    return Buffer.from(JSON.stringify({type, challenge, origin, crossOrigin: false}));
  }

  private envelope(response: Record<string, unknown>): PasskeyResponse {
    return {id: this.id, rawId: this.id, type: 'public-key', response, clientExtensionResults: {}};
  }
}
