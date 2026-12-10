import { auth } from "@/lib/auth/server";

export default auth.middleware({ loginUrl: "/admin" });

export const config = {
  matcher: ["/api/admin/:path*"],
};
