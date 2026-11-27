import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { claimCampaign, getCampaign, listActiveSubscribers, markCampaignSent } from "@/lib/admin-data";
import { campaignMail, emailConfigured, sendMail, sendMailBatch } from "@/lib/email";

// POST { campaignId }              -> sends the campaign to every active subscriber (once).
// POST { campaignId, test: true }  -> sends only to ADMIN_NOTIFY_EMAIL so the draft can be proofread.
export async function POST(request: Request) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  if (!emailConfigured()) return NextResponse.json({ error: "Configura RESEND_API_KEY y EMAIL_FROM para enviar correos." }, { status: 503 });
  try {
    const body = await request.json();
    const campaignId = String(body.campaignId || "");
    if (body.test === true) {
      const to = process.env.ADMIN_NOTIFY_EMAIL;
      const draft = await getCampaign(campaignId);
      if (!to) return NextResponse.json({ error: "Define ADMIN_NOTIFY_EMAIL para recibir pruebas." }, { status: 503 });
      if (!draft) return NextResponse.json({ error: "No se encontró la campaña." }, { status: 404 });
      const ok = await sendMail({ ...campaignMail(to, draft), subject: `[Prueba] ${draft.subject}` });
      return ok ? NextResponse.json({ ok: true, test: true, to }) : NextResponse.json({ error: "No se pudo enviar la prueba." }, { status: 502 });
    }
    const subscribers = await listActiveSubscribers();
    if (!subscribers.length) return NextResponse.json({ error: "No hay suscriptores activos." }, { status: 409 });
    const campaign = await claimCampaign(campaignId); // throws if it was already sent
    const sent = await sendMailBatch(subscribers.map((subscriber) => campaignMail(subscriber.email, campaign)));
    const saved = await markCampaignSent(campaign.id, sent);
    return NextResponse.json({ campaign: saved, sent, total: subscribers.length });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "No se pudo enviar la campaña." }, { status: 400 });
  }
}
