import "server-only";
import { createCaller } from "~/server/api/root";
import { createTRPCContext } from "~/server/api/trpc";

export const api = async () =>
  createCaller(await createTRPCContext({ headers: new Headers() }));