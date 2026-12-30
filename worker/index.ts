// Handles /api/* only. Everything else is a static file from ./out (see wrangler.jsonc).

const CONTACT_FROM = { email: "no-reply@oddward.space", name: "Contact Form" };
const CONTACT_TO = "hey@oddward.space";
const MAX_BODY_BYTES = 20_000;
// Other sites whose contact forms post here.
const ALLOWED_ORIGINS = new Set(["https://garden.oddward.space"]);

interface Env {
  EMAIL: {
    send(message: {
      from: { email: string; name: string };
      to: string;
      replyTo: string;
      subject: string;
      text: string;
      html: string;
    }): Promise<{ messageId: string }>;
  };
}

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

const clean = (value: unknown, maxLength: number) =>
  typeof value === "string" && value.trim().length <= maxLength ? value.trim() : "";

async function sendContactMessage(request: Request, env: Env, source: string): Promise<Response> {
  const body = await request.text();
  if (body.length > MAX_BODY_BYTES) {
    return Response.json({ error: "Message is too long" }, { status: 413 });
  }

  let data: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(body);
    if (typeof parsed !== "object" || parsed === null) throw new Error("not an object");
    data = parsed as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }

  // Hidden field that people never see: only bots fill it. Pretend it worked.
  if (data.website) return Response.json({ ok: true });

  const name = clean(data.name, 100).replace(/\s+/g, " ");
  const email = clean(data.email, 254);
  const message = clean(data.message, 5000);
  if (!name || !message || !/^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(email)) {
    return Response.json({ error: "Please fill in every field" }, { status: 400 });
  }

  try {
    await env.EMAIL.send({
      from: CONTACT_FROM,
      to: CONTACT_TO,
      replyTo: email,
      subject: `Contact via ${source}`,
      text: `Name: ${name}\nEmail: ${email}\n\n${message}`,
      html: `<p>From: ${escapeHtml(name)} (${escapeHtml(email)})</p><p style="white-space:pre-wrap">${escapeHtml(message)}</p>`,
    });
    return Response.json({ ok: true });
  } catch (error) {
    const code = (error as { code?: string }).code ?? "unknown";
    console.error("Contact email failed", code, error instanceof Error ? error.message : error);
    return Response.json({ error: "Message could not be sent" }, { status: 502 });
  }
}

const worker = {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (new URL(request.url).pathname !== "/api/send") {
      return Response.json({ error: "Not found" }, { status: 404 });
    }

    const origin = request.headers.get("Origin") ?? "";
    const crossOrigin = ALLOWED_ORIGINS.has(origin);

    let response: Response;
    if (request.method === "OPTIONS" && crossOrigin) {
      response = new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Methods": "POST",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Max-Age": "86400",
        },
      });
    } else if (request.method === "POST") {
      response = await sendContactMessage(request, env, crossOrigin ? new URL(origin).hostname : "oddward.space");
    } else {
      response = Response.json({ error: "Method not allowed" }, { status: 405, headers: { Allow: "POST" } });
    }

    response.headers.set("Vary", "Origin");
    if (crossOrigin) response.headers.set("Access-Control-Allow-Origin", origin);
    return response;
  },
};

export default worker;
