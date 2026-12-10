import { type NextRequest } from "next/server";
import { getAuth } from "@/lib/auth/server";

export default function proxy(request: NextRequest) {
  return getAuth().middleware({ loginUrl: "/admin" })(request);
}

export const config = {
  matcher: ["/api/admin/:path*"],
};
