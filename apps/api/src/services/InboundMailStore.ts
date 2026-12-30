import type {Readable} from 'node:stream';

import {DeleteObjectCommand, GetObjectCommand, S3Client} from '@aws-sdk/client-s3';
import signale from 'signale';

import {AWS_SES_ACCESS_KEY_ID, AWS_SES_REGION, AWS_SES_SECRET_ACCESS_KEY} from '../app/constants.js';

/** Where SES stored a received email: the `action` of a receipt rule that delivers to S3 */
export interface StoredMail {
  bucketName: string;
  objectKey: string;
}

/**
 * Always Amazon S3, with the SES credentials: SES can only deliver to a bucket on AWS, while the
 * `S3_*` settings are for uploads and usually point at Minio. The bucket itself needs no setting,
 * since every notification names it.
 */
const s3 = new S3Client({
  region: AWS_SES_REGION,
  // SES may deliver to a bucket in another region than its own
  followRegionRedirects: true,
  credentials: {
    accessKeyId: AWS_SES_ACCESS_KEY_ID,
    secretAccessKey: AWS_SES_SECRET_ACCESS_KEY,
  },
});

/** The received emails SES delivers to S3, when the receipt rule is set up that way. */
export class InboundMailStore {
  /** The original message, streamed: it can be 40 MB */
  public static async open({bucketName, objectKey}: StoredMail): Promise<Readable> {
    const {Body} = await s3.send(new GetObjectCommand({Bucket: bucketName, Key: objectKey}));

    if (!Body) {
      throw new Error(`Received email ${objectKey} in ${bucketName} has no content`);
    }

    return Body as Readable;
  }

  /**
   * Drop the original once it is recorded: Plunk does not keep raw messages. Never throws, since
   * the email is already in; the bucket's expiry rule removes what is left behind.
   */
  public static async remove({bucketName, objectKey}: StoredMail): Promise<void> {
    try {
      await s3.send(new DeleteObjectCommand({Bucket: bucketName, Key: objectKey}));
    } catch (error) {
      signale.warn(`[INBOUND] Could not delete ${objectKey} from ${bucketName}:`, error);
    }
  }
}
