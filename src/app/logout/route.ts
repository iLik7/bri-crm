import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

async function handle(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const url = new URL("/login", request.url);
  if (request.nextUrl.searchParams.get("nonaktif")) url.searchParams.set("nonaktif", "1");
  return NextResponse.redirect(url, { status: 303 });
}

export const GET = handle;
export const POST = handle;
