'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardBody, Button, Spinner } from '@/components/ui';
import { Header } from '@/components/Header';
import { VerificationBadge } from '@/components/VerificationBadge';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import { useAuth } from '@/context/AuthContext';
import api from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { BadgeCheck, Sparkles, TrendingUp, DollarSign } from 'lucide-react';

const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;

const PERKS = [
  { icon: BadgeCheck, text: 'A verified badge next to your name everywhere on the platform' },
  { icon: Sparkles, text: 'Stand out in Discover, comments, and community posts' },
  { icon: TrendingUp, text: 'Unlock your full analytics dashboard' },
  { icon: DollarSign, text: 'Eligible to run ads on your profile and earn a share of the value' },
];

type CheckoutAppearance = {
  theme: 'stripe';
  labels: 'auto';
  inputs: 'spaced';
  variables: Record<string, string>;
};

type CheckoutFormConfirmEvent = unknown;

interface CheckoutFormInstance {
  mount(selector: string): void;
  on(eventName: 'confirm', listener: (event: CheckoutFormConfirmEvent) => void): void;
}

interface CheckoutSessionInstance {
  createForm(options: { layout: 'expanded' }): CheckoutFormInstance;
  loadActions(): Promise<{
    type: string;
    actions?: { confirm(args: { formConfirmEvent: CheckoutFormConfirmEvent }): Promise<unknown> };
  }>;
}

interface StripeCheckoutInstance {
  initCheckoutFormSdk(options: { clientSecret: string; appearance: CheckoutAppearance }): CheckoutSessionInstance;
}

declare global {
  interface Window {
    Stripe?: (key: string) => StripeCheckoutInstance;
  }
}

const checkoutAppearance: CheckoutAppearance = {
  theme: 'stripe',
  labels: 'auto',
  inputs: 'spaced',
  variables: {
    borderRadius: '4px',
    colorBackground: '#ffffff',
    colorDanger: '#df1b41',
    colorPrimary: '#0570de',
    colorSuccess: '#00c853',
    colorText: '#30313d',
    fontFamily: 'default',
    fontSizeBase: '16px',
    spacingUnit: '4px',
  },
};

