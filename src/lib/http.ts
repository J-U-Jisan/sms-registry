import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { RegistryError } from "@/lib/errors";

export async function jsonInput<T extends z.ZodType>(request: Request, schema: T): Promise<z.output<T>> {
  let data: unknown;
  try {
    data = await request.json();
  } catch {
    throw new RegistryError(400, "Send a valid JSON request.");
  }
  return schema.parse(data);
}

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function handle(action: () => Promise<Response>) {
  try {
    return await action();
  } catch (error) {
    if (error instanceof RegistryError) return json({ error: error.message }, error.status);
    if (error instanceof z.ZodError) {
      return json({ error: error.issues[0]?.message ?? "Check the information you entered." }, 400);
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") return json({ error: "The requested record was not found." }, 404);
      if (error.code === "P2002") return json({ error: "A record with these details already exists." }, 409);
    }
    console.error("Registry request failed:", error);
    return json({ error: "The registry could not complete this request. Please try again." }, 500);
  }
}
