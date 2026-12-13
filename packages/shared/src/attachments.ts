const MB = 1024 * 1024;

/** An unset or empty variable takes the default: compose files pass unset ones on as ''. */
const setting = (name: string, fallback: number) => Number(process.env[name] || fallback);

/** Attachments one email may carry, all together, before encoding. Set per instance. */
export const maxAttachmentSizeMb = () => setting('MAX_ATTACHMENT_SIZE_MB', 10);

export const maxAttachmentCount = () => setting('MAX_ATTACHMENTS_COUNT', 10);

/** The same limit in base64 characters, the form attachments arrive in. */
export const maxAttachmentBase64Length = () => Math.floor((maxAttachmentSizeMb() * MB * 4) / 3);

/**
 * Bytes a whole message or request needs so that attachments at the limit fit: base64 with the line
 * breaks MIME adds (78 characters for every 76), plus room for the body and headers.
 */
export const maxMessageBytes = () => Math.ceil((maxAttachmentBase64Length() * 78) / 76) + 10 * MB;
