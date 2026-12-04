import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

export async function middleware(req: NextRequest) {
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  const path = req.nextUrl.pathname;
  const isLogin = path.startsWith("/login");
  const isLogout = path.startsWith("/logout");

  // Any signed-in role may use the app; pages and actions check what each role can do.
  if (!session && !isLogin && !isLogout) return NextResponse.redirect(new URL("/login", req.url));
  if (session && isLogin) return NextResponse.redirect(new URL("/", req.url));
  return NextResponse.next();
}

export const config = {
  // Skip Next internals, public static assets (logo, favicon) so they load on the login page, and /api:
  // API routes check the session themselves and return 401, and running middleware on them would cap
  // upload bodies at 10 MB.
  matcher: ["/((?!api/|_next/static|_next/image|favicon.ico|icon.png|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};
