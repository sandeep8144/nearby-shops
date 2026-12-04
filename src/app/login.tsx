import React from 'react';

import { SignIn } from '@/components/SignIn';

/** Sign-in screen, opened on the Customer side (shop owners can switch at the top). */
export default function CustomerLogin() {
  return <SignIn initialRole="customer" />;
}
