'use client';

import { createAuthClient } from 'better-auth/react';
import { passkeyClient } from '@better-auth/passkey/client';
import { polarClient } from '@polar-sh/better-auth/client';

export const authClient = createAuthClient({
  plugins: [passkeyClient(), polarClient()],
});
