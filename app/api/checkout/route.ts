export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import { supabaseServidor } from '../../../lib/supabase-server';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2024-06-20' as any,
});

// Solo paquetes reales del estudio
const PRECIOS_VALIDOS = new Set([
  'price_1UCvY9PXqkbuRJkatIwCDBWw',
  'price_1UCvfNPXqkbuRJka0Trdg8UO',
  'price_1UCvjAPXqkbuRJkaF7V8zcEw',
  'price_1UCvo1PXqkbuRJkaOJUcfZ7M',
  'price_1UCvovPXqkbuRJkauMH3Ffkg',
  'price_1UCvq3PXqkbuRJkapXnB8gQ5',
]);

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { priceId } = body;

    if (!priceId || !PRECIOS_VALIDOS.has(priceId)) {
      return NextResponse.json({ error: 'Paquete no valido' }, { status: 400 });
    }

    // La identidad sale de la sesion, nunca de lo que mande el navegador
    const token = (request.headers.get('authorization') || '').replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'Inicia sesion para comprar' }, { status: 401 });
    const { data: auth, error: errorAuth } = await supabaseServidor().auth.getUser(token);
    if (errorAuth || !auth.user) {
      return NextResponse.json({ error: 'Sesion no valida' }, { status: 401 });
    }

    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://controlbalancestudio.com';

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      allow_promotion_codes: true,
      line_items: [{ price: priceId, quantity: 1 }],
      mode: 'payment',
      customer_email: auth.user.email || undefined,
      success_url: `${baseUrl}/dashboard?pago=exitoso`,
      cancel_url: `${baseUrl}/?pago=cancelado`,
      metadata: { userId: auth.user.id },
    });

    return NextResponse.json({ url: session.url });
  } catch (error: any) {
    console.error('Error critico en el checkout de Stripe:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
