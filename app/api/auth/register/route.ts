import { NextResponse } from "next/server";
import { hash } from "bcryptjs";
import { createCredentialsAuthUser } from "@/lib/convex-auth-store";

export const runtime = "nodejs";

type RegisterPayload = {
  email?: string;
  password?: string;
};

function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export async function POST(request: Request) {
  let payload: RegisterPayload;

  try {
    payload = (await request.json()) as RegisterPayload;
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const email = payload.email?.trim().toLowerCase() ?? "";
  const password = payload.password ?? "";

  if (!email || !password) {
    return NextResponse.json({ error: "Email and password are required." }, { status: 400 });
  }

  if (!isValidEmail(email)) {
    return NextResponse.json({ error: "Please provide a valid email address." }, { status: 400 });
  }

  if (password.length < 8) {
    return NextResponse.json(
      { error: "Password must be at least 8 characters long." },
      { status: 400 }
    );
  }

  const passwordHash = await hash(password, 12);
  const result = await createCredentialsAuthUser(email, passwordHash);

  if (!result.created) {
    return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
  }

  return NextResponse.json({ ok: true }, { status: 201 });
}
