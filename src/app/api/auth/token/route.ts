import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getSessionUser, SESSION_COOKIE_NAME } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const cookieStore = cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

    if (!token) {
      return NextResponse.json({ error: "No active token" }, { status: 401 });
    }

    return NextResponse.json({ token });
  } catch (error) {
    console.error("[AUTH_TOKEN_ERROR]", error);
    return NextResponse.json({ error: "Failed to retrieve token" }, { status: 500 });
  }
}
