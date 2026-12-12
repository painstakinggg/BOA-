import { json } from "../_shared/d1";

export const onRequestGet = async (): Promise<Response> =>
  json({ status: "ok", simulated: true });
