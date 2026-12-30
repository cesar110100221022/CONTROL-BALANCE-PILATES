import { NextResponse } from 'next/server';
import { Resend } from 'resend';
import { supabaseServidor } from '../../../lib/supabase-server';
import { enviarWhatsAppPlantilla, WHATSAPP_ADMIN } from '../../../lib/whatsapp';

const resend = new Resend(process.env.RESEND_API_KEY);
const esc = (v: any) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

export async function POST(request: Request) {
  try {
    const token = (request.headers.get('authorization') || '').replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'Inicia sesion' }, { status: 401 });
    const { data: auth, error: errorAuth } = await supabaseServidor().auth.getUser(token);
    if (errorAuth || !auth.user) return NextResponse.json({ error: 'Sesion no valida' }, { status: 401 });

    const body = await request.json();
    const tipo = body.tipo || 'RESERVA';
    const datos = body.datos || body;
    const { nombreCliente, telefono, dia, clase, horario, creditosRestantes } = datos;
    const numeroLimpio = telefono ? String(telefono).replace(/\D/g, '') : '';
    const correoAdmin = process.env.ADMIN_EMAIL || 'controlbalancestudio26@gmail.com';

    let subject = '', tituloHtml = '', colorTema = '#059669', mensajeExtra = '';
    if (tipo === 'RESERVA') {
      subject = `Nueva Reserva: ${nombreCliente}`; tituloHtml = '¡Tienes una nueva reserva!';
      mensajeExtra = 'El sistema desconto su credito y aparto la cama de forma automatica.';
    } else if (tipo === 'CANCELACION') {
      subject = `Cancelacion: ${nombreCliente} libero una cama`; tituloHtml = '¡Una alumna ha cancelado!'; colorTema = '#dc2626';
      mensajeExtra = 'Se libero una cama. Si hay lista de espera, aparece en tu Panel de Control.';
    } else if (tipo === 'LISTA_ESPERA') {
      subject = `Lista de Espera: ${nombreCliente}`; tituloHtml = '¡Alguien se formo en la fila!'; colorTema = '#f59e0b';
      mensajeExtra = 'Esta clienta no alcanzo cama y espera que alguien cancele.';
    } else {
      return NextResponse.json({ error: 'Tipo no valido' }, { status: 400 });
    }

    const { error } = await resend.emails.send({
      from: 'Control Balance <onboarding@resend.dev>',
      to: [correoAdmin],
      subject,
      html: `<div style="font-family:sans-serif;color:#333;padding:20px">
        <h2 style="color:${colorTema}">${tituloHtml}</h2><p>${mensajeExtra}</p>
        <ul style="background:#f5efe6;padding:20px;border-radius:8px;list-style:none">
          <li><strong>Alumna:</strong> ${esc(nombreCliente || 'No especificado')}</li>
          <li><strong>WhatsApp:</strong> <a href="https://wa.me/${numeroLimpio}">${esc(telefono || 'No especificado')}</a></li>
          <li><strong>Dia:</strong> ${esc(dia || 'No especificado')}</li>
          <li><strong>Horario:</strong> ${esc(horario || 'No especificado')}</li>
          <li><strong>Clase:</strong> ${esc(clase || 'No especificada')}</li>
          <li><strong>Creditos restantes:</strong> ${esc(creditosRestantes ?? 'N/A')}</li>
        </ul></div>`,
    });
    // WhatsApp: aviso a la encargada y confirmacion a la alumna (si esta configurado)
    const avisoAdmin = `${tituloHtml} ${nombreCliente || ''} · ${dia || ''} ${horario || ''} · Creditos: ${creditosRestantes ?? 'N/A'}`;
    await enviarWhatsAppPlantilla(WHATSAPP_ADMIN, 'aviso_admin', [avisoAdmin]);
    if (tipo === 'RESERVA' && numeroLimpio) {
      await enviarWhatsAppPlantilla(numeroLimpio, 'confirmacion_reserva', [String(nombreCliente || ''), String(dia || ''), String(horario || ''), String(creditosRestantes ?? '')]);
    }
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
