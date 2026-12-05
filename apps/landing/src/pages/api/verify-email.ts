import type {NextApiRequest, NextApiResponse} from 'next';
import type {EmailVerificationResult} from '@plunk/types';
import {UtilitySchemas} from '@plunk/shared';
import {API_URI} from '../../lib/constants';

interface ErrorResponse {
  error: string;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<EmailVerificationResult | ErrorResponse>,
) {
  if (req.method !== 'POST') {
    return res.status(405).json({error: 'Method not allowed'});
  }

  const result = UtilitySchemas.email.safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({error: 'Invalid email format'});
  }

  const {email} = result.data;

  const secretKey = process.env.PLUNK_API_KEY;
  if (!secretKey) {
    console.error('PLUNK_API_KEY is not configured');
    return res.status(500).json({error: 'Service configuration error'});
  }

  try {
    const response = await fetch(`${API_URI}/v1/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${secretKey}`,
      },
      body: JSON.stringify({email}),
    });

    const data = await response.json();

    if (!response.ok) {
      console.error('Plunk API error:', data);
      return res.status(response.status).json({error: data.error?.message || 'Verification failed'});
    }

    return res.status(200).json(data.data);
  } catch (error) {
    console.error('Error verifying email:', error);
    return res.status(500).json({error: 'Internal server error'});
  }
}
