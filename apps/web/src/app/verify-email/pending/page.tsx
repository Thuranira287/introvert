'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Button, Card, CardBody } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import api from '@/lib/api';

export default function PendingEmailVerificationPage() {
  const { user, isLoading, logout } = useAuth();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [isSending, setIsSending] = useState(false);

  const resendVerification = async () => {
    setError('');
    setMessage('');
    setIsSending(true);
    try {
      const response = await api.post('/auth/resend-verification');
      setMessage(
        response.data.data.sent
          ? 'A fresh verification link is on its way. Check your inbox and spam folder.'
          : 'We couldn’t send the email. Please contact support so we can help verify your account.',
      );
    } catch {
      setError('We couldn’t send the email. Please try again in a moment.');
    } finally {
      setIsSending(false);
    }
  };

  if (isLoading || !user) {
    return <main className="flex min-h-screen items-center justify-center text-sm text-gray-500">Loading account…</main>;
  }

  if (user.isEmailVerified) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f6f6f3] px-4">
        <Card className="w-full max-w-md">
          <CardBody className="space-y-4 p-8 text-center">
            <h1 className="text-xl font-semibold text-[#344737]">You’re verified</h1>
            <p className="text-sm text-gray-600">Your account is ready.</p>
            <Button fullWidth asChild><Link href="/dashboard">Continue to your corner</Link></Button>
          </CardBody>
        </Card>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f6f6f3] px-4 py-10">
      <Card className="w-full max-w-md">
        <CardBody className="space-y-5 p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#e8ede4] text-xl text-[#52664e]">
            @
          </div>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[#344737]">One quick inbox check</h1>
            <p className="mt-2 text-sm leading-6 text-gray-600">
              Verify <span className="font-medium text-gray-800">{user.email}</span> to unlock your account.
              Check your spam folder if the message isn’t in your inbox.
            </p>
          </div>
          {message && <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{message}</p>}
          {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          <Button fullWidth isLoading={isSending} onClick={resendVerification}>Resend verification email</Button>
          <button onClick={() => void logout()} className="text-sm font-medium text-gray-500 hover:text-gray-800">
            Sign out
          </button>
        </CardBody>
      </Card>
    </main>
  );
}
