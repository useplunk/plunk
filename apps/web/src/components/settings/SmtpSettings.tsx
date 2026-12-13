import type {ConfigResponse} from '@plunk/types';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@plunk/ui';
import {Mail, Server} from 'lucide-react';
import Link from 'next/link';
import type {ReactNode} from 'react';

/** Settings → SMTP: what to fill in to send through a mail client. */
export function SmtpSettings({smtp}: {smtp: ConfigResponse['features']['smtp']}) {
  const isDevelopment = smtp.domain === 'localhost';

  return (
    <div className="space-y-6">
      {isDevelopment && (
        <Card className="border-yellow-200 bg-yellow-50">
          <CardHeader>
            <CardTitle className="text-yellow-900 text-base flex items-center gap-2">
              <Server className="h-4 w-4" />
              Development mode
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-yellow-800">
              SMTP server is running in development mode without TLS encryption. Only use for local testing. For
              production, configure the <code className="bg-yellow-100 px-1 py-0.5 rounded text-xs">SMTP_DOMAIN</code>{' '}
              environment variable and mount TLS certificates.
            </p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5" />
            SMTP server configuration
          </CardTitle>
          <CardDescription>Send through any SMTP client — Outlook, Thunderbird, or your own.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-4">
            <Setting
              label="SMTP server"
              value={smtp.domain}
              hint="Use this hostname in your email client configuration"
            />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Setting
                label="Port (STARTTLS)"
                note={isDevelopment ? 'Plaintext in dev' : 'Recommended'}
                value={smtp.ports?.submission}
                hint={
                  isDevelopment ? 'Runs without encryption in development' : 'Submission port with STARTTLS encryption'
                }
              />
              <Setting
                label="Port (SSL/TLS)"
                note={isDevelopment && 'Not available in dev'}
                value={smtp.ports?.secure}
                hint={isDevelopment ? 'Requires TLS certificates in production' : 'Implicit TLS encryption'}
              />
            </div>
          </div>

          <div className="pt-4 border-t border-neutral-200 space-y-4">
            <h3 className="text-sm font-semibold text-neutral-900">Authentication credentials</h3>
            <Setting label="Username" value="plunk" hint="Always use “plunk” as the username" />
            <div>
              <p className="text-sm font-medium text-neutral-700 mb-2">Password</p>
              <p className="text-sm text-neutral-600">
                Use one of your secret API keys. The key needs Emails: write, and only sends from the domains it allows.{' '}
                <Link
                  href="/settings?tab=general#api-keys"
                  className="font-medium text-neutral-900 underline underline-offset-2"
                >
                  Manage API keys
                </Link>
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function Setting({label, note, value, hint}: {label: string; note?: ReactNode; value: ReactNode; hint: string}) {
  return (
    <div>
      <p className="text-sm font-medium text-neutral-700 mb-2">
        {label}
        {note && <span className="ml-2 text-xs font-normal text-neutral-500">{note}</span>}
      </p>
      <code className="px-3 py-2 bg-neutral-50 rounded-lg text-xs font-mono text-neutral-900 border border-neutral-200 block">
        {value}
      </code>
      <p className="text-xs text-neutral-500 mt-1">{hint}</p>
    </div>
  );
}
