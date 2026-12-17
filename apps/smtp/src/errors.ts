/** A refusal the client is told about: smtp-server replies with `responseCode` and the message. */
export class SmtpError extends Error {
  public constructor(
    message: string,
    public readonly responseCode: number,
  ) {
    // The reply is a single line
    super(message.replace(/[\r\n]+/g, ' '));
  }
}

/** The message itself is refused; sending it again would fail the same way. */
export const REJECTED = 554;
/** Something on our side or a rate limit; the client should try again. */
export const TRY_AGAIN = 451;
export const TOO_MANY_RECIPIENTS = 452;
export const TOO_LARGE = 552;

/** The SMTP reply for an error response of POST /v1/send. */
export function fromApiError(status: number, body: string): SmtpError {
  const temporary = status === 429 || status >= 500;
  return new SmtpError(
    `Failed to send email: ${apiErrorMessage(body) ?? `the API answered ${status}`}`,
    temporary ? TRY_AGAIN : REJECTED,
  );
}

function apiErrorMessage(body: string): string | undefined {
  try {
    const {error} = JSON.parse(body) as {error?: {message?: string; errors?: {field: string; message: string}[]}};
    const fields = error?.errors?.map(({field, message}) => `${field}: ${message}`);
    return fields?.length ? fields.join('; ') : error?.message;
  } catch {
    // A proxy in front of the API answers in HTML
    return undefined;
  }
}