function CheckoutForm({ clientSecret }: { clientSecret: string }) {
  const [error, setError] = useState('');
  const [isConfirming, setIsConfirming] = useState(false);

  useEffect(() => {
    let active = true;
    const mountForm = async () => {
      if (!publishableKey || !window.Stripe) {
        setError('Stripe Checkout could not be loaded. Please refresh and try again.');
        return;
      }

      try {
        const stripe = window.Stripe(publishableKey);
        const checkout = stripe.initCheckoutFormSdk({ clientSecret, appearance: checkoutAppearance });
        const form = checkout.createForm({ layout: 'expanded' });
        form.mount('#checkout-form');

        const loadResult = await checkout.loadActions();
        if (!active) return;
        const actions = loadResult.actions;
        if (loadResult.type !== 'success' || !actions) {
          setError('Payment options could not be loaded. Please try again.');
          return;
        }

        form.on('confirm', async (event) => {
          setError('');
          setIsConfirming(true);
          try {
            await actions.confirm({ formConfirmEvent: event });
          } catch (err) {
            logger.error('Premium Checkout confirmation failed', err);
            setError(getErrorMessage(err, 'Your payment could not be confirmed. Please try again.'));
          } finally {
            setIsConfirming(false);
          }
        });
      } catch (err) {
        logger.error('Premium Checkout form initialization failed', err);
        setError(getErrorMessage(err, 'Checkout could not be initialized. Please try again.'));
      }
    };

    void mountForm();
    return () => {
      active = false;
    };
  }, [clientSecret]);

  return (
    <div className="space-y-4">
      {error && <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">{error}</div>}
      {isConfirming && <p className="text-sm text-gray-600">Confirming your payment...</p>}
      <div id="checkout-form" />
    </div>
  );
}

export default function PremiumPage() {
  const { user, isLoading: authLoading } = useRequireAuth();
  const { refreshUser } = useAuth();
  const router = useRouter();
  const [priceCents, setPriceCents] = useState<number | null>(null);
  const [stripeReady, setStripeReady] = useState(false);
  const [isCreatingSession, setIsCreatingSession] = useState(false);
  const [clientSecret, setClientSecret] = useState('');
  const [checkoutError, setCheckoutError] = useState('');
  const [isCompletingSession, setIsCompletingSession] = useState(false);

  useEffect(() => {
    if (window.Stripe) setStripeReady(true);
  }, []);

  useEffect(() => {
    const sessionId = new URLSearchParams(window.location.search).get('session_id');
    if (!sessionId) return;

    let active = true;
    setIsCompletingSession(true);
    api
      .post('/monetization/premium/complete-session', { sessionId })
      .then(async (res) => {
        if (active && res.data.data.status === 'active') {
          await refreshUser();
          router.replace('/dashboard');
        }
      })
      .catch((err) => {
        if (active) {
          logger.error('Premium Checkout completion failed', err);
          setCheckoutError(getErrorMessage(err, 'We could not confirm your payment yet. Please try again.'));
        }
      })
      .finally(() => {
        if (active) setIsCompletingSession(false);
      });

    return () => {
      active = false;
    };
  }, [refreshUser, router]);

  const startCheckout = async () => {
    setCheckoutError('');
    setIsCreatingSession(true);
    try {
      const response = await api.post('/monetization/premium/checkout-session');
      setClientSecret(response.data.data.clientSecret);
    } catch (err) {
      logger.error('Premium Checkout session creation failed', err);
      setCheckoutError(getErrorMessage(err, 'Checkout is temporarily unavailable. Please try again.'));
    } finally {
      setIsCreatingSession(false);
    }
  };

  useEffect(() => {
    api
      .get('/monetization/premium-price')
      .then((res) => setPriceCents(res.data.data.priceCents))
      .catch((err) => logger.error('Failed to load premium price', err));
  }, []);

  if (authLoading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (user.verificationType) {
    return (
      <>
        <Header />
        <main className="bg-gray-50 min-h-screen py-16 px-4">
          <div className="max-w-md mx-auto text-center flex flex-col items-center">
            <VerificationBadge verificationType={user.verificationType} size={40} />
            <h1 className="text-2xl font-bold text-gray-900 mt-4">You&apos;re already verified</h1>
            <p className="text-gray-600 mt-2">
              {user.verificationType === 'ADMIN_GRANTED'
                ? 'Your account was verified by an admin.'
                : 'Your premium verification is active.'}
            </p>
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <Header />

      <main className="bg-gray-50 min-h-screen py-12 px-4">
        <div className="max-w-md mx-auto">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold text-gray-900 mb-2">Get Verified</h1>
            <p className="text-gray-600">Stand out with a verified badge and unlock creator tools.</p>
          </div>

          <Card className="mb-6">
            <CardBody>
              <ul className="space-y-3">
                {PERKS.map((perk) => (
                  <li key={perk.text} className="flex items-start gap-3">
                    <perk.icon size={18} className="text-indigo-600 flex-shrink-0 mt-0.5" />
                    <span className="text-sm text-gray-700">{perk.text}</span>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>

          <Card>
            <CardBody className="p-8">
              {priceCents === null ? (
                <div className="flex justify-center">
                  <Spinner />
                </div>
              ) : publishableKey ? (
                <>
                  <div className="text-center mb-6">
                    <p className="text-3xl font-bold text-gray-900">
                      ${(priceCents / 100).toFixed(2)}
                      <span className="text-base font-normal text-gray-500">/month</span>
                    </p>
                    <p className="text-xs text-gray-500 mt-1">Automatically billed monthly.</p>
                  </div>
                  {checkoutError && (
                    <div className="mb-4 p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
                      {checkoutError}
                    </div>
                  )}
                  {isCompletingSession ? (
                    <div className="flex justify-center">
                      <Spinner />
                    </div>
                  ) : clientSecret ? (
                    <CheckoutForm clientSecret={clientSecret} />
                  ) : (
                    <Button
                      type="button"
                      fullWidth
                      size="lg"
                      isLoading={isCreatingSession}
                      disabled={!stripeReady || isCreatingSession}
                      onClick={startCheckout}
                    >
                      Subscribe for ${(priceCents / 100).toFixed(2)}/month
                    </Button>
                  )}
                </>
              ) : (
                <p className="text-sm text-gray-600 text-center">
                  Premium subscriptions are not available yet. Please check back soon.
                </p>
              )}
            </CardBody>
          </Card>
        </div>
      </main>
    </>
  );
}
