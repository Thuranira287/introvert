import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';

export interface ChargeResult {
  success: boolean;
  paymentIntentId?: string;
  requiresAction?: boolean;
  clientSecret?: string;
  failureReason?: string;
}

const PREMIUM_PURPOSE = 'premium_verification';
const CURRENCY = 'usd';
const CHECKOUT_API_VERSION = '2026-12-16.endive';

/**
 * Stripe wrapper. Unlike the optional integrations elsewhere in this
 * codebase, an unconfigured instance never simulates success: granting a
 * paid badge without a real, verified charge would be worse than failing,
 * so every method throws a 503 until STRIPE_SECRET_KEY is set.
 *
 * Payment methods are tokenized client-side (Stripe.js / native SDK), so
 * raw card data never reaches this server. Charges that need Strong
 * Customer Authentication (3D Secure) return requiresAction plus a client
 * secret; the client completes authentication and the server then verifies
 * the PaymentIntent itself before fulfilling.
 */
@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);
  private readonly stripe: Stripe | null;
  private readonly checkoutStripe: Stripe | null;

  constructor(private readonly config: ConfigService) {
    const secretKey = this.config.get<string>('STRIPE_SECRET_KEY');
    this.stripe = secretKey ? new Stripe(secretKey) : null;
    this.checkoutStripe = secretKey ? new Stripe(secretKey, { apiVersion: CHECKOUT_API_VERSION }) : null;
  }

  async createPremiumCheckoutSession(userId: string, expectedAmountCents: number): Promise<{ clientSecret: string }> {
    const stripe = this.requireCheckoutStripe();
    const priceId = this.config.get<string>('STRIPE_PREMIUM_PRICE_ID');
    const frontendUrl = this.config.get<string>('FRONTEND_URL') || 'http://localhost:3000';

    if (!priceId || !/^price_[A-Za-z0-9]+$/.test(priceId)) {
      throw new ServiceUnavailableException('A valid STRIPE_PREMIUM_PRICE_ID is required for premium Checkout.');
    }

    try {
      const price = await stripe.prices.retrieve(priceId);
      if (
        !price.active ||
        price.currency !== CURRENCY ||
        price.unit_amount !== expectedAmountCents ||
        price.recurring?.interval !== 'month' ||
        price.recurring.interval_count !== 1
      ) {
        throw new ServiceUnavailableException('The configured Stripe Price must be active and match the monthly premium plan.');
      }

      const session = await stripe.checkout.sessions.create({
        ui_mode: 'form',
        mode: 'subscription',
        line_items: [{ price: priceId, quantity: 1 }],
        billing_address_collection: 'auto',
        phone_number_collection: { enabled: false },
        automatic_tax: { enabled: false },
        payment_method_collection: 'always',
        submit_type: 'auto',
        integration_identifier: 'custom_embedded_web_0001',
        return_url: `${frontendUrl.replace(/\/+$/, '')}/premium?session_id={CHECKOUT_SESSION_ID}`,
        client_reference_id: userId,
        metadata: { userId, purpose: PREMIUM_PURPOSE },
        subscription_data: { metadata: { userId, purpose: PREMIUM_PURPOSE } },
      });

      if (!session.client_secret) {
        this.logger.error(`Stripe Checkout session for user ${userId} did not return a client secret`);
        throw new ServiceUnavailableException('Checkout could not be initialized. Please try again later.');
      }

      return { clientSecret: session.client_secret };
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      this.logger.error(`Stripe Checkout session creation failed for user ${userId}`, error as Error);
      throw new ServiceUnavailableException('Checkout is temporarily unavailable. Please try again shortly.');
    }
  }

  async retrieveCheckoutSession(sessionId: string): Promise<Stripe.Checkout.Session> {
    try {
      return await this.requireCheckoutStripe().checkout.sessions.retrieve(sessionId, {
        expand: ['invoice', 'subscription'],
      });
    } catch (error) {
      this.logger.error(`Stripe Checkout session retrieval failed for session ${sessionId}`, error as Error);
      throw new ServiceUnavailableException('Checkout verification is temporarily unavailable. Please try again shortly.');
    }
  }

  async retrieveSubscription(subscriptionId: string): Promise<Stripe.Subscription> {
    try {
      return await this.requireCheckoutStripe().subscriptions.retrieve(subscriptionId);
    } catch (error) {
      this.logger.error(`Stripe subscription retrieval failed for subscription ${subscriptionId}`, error as Error);
      throw new ServiceUnavailableException('Subscription verification is temporarily unavailable. Please try again shortly.');
    }
  }

  async retrieveInvoice(invoiceId: string): Promise<Stripe.Invoice> {
    try {
      return await this.requireCheckoutStripe().invoices.retrieve(invoiceId);
    } catch (error) {
      this.logger.error(`Stripe invoice retrieval failed for invoice ${invoiceId}`, error as Error);
      throw new ServiceUnavailableException('Invoice verification is temporarily unavailable. Please try again shortly.');
    }
  }

  constructWebhookEvent(rawBody: Buffer, signature: string): Stripe.Event {
    const stripe = this.requireCheckoutStripe();
    const webhookSecret = this.config.get<string>('STRIPE_WEBHOOK_SECRET');
    if (!webhookSecret) {
      throw new ServiceUnavailableException('Stripe webhook handling is not configured.');
    }

    try {
      return stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
    } catch {
      throw new BadRequestException('Invalid Stripe webhook signature.');
    }
  }

  async chargeForPremiumVerification(
    userId: string,
    paymentMethodId: string,
    amountCents: number,
  ): Promise<ChargeResult> {
    const stripe = this.requireStripe();
    const billingMonth = new Date().toISOString().slice(0, 7);

    try {
      const intent = await stripe.paymentIntents.create(
        {
          amount: amountCents,
          currency: CURRENCY,
          payment_method: paymentMethodId,
          allowed_payment_method_types: ['card'],
          confirm: true,
          description: 'Introvert Corner premium verification',
          metadata: { userId, purpose: PREMIUM_PURPOSE },
        },
        { idempotencyKey: `premium:${userId}:${paymentMethodId}:${billingMonth}` },
      );

      if (intent.status === 'succeeded') {
        return { success: true, paymentIntentId: intent.id };
      }

      if (intent.status === 'requires_action' && intent.client_secret) {
        return {
          success: false,
          requiresAction: true,
          paymentIntentId: intent.id,
          clientSecret: intent.client_secret,
        };
      }

      this.logger.warn(`Premium charge for user ${userId} ended in status ${intent.status}`);
      return { success: false, failureReason: 'The payment could not be completed. Please try another payment method.' };
    } catch (error) {
      if (this.isCardError(error)) {
        return { success: false, failureReason: (error as Error).message };
      }
      this.logger.error(`Stripe charge failed for user ${userId}`, error as Error);
      throw new ServiceUnavailableException('Payment processing is temporarily unavailable. Please try again shortly.');
    }
  }

  /**
   * Confirms with Stripe directly that a PaymentIntent succeeded, belongs
   * to this user, and was for exactly the expected amount. The client's
   * claim that it paid is never trusted.
   */
  async verifyPremiumPayment(userId: string, paymentIntentId: string, expectedAmountCents: number): Promise<ChargeResult> {
    const stripe = this.requireStripe();

    try {
      const intent = await stripe.paymentIntents.retrieve(paymentIntentId);

      const belongsToUser = intent.metadata?.userId === userId && intent.metadata?.purpose === PREMIUM_PURPOSE;
      if (!belongsToUser || intent.amount !== expectedAmountCents || intent.currency !== CURRENCY) {
        this.logger.warn(`Rejected payment verification for user ${userId}: intent ${paymentIntentId} mismatch`);
        return { success: false, failureReason: 'This payment does not match your subscription.' };
      }

      if (intent.status !== 'succeeded') {
        return { success: false, failureReason: 'The payment has not completed.' };
      }

      return { success: true, paymentIntentId: intent.id };
    } catch (error) {
      this.logger.error(`Stripe verification failed for intent ${paymentIntentId}`, error as Error);
      throw new ServiceUnavailableException('Payment verification is temporarily unavailable. Please try again shortly.');
    }
  }

  private requireStripe(): Stripe {
    if (!this.stripe) {
      throw new ServiceUnavailableException(
        'Payments are not configured on this server. Premium verification is unavailable until a payment provider is connected.',
      );
    }
    return this.stripe;
  }

  private requireCheckoutStripe(): Stripe {
    if (!this.checkoutStripe) {
      throw new ServiceUnavailableException(
        'Payments are not configured on this server. Premium Checkout is unavailable until Stripe is connected.',
      );
    }
    return this.checkoutStripe;
  }

  private isCardError(error: unknown): boolean {
    return typeof error === 'object' && error !== null && (error as { type?: string }).type === 'StripeCardError';
  }
}
