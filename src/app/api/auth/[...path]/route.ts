import { getAuth } from "@/lib/auth/server";

export const runtime = "nodejs";

type Handler = ReturnType<ReturnType<typeof getAuth>["handler"]>["GET"];
const dispatch = (method: keyof ReturnType<ReturnType<typeof getAuth>["handler"]>): Handler =>
  (request, context) => getAuth().handler()[method](request, context);

export const GET = dispatch("GET");
export const POST = dispatch("POST");
export const PUT = dispatch("PUT");
export const DELETE = dispatch("DELETE");
export const PATCH = dispatch("PATCH");
