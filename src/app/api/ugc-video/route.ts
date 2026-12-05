import { NextResponse } from "next/server";
// Retire the legacy unapproved-script GPU pipeline. Old jobs must not incur further charges.
export async function POST() {
  return NextResponse.json({ error: "The legacy UGC pipeline has been retired. Use AI UGC Studio at /dashboard/ugc-videos." }, { status: 410 });
}
