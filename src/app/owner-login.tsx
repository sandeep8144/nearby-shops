import React from 'react';

import { SignIn } from '@/components/SignIn';

/** Sign-in screen, opened on the Shop owner side (customers can switch at the top). */
export default function OwnerLogin() {
  return <SignIn initialRole="owner" />;
}
