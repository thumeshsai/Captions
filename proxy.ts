import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

const isProtectedRoute = createRouteMatcher([
  "/dashboard(.*)",
  "/editor(.*)",
  "/api/transcribe(.*)",
  "/api/projects(.*)",
  "/api/credits(.*)",
]);

const isApiRoute = createRouteMatcher(["/api(.*)"]);

export default clerkMiddleware(async (auth, req) => {
  // Gate dev-only routes in production.
  if (process.env.NODE_ENV === "production" && req.nextUrl.pathname.startsWith("/dev")) {
    return new NextResponse("Not found", { status: 404 });
  }

  if (isProtectedRoute(req)) {
    // API routes must return JSON auth errors (not HTML redirects).
    if (isApiRoute(req)) {
      const { userId } = await auth();
      if (!userId) {
        return NextResponse.json(
          { error: "Authentication required.", code: "AUTH_REQUIRED" },
          { status: 401 },
        );
      }
      return;
    }

    // Browser page routes redirect to sign-in.
    const signInUrl = new URL("/sign-in", req.url);
    signInUrl.searchParams.set("redirect_url", req.nextUrl.pathname + req.nextUrl.search);
    await auth.protect({
      unauthenticatedUrl: signInUrl.toString(),
    });
  }
});

export const config = {
  matcher: [
    // Skip Next.js internals and static files, unless found in search params
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest|mp4|mp3|wav|m4a|aac|ogg|oga|opus|flac|mov|m4v|webm|mkv)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
  ],
};
