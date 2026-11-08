import { createRemoteJWKSet, jwtVerify } from 'jose';
import { unauthorized } from '../errors';

export interface GoogleIdentity {
  email: string;
  name: string | null;
}

/** Turns the credential Google's sign-in button hands the browser into a verified identity. */
export type GoogleVerifier = (credential: string) => Promise<GoogleIdentity>;

const JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

/**
 * Verifies a Google ID token: signature against Google's published keys, issuer, audience (our
 * client id), expiry, and that Google itself verified the email address.
 */
export function createGoogleVerifier(clientId: string): GoogleVerifier {
  return async (credential) => {
    try {
      const { payload } = await jwtVerify(credential, JWKS, {
        issuer: ['https://accounts.google.com', 'accounts.google.com'],
        audience: clientId,
      });
      if (payload.email_verified !== true || typeof payload.email !== 'string') throw new Error('email not verified');
      return { email: payload.email.trim().toLowerCase(), name: typeof payload.name === 'string' ? payload.name : null };
    } catch {
      throw unauthorized('Google sign-in could not be verified. Please try again.');
    }
  };
}
