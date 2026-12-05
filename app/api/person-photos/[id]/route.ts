import prisma from "@/lib/prisma";

export async function GET(request: Request, { params }: RouteContext<"/api/person-photos/[id]">) {
  const { id } = await params;
  const personId = Number(id);
  const version = new URL(request.url).searchParams.get("v");
  if (!/^\d+$/.test(id) || personId <= 0 || personId > 2_147_483_647 || !version || !/^[a-f0-9]{64}$/.test(version)) {
    return new Response(null, { status: 404 });
  }

  const photo = await prisma.personPhoto.findUnique({
    where: { personId, version },
    select: { content: true, contentType: true },
  });
  if (!photo) return new Response(null, { status: 404 });

  return new Response(new Uint8Array(photo.content), {
    headers: {
      "Content-Type": photo.contentType,
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
