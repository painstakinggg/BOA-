import { json } from "../_shared/d1";

export const onRequestGet: PagesFunction = async () =>
  json({ status: "ok", simulated: true });
